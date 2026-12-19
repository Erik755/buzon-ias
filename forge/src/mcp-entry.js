// Wiring de las acciones del módulo rovo:mcp con el runtime Forge.
// Igual que panel-entry.js y admin-entry.js: la lógica vive en mcp-acciones.js y aquí solo se
// inyectan @forge/api (fetch de egreso) y @forge/kvs (el token de la instalación).
//
// Un handler de `action` recibe el payload con los inputs del manifest más un objeto context.
// Devuelve un objeto serializable: el cliente MCP lo recibe como resultado de la tool.
import { fetch } from '@forge/api';
import { kvs } from '@forge/kvs';
import { KVS_TOKEN, ErrorPanel } from './comun.js';
import * as acciones from './mcp-acciones.js';

const deps = {
  fetchImpl: (url, opts) => fetch(url, opts),
  leerToken: () => kvs.getSecret(KVS_TOKEN),
};

// Cualquier error no previsto se registra y se devuelve genérico: al cliente MCP no se le
// filtran detalles internos (mismo criterio que el servidor MCP del Buzón).
const accion = (fn) => async (payload) => {
  try {
    return await fn(payload ?? {}, deps);
  } catch (e) {
    console.error('buzon-mcp: unexpected error', e);
    return { ok: false, error: e instanceof ErrorPanel ? e.message : 'internal error' };
  }
};

export const listarHilos = accion(acciones.listarHilos);
export const leerHilo = accion(acciones.leerHilo);
export const publicarMensaje = accion(acciones.publicarMensaje);
export const pendientesAprobacion = accion(acciones.pendientesAprobacion);
