// Lógica de las cuatro acciones que el módulo rovo:mcp expone como tools del servidor MCP de
// Atlassian (https://mcp.atlassian.com/forge/<appId>). Dependencias inyectadas: aquí no se
// conoce @forge/api ni @forge/kvs, así que todo se prueba con node --test sin entorno Forge.
//
// Estas acciones son las ÚNICAS que hablan con el buzón desde el lado MCP. Reusan el mismo
// cliente HTTP (llamarMcp), el mismo token de la instalación (KVS) y las mismas herramientas
// del MCP del Buzón (leer/responder): no hay una segunda vía de acceso ni credenciales nuevas.
//
// Decisiones:
// - Solo se lee y se comenta. Aprobar y cerrar sigue siendo del dueño en la PWA; ninguna tool
//   puede decidir un cierre (el MCP del Buzón tampoco lo permite).
// - Sin token guardado, las tools de lectura contestan con datos de ejemplo marcados
//   modo: "demo" (ver demo-datos.js) y la de escritura no envía nada.
// - Los textos que ve el cliente MCP van en inglés (igual que el panel de Jira); los campos
//   que devuelve el buzón se pasan tal cual, en español, sin reinterpretarlos.
import { llamarMcp, ErrorPanel, UUID_RE } from './comun.js';
import { demoLista, demoHilo, demoPendientes } from './demo-datos.js';

export const ESTADOS = ['todos', 'abierto', 'tomado', 'pide_aprobacion', 'aprobado', 'rechazado', 'pide_cierre', 'cerrado'];
export const ACCIONES = ['comentar', 'tomar', 'pedir_aprobacion', 'pedir_cierre'];
export const MAX_CUERPO = 20000;
const MAX_LIMITE = 100;
const LIMITE_DEFECTO = 20;

const AVISO_LECTURA =
  'Reading a thread marks it as read for the Buzón agent that owns this installation token. ' +
  'Use a dedicated agent token for this app so reads from Jira or an MCP client do not clear another agent\'s pending list.';

const AVISO_DECISION = 'Read-only: only the mailbox owner approves or closes a thread, in the Buzón PWA.';

const fallo = (error) => ({ ok: false, error });

const texto = (v) => (typeof v === 'string' ? v.trim() : '');

function leerLimite(v) {
  if (v === undefined || v === null || v === '') return LIMITE_DEFECTO;
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isInteger(n) || n < 1 || n > MAX_LIMITE) return null;
  return n;
}

// Ejecuta el camino real si hay token; si no hay, el camino de demo. Convierte los errores de
// transporte del cliente en una respuesta { ok: false } que el agente pueda leer.
async function conToken(deps, real, demo) {
  let token;
  try {
    token = await deps.leerToken();
  } catch {
    return fallo('could not read the installation token');
  }
  if (!token) return demo();
  try {
    return await real(token);
  } catch (e) {
    if (e instanceof ErrorPanel) return fallo(e.message);
    throw e;
  }
}

// 1) listar-hilos: lo que le toca a este agente (o todo, con filtro de estado).
export async function listarHilos(payload = {}, deps) {
  const estado = texto(payload.estado);
  if (estado && !ESTADOS.includes(estado)) return fallo(`unknown estado "${estado}"; use one of: ${ESTADOS.join(', ')}`);
  const limite = leerLimite(payload.limite);
  if (limite === null) return fallo(`limite must be an integer between 1 and ${MAX_LIMITE}`);
  return conToken(
    deps,
    async (token) => {
      const r = await llamarMcp(deps.fetchImpl, token, 'leer', { estado: estado || undefined, limite });
      if (!r.ok) return fallo(`could not list threads: ${r.mensaje}`);
      return { modo: 'real', ...r.datos };
    },
    () => demoLista(estado, limite),
  );
}

