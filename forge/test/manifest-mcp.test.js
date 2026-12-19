// Pruebas del manifiesto para el módulo rovo:mcp: que las tools apunten a acciones reales, que
// cada acción tenga su función y su handler, y que se respeten los límites que documenta
// Atlassian (nombre del servidor MCP <= 30, tag <= 8, description <= 100, keywords <= 50).
// Se lee el YAML con un parser mínimo de este manifiesto (sangría fija); no se agrega ninguna
// dependencia nueva al proyecto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ruta = fileURLToPath(new URL('../manifest.yml', import.meta.url));
const texto = readFileSync(ruta, 'utf8');
const lineas = texto.split('\n');

// Sección de segundo nivel bajo `modules:` (o bajo `app:`), por su nombre.
function seccion(nombre) {
  const i = lineas.findIndex((l) => l === `  ${nombre}:`);
  if (i < 0) return null;
  const salida = [];
  for (let j = i + 1; j < lineas.length; j++) {
    const l = lineas[j];
    if (l.trim() && !l.startsWith('   ')) break;
    salida.push(l);
  }
  return salida;
}

// Items de una sección: cada `    - key: x` abre un item con sus líneas de propiedades.
function items(sec) {
  const out = [];
  let actual = null;
  for (const l of sec) {
    const m = /^    - key: (\S+)$/.exec(l);
    if (m) { actual = { key: m[1], props: [] }; out.push(actual); continue; }
    if (actual) actual.props.push(l);
  }
  return out;
}

const valor = (item, nombre) => {
  const l = item.props.find((x) => x.trim().startsWith(`${nombre}:`));
  return l ? l.trim().slice(nombre.length + 1).trim() : null;
};

// Inputs de una acción: nombre a 8 espacios, propiedades a 10.
function inputs(item) {
  const idx = item.props.findIndex((l) => l.trim() === 'inputs:');
  if (idx < 0) return [];
  const out = [];
  let actual = null;
  for (const l of item.props.slice(idx + 1)) {
    const m = /^        ([A-Za-z0-9_-]+):$/.exec(l);
    if (m) { actual = { nombre: m[1], props: {} }; out.push(actual); continue; }
    const p = /^          ([A-Za-z0-9_]+):\s*(.*)$/.exec(l);
    if (p && actual) actual.props[p[1]] = p[2].trim();
  }
  return out;
}

const mcp = seccion('rovo:mcp');
const acciones = items(seccion('action'));
const funciones = items(seccion('function'));
const rovo = seccion('rovo');
const entradaMcp = readFileSync(fileURLToPath(new URL('../src/mcp-entry.js', import.meta.url)), 'utf8');

test('manifiesto: existe un solo módulo rovo:mcp con las cuatro tools', () => {
  assert.ok(mcp, 'falta la sección rovo:mcp');
  const modulos = items(mcp);
  assert.equal(modulos.length, 1, 'rovo:mcp admite un solo módulo');
  const tools = mcp.filter((l) => /^        - \S+$/.test(l)).map((l) => l.trim().slice(2));
  assert.deepEqual(tools, ['buzon-listar-hilos', 'buzon-leer-hilo', 'buzon-publicar-mensaje', 'buzon-pendientes-aprobacion']);
  assert.ok(valor(modulos[0], 'name').length <= 30, 'el nombre del servidor MCP no pasa de 30 caracteres');
});

test('manifiesto: cada tool referencia una acción declarada, y cada acción su función', () => {
  const claves = acciones.map((a) => a.key);
  assert.equal(new Set(claves).size, claves.length, 'claves de acción repetidas');
  const tools = mcp.filter((l) => /^        - \S+$/.test(l)).map((l) => l.trim().slice(2));
  for (const t of tools) assert.ok(claves.includes(t), `la tool ${t} no tiene acción`);
  const clavesFuncion = funciones.map((f) => f.key);
  for (const a of acciones) {
    assert.ok(a.key.length <= 64, `clave de acción demasiado larga: ${a.key}`);
    const fn = valor(a, 'function');
    assert.ok(fn, `la acción ${a.key} no declara function`);
    assert.ok(clavesFuncion.includes(fn), `la acción ${a.key} apunta a una función inexistente: ${fn}`);
  }
});

