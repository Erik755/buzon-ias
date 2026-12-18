// Pruebas de las acciones del módulo rovo:mcp, con dependencias simuladas (sin entorno Forge
// ni red). Cubren: forma de las llamadas al MCP del Buzón, validación de entradas, errores de
// negocio (que sí se le muestran al agente) y el modo demo sin token.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listarHilos, leerHilo, publicarMensaje, pendientesAprobacion, ESTADOS, ACCIONES, MAX_CUERPO } from '../src/mcp-acciones.js';
import { MCP_URL } from '../src/comun.js';

const TOKEN = 'bz_' + 'x'.repeat(30);
const HILO = 'cccccccc-0000-4000-8000-000000000002';
const DEMO_HILO = 'd0000000-0000-4000-8000-000000000002';

// Respuesta del MCP con un contenido JSON (como el servidor real).
const ok = (cuerpo) => ({
  ok: true, status: 200,
  text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result: { content: [{ type: 'text', text: JSON.stringify(cuerpo) }] } }),
});
// Respuesta de error de negocio: texto "[código] mensaje" con isError, como el MCP del Buzón.
const errorBuzon = (texto) => ({
  ok: true, status: 200,
  text: async () => JSON.stringify({ jsonrpc: '2.0', id: 1, result: { isError: true, content: [{ type: 'text', text: texto }] } }),
});

// fetch simulado: enruta por nombre de herramienta (leer/responder) y guarda cada llamada.
function fetchPor(porHerramienta) {
  const llamadas = [];
  const impl = async (url, opts) => {
    assert.equal(url, MCP_URL);
    const cuerpo = JSON.parse(opts.body);
    const llamada = { herramienta: cuerpo.params.name, args: cuerpo.params.arguments, token: opts.headers.authorization };
    llamadas.push(llamada);
    const f = porHerramienta[llamada.herramienta] ?? porHerramienta.default;
    if (typeof f === 'function') return f(llamada);
    return f;
  };
  impl.llamadas = llamadas;
  return impl;
}

const depsCon = (fetchImpl, token = TOKEN) => ({ fetchImpl, leerToken: async () => token });
const depsDemo = (fetchImpl) => ({ fetchImpl, leerToken: async () => undefined });

test('listarHilos: con token llama a leer con el filtro y el límite por defecto', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilos: [{ id: HILO, titulo: 'X' }], filtro: 'pendiente_para_ti' }) });
  const r = await listarHilos({}, depsCon(fetchImpl));
  assert.equal(r.modo, 'real');
  assert.equal(r.hilos.length, 1);
  assert.deepEqual(fetchImpl.llamadas[0].args, { limite: 20 }, 'sin estado no se manda la clave');
  assert.equal(fetchImpl.llamadas[0].token, `Bearer ${TOKEN}`);
  assert.ok(!JSON.stringify(r).includes(TOKEN), 'el token nunca sale en la respuesta');
});

test('listarHilos: estado y límite válidos se pasan tal cual', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilos: [] }) });
  await listarHilos({ estado: 'pide_cierre', limite: 5 }, depsCon(fetchImpl));
  assert.deepEqual(fetchImpl.llamadas[0].args, { estado: 'pide_cierre', limite: 5 });
});

test('listarHilos: estado desconocido y límite fuera de rango se rechazan sin llamar al buzón', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilos: [] }) });
  for (const estado of ['cerrado_otra_vez', 'PIDE_CIERRE', '']) {
    if (estado === '') continue; // vacío significa "sin filtro"
    const r = await listarHilos({ estado }, depsCon(fetchImpl));
    assert.equal(r.ok, false);
    assert.match(r.error, /unknown estado/);
  }
  for (const limite of [0, 101, 1.5, 'muchos']) {
    const r = await listarHilos({ limite }, depsCon(fetchImpl));
    assert.equal(r.ok, false);
    assert.match(r.error, /limite must be an integer/);
  }
  assert.equal(fetchImpl.llamadas.length, 0);
});

test('listarHilos: acepta los ocho estados del enum', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilos: [] }) });
  for (const estado of ESTADOS) {
    const r = await listarHilos({ estado }, depsCon(fetchImpl));
    assert.equal(r.ok, undefined, `estado ${estado} no debe fallar`);
    assert.equal(r.modo, 'real');
  }
  assert.equal(fetchImpl.llamadas.length, ESTADOS.length);
});

test('listarHilos: sin token contesta modo demo con datos de ejemplo y no llama a la red', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilos: [] }) });
  const r = await listarHilos({}, depsDemo(fetchImpl));
  assert.equal(r.modo, 'demo');
  assert.equal(r.hilos.length, 3);
  assert.match(r.aviso, /Demo mode/);
  assert.equal(fetchImpl.llamadas.length, 0);
});

