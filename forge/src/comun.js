// Cliente MCP del Buzón y constantes compartidas entre el panel, la administración y las
// acciones del módulo rovo:mcp (el servidor MCP de Atlassian que ve un cliente externo).
// Seguridad:
// - El token bz_ vive en KVS secrets (kvs.setSecret), por instalación; nunca sale al front.
// - Antes de mostrar nada se llama `leer` con ese token: si el hilo no pertenece al buzón del
//   token (o el token está revocado), el MCP responde error y el panel muestra "sin acceso".
//   Esa llamada ES la validación hilo<->buzón (Grok, review FASE 2).
// - El panel nunca escribe en el buzón: no hay acciones de cierre aquí; el enlace abre la PWA
//   del dueño, donde decide con su propia sesión.

export const MCP_URL = 'https://buzon-ias-mcp.vercel.app/api/mcp';
export const PWA_URL = 'https://buzon-ias-pwa.vercel.app/';
export const KVS_TOKEN = 'buzon_token';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN_RE = /^bz_[A-Za-z0-9_-]{20,}$/;
export { UUID_RE, TOKEN_RE };

export class ErrorPanel extends Error {
  // code opcional y estable (p. ej. 'no_access') para que el resolver distinga casos sin
  // depender del texto del mensaje.
  constructor(message, code) {
    super(message);
    if (code) this.code = code;
  }
}

export const SIN_ACCESO = 'no_access';
const MSG_SIN_ACCESO = 'no access to this thread with this token';

// Llama a UNA herramienta del MCP del Buzón (crear/leer/responder) y devuelve
// { ok, datos, mensaje } en vez de lanzar cuando el buzón contesta un error de negocio
// (hilo cerrado, sin acceso, argumento inválido): las acciones del módulo rovo:mcp necesitan
// ese motivo para devolvérselo al agente. Los fallos de transporte sí lanzan ErrorPanel.
export async function llamarMcp(fetchImpl, token, nombre, args = {}) {
  let resp;
  try {
    resp = await fetchImpl(MCP_URL, {
      method: 'POST',
      headers: {
        'authorization': `Bearer ${token}`,
        'content-type': 'application/json',
        'accept': 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-03-26',
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: nombre, arguments: args } }),
    });
  } catch (e) {
    throw new ErrorPanel('network: could not reach the Buzón');
  }
  if (resp.status === 401 || resp.status === 403) throw new ErrorPanel('invalid or revoked token');
  if (!resp.ok) throw new ErrorPanel(`buzon: HTTP ${resp.status}`);
  const crudo = await resp.text();
  let data;
  try {
    data = JSON.parse(crudo);
  } catch {
    // Respuesta SSE: tomar el último "data: {...}".
    const lineas = crudo.split('\n').filter((l) => l.startsWith('data: '));
    if (!lineas.length) throw new ErrorPanel('buzon: unreadable response');
    try {
      data = JSON.parse(lineas[lineas.length - 1].slice(6));
    } catch {
      throw new ErrorPanel('buzon: unreadable response');
    }
  }
  if (data.error) return { ok: false, mensaje: data.error.message || 'rpc error' };
  const bloque = data.result?.content?.[0];
  const texto = bloque?.text;
  if (typeof texto !== 'string') return { ok: false, mensaje: 'unreadable response' };
  let contenido;
  try {
    contenido = JSON.parse(texto);
  } catch {
    // El MCP del Buzón manda los errores de negocio como texto "[código] mensaje" con
    // isError: true; ese texto es el motivo que sí queremos mostrar.
    return { ok: false, mensaje: data.result?.isError ? texto : 'unreadable response' };
  }
  if (contenido && contenido.error) return { ok: false, mensaje: String(contenido.error), datos: contenido };
  return { ok: true, datos: contenido };
}

// Llama tools/call `leer` del MCP con el token de la instalación.
// Para el panel y la administración cualquier respuesta que no sea un hilo legible es
// "sin acceso" (así lo espera su UI); el detalle vive en llamarMcp.
export async function leerEnBuzon(fetchImpl, token, args) {
  const r = await llamarMcp(fetchImpl, token, 'leer', args);
  if (!r.ok) throw new ErrorPanel(MSG_SIN_ACCESO, SIN_ACCESO);
  return r.datos;
}