test('manifiesto: las funciones de las tools apuntan a handlers que existen en mcp-entry.js', () => {
  const porClave = new Map(funciones.map((f) => [f.key, valor(f, 'handler')]));
  for (const a of acciones) {
    const handler = porClave.get(valor(a, 'function'));
    assert.ok(handler.startsWith('mcp-entry.'), `handler fuera de mcp-entry.js: ${handler}`);
    const nombre = handler.slice('mcp-entry.'.length);
    assert.match(entradaMcp, new RegExp(`export const ${nombre} =`), `mcp-entry.js no exporta ${nombre}`);
  }
});

test('manifiesto: las acciones declaran verbo, descripción e inputs tipados', () => {
  const verbos = ['GET', 'CREATE', 'UPDATE', 'DELETE', 'TRIGGER'];
  for (const a of acciones) {
    assert.ok(verbos.includes(valor(a, 'actionVerb')), `verbo inválido en ${a.key}`);
    assert.ok(valor(a, 'description'), `la acción ${a.key} no tiene description`);
    assert.ok(valor(a, 'description').replace(/\s+/g, ' ').length <= 255, `description de ${a.key} pasa de 255 caracteres (límite del esquema)`);
    assert.ok(valor(a, 'name'), `la acción ${a.key} no tiene name`);
    for (const i of inputs(a)) {
      assert.ok(['string', 'integer', 'number', 'boolean'].includes(i.props.type), `tipo inválido en ${a.key}.${i.nombre}: ${i.props.type}`);
      assert.ok(i.props.title, `falta title en ${a.key}.${i.nombre}`);
      assert.ok(['true', 'false'].includes(i.props.required), `required debe ser booleano en ${a.key}.${i.nombre}`);
      assert.ok(i.props.description, `falta description en ${a.key}.${i.nombre}`);
    }
  }
});

test('manifiesto: el panel y la administración siguen intactos', () => {
  const panel = seccion('jira:issuePanel');
  const admin = seccion('jira:adminPage');
  assert.ok(panel && admin);
  assert.equal(items(panel).length, 1);
  assert.equal(items(admin).length, 1);
  assert.ok(panel.some((l) => l.includes('function: panel-resolver')));
  assert.ok(admin.some((l) => l.includes('function: admin-resolver')));
  // Los scopes no cambian con el módulo rovo:mcp.
  assert.ok(texto.includes('read:permission:jira') && texto.includes('storage:app'));
  assert.ok(!/write:jira-work/.test(texto), 'no se piden scopes de escritura');
});

test('manifiesto: app.rovo cumple los límites de Atlassian', () => {
  assert.ok(rovo, 'falta app.rovo (obligatorio con rovo:mcp desde 2027-01-05)');
  const tag = /^    tag: (\S+)$/.exec(rovo.find((l) => l.trim().startsWith('tag:')) || '');
  assert.ok(tag, 'falta tag');
  assert.ok(tag[1].length <= 8, `tag de ${tag[1].length} caracteres (máximo 8)`);
  const descripcion = rovo.find((l) => l.trim().startsWith('description:')).trim().slice('description:'.length).trim();
  assert.ok(descripcion.length > 0 && descripcion.length <= 100, `description de ${descripcion.length} caracteres (máximo 100)`);
  const idx = rovo.findIndex((l) => l.trim() === 'keywords:');
  assert.ok(idx > 0, 'faltan keywords');
  const keywords = rovo.slice(idx + 1).filter((l) => /^      - /.test(l)).map((l) => l.trim().slice(2));
  assert.ok(keywords.length > 0, 'keywords vacías');
  const suma = keywords.join('').length;
  assert.ok(suma <= 50, `keywords suman ${suma} caracteres (máximo 50)`);
});