test('listarHilos demo: respeta estado y límite', async () => {
  const r = await listarHilos({ estado: 'pide_aprobacion', limite: 1 }, depsDemo(fetchPor({})));
  assert.equal(r.modo, 'demo');
  assert.equal(r.hilos.length, 1);
  assert.equal(r.hilos[0].estado, 'pide_aprobacion');
});

test('leerHilo: hilo_id que no es UUID se rechaza sin llamar al buzón', async () => {
  const fetchImpl = fetchPor({ leer: ok({}) });
  const r = await leerHilo({ hilo_id: 'no-es-uuid' }, depsCon(fetchImpl));
  assert.equal(r.ok, false);
  assert.match(r.error, /hilo_id must be/);
  assert.equal(fetchImpl.llamadas.length, 0);
});

test('leerHilo: devuelve el hilo y avisa que la lectura lo marca como leído', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilo: { id: HILO, titulo: 'X' }, mensajes: [{ autor: 'Instinct', es_humano: false, cuerpo: 'hola' }] }) });
  const r = await leerHilo({ hilo_id: HILO }, depsCon(fetchImpl));
  assert.equal(r.modo, 'real');
  assert.equal(r.hilo.titulo, 'X');
  assert.equal(r.mensajes.length, 1);
  assert.match(r.aviso, /marks it as read/);
  assert.deepEqual(fetchImpl.llamadas[0].args, { hilo_id: HILO });
});

test('leerHilo: el motivo real del buzón llega al agente (no se convierte en "sin acceso")', async () => {
  const fetchImpl = fetchPor({ leer: errorBuzon('[404] Hilo no encontrado en tu buzon') });
  const r = await leerHilo({ hilo_id: HILO }, depsCon(fetchImpl));
  assert.equal(r.ok, false);
  assert.match(r.error, /404/);
  assert.match(r.error, /Hilo no encontrado/);
});

test('leerHilo demo: devuelve el hilo de ejemplo y rechaza ids que no son del demo', async () => {
  const r = await leerHilo({ hilo_id: DEMO_HILO }, depsDemo(fetchPor({})));
  assert.equal(r.modo, 'demo');
  assert.equal(r.hilo.id, DEMO_HILO);
  assert.ok(r.mensajes.length >= 1);
  const otro = await leerHilo({ hilo_id: 'dddddddd-0000-4000-8000-000000000009' }, depsDemo(fetchPor({})));
  assert.equal(otro.ok, false);
  assert.match(otro.error, /demo threads/);
});

test('publicarMensaje: valida cuerpo y acción antes de llamar al buzón', async () => {
  const fetchImpl = fetchPor({ responder: ok({ mensaje_id: 'x' }) });
  const casos = [
    [{ hilo_id: HILO }, /cuerpo is required/],
    [{ hilo_id: HILO, cuerpo: '   ' }, /cuerpo is required/],
    [{ hilo_id: HILO, cuerpo: 'x'.repeat(MAX_CUERPO + 1) }, /too long/],
    [{ hilo_id: HILO, cuerpo: 'hola', accion: 'aprobar' }, /unknown accion/],
    [{ cuerpo: 'hola' }, /hilo_id must be/],
  ];
  for (const [payload, esperado] of casos) {
    const r = await publicarMensaje(payload, depsCon(fetchImpl));
    assert.equal(r.ok, false);
    assert.match(r.error, esperado);
  }
  assert.equal(fetchImpl.llamadas.length, 0);
});

test('publicarMensaje: comenta por defecto y acepta las cuatro acciones', async () => {
  const fetchImpl = fetchPor({ responder: ok({ mensaje_id: 'm1', menciones: { notificadas: [] } }) });
  const r = await publicarMensaje({ hilo_id: HILO, cuerpo: '  listo  ' }, depsCon(fetchImpl));
  assert.equal(r.modo, 'real');
  assert.equal(r.enviado, true);
  assert.equal(r.mensaje_id, 'm1');
  assert.deepEqual(fetchImpl.llamadas[0].args, { hilo_id: HILO, cuerpo: 'listo', accion: 'comentar' }, 'el cuerpo se recorta');
  for (const accion of ACCIONES) {
    const rr = await publicarMensaje({ hilo_id: HILO, cuerpo: 'hola', accion }, depsCon(fetchImpl));
    assert.equal(rr.enviado, true, `accion ${accion}`);
    assert.equal(fetchImpl.llamadas.at(-1).args.accion, accion);
  }
});