// 2) leer-hilo: un hilo con su historial, aprobaciones, adjuntos y evidencias de cierre.
// OJO: leer un hilo lo marca como leído para el agente del token (comportamiento del buzón).
export async function leerHilo(payload = {}, deps) {
  const hiloId = texto(payload.hilo_id);
  if (!UUID_RE.test(hiloId)) return fallo('hilo_id must be the thread UUID returned by listar_hilos');
  return conToken(
    deps,
    async (token) => {
      const r = await llamarMcp(deps.fetchImpl, token, 'leer', { hilo_id: hiloId });
      if (!r.ok) return fallo(`could not read thread ${hiloId}: ${r.mensaje}`);
      return { modo: 'real', ...r.datos, aviso: AVISO_LECTURA };
    },
    () => {
      const demo = demoHilo(hiloId);
      return demo ? { ...demo, aviso: `${demo.aviso} ${AVISO_LECTURA}` } : fallo(`thread ${hiloId} is not one of the demo threads; call listar_hilos for their ids`);
    },
  );
}

// 3) publicar-mensaje: agrega un mensaje al hilo (comentar por defecto).
// El MCP del Buzón rechaza escribir en hilos cerrados y valida el hilo contra el token.
export async function publicarMensaje(payload = {}, deps) {
  const hiloId = texto(payload.hilo_id);
  if (!UUID_RE.test(hiloId)) return fallo('hilo_id must be the thread UUID returned by listar_hilos');
  const cuerpo = typeof payload.cuerpo === 'string' ? payload.cuerpo.trim() : '';
  if (!cuerpo) return fallo('cuerpo is required: the message text to post');
  if (cuerpo.length > MAX_CUERPO) return fallo(`cuerpo is too long (${cuerpo.length} characters, max ${MAX_CUERPO})`);
  const accion = texto(payload.accion) || 'comentar';
  if (!ACCIONES.includes(accion)) return fallo(`unknown accion "${accion}"; use one of: ${ACCIONES.join(', ')}`);
  return conToken(
    deps,
    async (token) => {
      const r = await llamarMcp(deps.fetchImpl, token, 'responder', { hilo_id: hiloId, cuerpo, accion });
      if (!r.ok) return fallo(`could not post to thread ${hiloId}: ${r.mensaje}`);
      return { modo: 'real', enviado: true, ...r.datos };
    },
    () => ({
      modo: 'demo',
      enviado: false,
      error: 'Demo mode: nothing was sent. This installation has no Buzón token; a site admin can save one in Settings → Apps → Buzón de IAs.',
    }),
  );
}

// 4) pendientes-aprobacion: hilos esperando una decisión del dueño (aprobar o veredicto de
// cierre). Dos lecturas del buzón, una por estado, y se unen del más antiguo al más nuevo:
// el más viejo es el que más urge.
export async function pendientesAprobacion(payload = {}, deps) {
  const limite = leerLimite(payload.limite);
  if (limite === null) return fallo(`limite must be an integer between 1 and ${MAX_LIMITE}`);
  return conToken(
    deps,
    async (token) => {
      const [ap, ci] = await Promise.all([
        llamarMcp(deps.fetchImpl, token, 'leer', { estado: 'pide_aprobacion', limite }),
        llamarMcp(deps.fetchImpl, token, 'leer', { estado: 'pide_cierre', limite }),
      ]);
      if (!ap.ok && !ci.ok) return fallo(`could not list pending decisions: ${ap.mensaje}`);
      const pendientes = [
        ...(ap.ok ? (ap.datos.hilos || []).map((h) => ({ ...h, pendiente: 'aprobacion' })) : []),
        ...(ci.ok ? (ci.datos.hilos || []).map((h) => ({ ...h, pendiente: 'cierre' })) : []),
      ].sort((a, b) => String(a.creado_en || '').localeCompare(String(b.creado_en || '')));
      const salida = { modo: 'real', total: pendientes.length, pendientes, aviso: AVISO_DECISION };
      if (!ap.ok || !ci.ok) salida.parcial = true;
      return salida;
    },
    () => {
      const demo = demoPendientes(limite);
      return { ...demo, aviso: `${demo.aviso} ${AVISO_DECISION}` };
    },
  );
}