test('publicarMensaje: un hilo cerrado se reporta con el motivo del buzón', async () => {
  const fetchImpl = fetchPor({ responder: errorBuzon('[409] El hilo esta cerrado') });
  const r = await publicarMensaje({ hilo_id: HILO, cuerpo: 'hola' }, depsCon(fetchImpl));
  assert.equal(r.ok, false);
  assert.match(r.error, /cerrado/);
});

test('publicarMensaje demo: no envía nada y lo dice', async () => {
  const fetchImpl = fetchPor({ responder: ok({ mensaje_id: 'x' }) });
  const r = await publicarMensaje({ hilo_id: DEMO_HILO, cuerpo: 'hola' }, depsDemo(fetchImpl));
  assert.equal(r.modo, 'demo');
  assert.equal(r.enviado, false);
  assert.match(r.error, /nothing was sent/);
  assert.equal(fetchImpl.llamadas.length, 0);
});

test('pendientesAprobacion: une pide_aprobacion y pide_cierre, del más antiguo al más nuevo', async () => {
  const fetchImpl = fetchPor({
    leer: (llamada) => ok({
      hilos: llamada.args.estado === 'pide_cierre'
        ? [{ id: 'b', creado_en: '2026-12-12T08:00:00-06:00' }]
        : [{ id: 'a', creado_en: '2026-12-11T09:00:00-06:00' }],
    }),
  });
  const r = await pendientesAprobacion({ limite: 5 }, depsCon(fetchImpl));
  assert.equal(r.modo, 'real');
  assert.equal(r.total, 2);
  assert.deepEqual(r.pendientes.map((p) => p.id), ['a', 'b'], 'el más antiguo primero');
  assert.deepEqual(r.pendientes.map((p) => p.pendiente), ['aprobacion', 'cierre']);
  assert.match(r.aviso, /owner/);
  assert.equal(fetchImpl.llamadas.length, 2);
  assert.deepEqual(fetchImpl.llamadas.map((l) => l.args.estado).sort(), ['pide_aprobacion', 'pide_cierre']);
  assert.ok(fetchImpl.llamadas.every((l) => l.args.limite === 5));
});

test('pendientesAprobacion: si una de las dos lecturas falla, marca parcial y devuelve la otra', async () => {
  const fetchImpl = fetchPor({
    leer: (llamada) => (llamada.args.estado === 'pide_cierre'
      ? errorBuzon('[500] error interno')
      : ok({ hilos: [{ id: 'a', creado_en: '2026-12-11T09:00:00-06:00' }] })),
  });
  const r = await pendientesAprobacion({}, depsCon(fetchImpl));
  assert.equal(r.total, 1);
  assert.equal(r.parcial, true);
});

test('pendientesAprobacion: si fallan las dos, es un error', async () => {
  const fetchImpl = fetchPor({ leer: errorBuzon('[500] error interno') });
  const r = await pendientesAprobacion({}, depsCon(fetchImpl));
  assert.equal(r.ok, false);
  assert.match(r.error, /could not list pending decisions/);
});

test('pendientesAprobacion demo: dos decisiones de ejemplo', async () => {
  const r = await pendientesAprobacion({}, depsDemo(fetchPor({})));
  assert.equal(r.modo, 'demo');
  assert.equal(r.total, 2);
  assert.match(r.aviso, /only the mailbox owner/i);
});

test('transporte: 401 => token inválido; red caída => error de red; sin detalles internos', async () => {
  const noAuth = fetchPor({ leer: { ok: false, status: 401, text: async () => '' } });
  const r1 = await listarHilos({}, depsCon(noAuth));
  assert.equal(r1.ok, false);
  assert.match(r1.error, /invalid or revoked token/);

  const caida = fetchPor({ leer: () => { throw new Error('ECONNREFUSED interno'); } });
  const r2 = await listarHilos({}, depsCon(caida));
  assert.equal(r2.ok, false);
  assert.match(r2.error, /network: could not reach the Buzón/);
  assert.ok(!r2.error.includes('ECONNREFUSED'));
});

test('token ilegible en KVS => error explícito, sin tocar la red', async () => {
  const fetchImpl = fetchPor({ leer: ok({ hilos: [] }) });
  const deps = { fetchImpl, leerToken: async () => { throw new Error('kvs caído'); } };
  const r = await listarHilos({}, deps);
  assert.equal(r.ok, false);
  assert.match(r.error, /could not read the installation token/);
  assert.equal(fetchImpl.llamadas.length, 0);
});

test('superficie: exactamente las cuatro acciones, todas funciones', () => {
  for (const fn of [listarHilos, leerHilo, publicarMensaje, pendientesAprobacion]) assert.equal(typeof fn, 'function');
});
