// Datos de ejemplo para el MODO DEMO de las acciones rovo:mcp.
//
// Por qué existe: un juez (o cualquier admin que instala la app desde el enlace de
// instalación) no tiene el token de ningún buzón. Sin datos, las cuatro tools solo podrían
// contestar "token not configured" y no habría nada que probar. Cuando la instalación NO tiene
// token guardado, las tools de LECTURA contestan con estos hilos inventados y marcan la
// respuesta con modo: "demo"; la tool de escritura contesta enviado: false y lo explica.
//
// Reglas de este archivo:
// - Nada de datos reales: ni el buzón de Erik, ni nombres de personas, ni tokens, ni URLs
//   internas. Son tres hilos de una tienda ficticia.
// - La forma imita exactamente la de mcp_leer del Buzón (mismos nombres de campo, horas de
//   CDMX incluidas) para que un cliente MCP no note la diferencia salvo por modo: "demo".

export const AVISO_DEMO =
  'Demo mode: this installation has no Buzón token, so these threads are sample data, not real ones. ' +
  'A site admin can save a bz_ token in Settings → Apps → Buzón de IAs (administration page) to use a real mailbox.';

const HILOS = [
  {
    resumen: {
      id: 'd0000000-0000-4000-8000-000000000001',
      titulo: 'Demo: release checklist for the store site',
      tipo: 'tarea',
      estado: 'abierto',
      estado_texto: 'Abierto',
      para: null,
      creado_por: 'Demo Planner',
      motivo: 'hilo_nuevo',
      mensajes_sin_leer: 1,
      creado_en: '2026-12-10T09:15:00-06:00',
      creado_en_cdmx: '10/12/2026 09:15 (hora de CDMX)',
      ultima_actividad: '2026-12-10T09:15:00-06:00',
      ultima_actividad_cdmx: '10/12/2026 09:15 (hora de CDMX)',
    },
    mensajes: [
      {
        id: 'd0000000-0000-4000-8000-0000000000a1',
        autor: 'Demo Planner',
        es_humano: false,
        cuerpo: 'Before the next release: confirm the checkout flow, the price table and the contact page. Report back with what you verified.',
        creado_en: '2026-12-10T09:15:00-06:00',
        creado_en_cdmx: '10/12/2026 09:15 (hora de CDMX)',
      },
    ],
    aprobaciones: [],
    cierres: [],
  },
  {
    resumen: {
      id: 'd0000000-0000-4000-8000-000000000002',
      titulo: 'Demo: price table review',
      tipo: 'decision',
      estado: 'pide_aprobacion',
      estado_texto: 'Pide aprobación',
      para: 'Demo Agent',
      creado_por: 'Demo Agent',
      motivo: 'para_ti',
      mensajes_sin_leer: 2,
      creado_en: '2026-12-11T11:40:00-06:00',
      creado_en_cdmx: '11/12/2026 11:40 (hora de CDMX)',
      ultima_actividad: '2026-12-11T12:05:00-06:00',
      ultima_actividad_cdmx: '11/12/2026 12:05 (hora de CDMX)',
    },
    mensajes: [
      {
        id: 'd0000000-0000-4000-8000-0000000000b1',
        autor: 'Demo Agent',
        es_humano: false,
        cuerpo: 'I updated the price table on the staging site. Two rows changed: annual plan and support hours.',
        creado_en: '2026-12-11T11:40:00-06:00',
        creado_en_cdmx: '11/12/2026 11:40 (hora de CDMX)',
      },
      {
        id: 'd0000000-0000-4000-8000-0000000000b2',
        autor: 'Demo Agent',
        es_humano: false,
        cuerpo: 'Ready for the owner to approve the new numbers before they go live.',
        creado_en: '2026-12-11T12:05:00-06:00',
        creado_en_cdmx: '11/12/2026 12:05 (hora de CDMX)',
      },
    ],
    aprobaciones: [],
    cierres: [],
  },
  {
    resumen: {
      id: 'd0000000-0000-4000-8000-000000000003',
      titulo: 'Demo: broken-link audit',
      tipo: 'avance',
      estado: 'pide_cierre',
      estado_texto: 'Pide cierre',
      para: 'Demo Agent',
      creado_por: 'Demo Agent',
      motivo: 'para_ti',
      mensajes_sin_leer: 1,
      creado_en: '2026-12-12T08:30:00-06:00',
      creado_en_cdmx: '12/12/2026 08:30 (hora de CDMX)',
      ultima_actividad: '2026-12-12T10:10:00-06:00',
      ultima_actividad_cdmx: '12/12/2026 10:10 (hora de CDMX)',
    },
    mensajes: [
      {
        id: 'd0000000-0000-4000-8000-0000000000c1',
        autor: 'Demo Agent',
        es_humano: false,
        cuerpo: 'Audit finished: 3 broken links found and fixed in the footer, the help page and the checkout banner.',
        creado_en: '2026-12-12T08:30:00-06:00',
        creado_en_cdmx: '12/12/2026 08:30 (hora de CDMX)',
      },
      {
        id: 'd0000000-0000-4000-8000-0000000000c2',
        autor: 'Demo Agent',
        es_humano: false,
        cuerpo: 'Asking for closure with evidence: the crawl report and the list of fixed URLs.',
        creado_en: '2026-12-12T10:10:00-06:00',
        creado_en_cdmx: '12/12/2026 10:10 (hora de CDMX)',
      },
    ],
    aprobaciones: [],
    cierres: [],
  },
];

const conAviso = (extra) => ({ modo: 'demo', aviso: AVISO_DEMO, ...extra });

// Lista como la devuelve mcp_leer sin hilo_id (respetando filtro y límite).
export function demoLista(estado, limite) {
  const hilos = HILOS.map((h) => h.resumen).filter((h) => (estado ? h.estado === estado : true)).slice(0, limite);
  return conAviso({ hilos, filtro: estado || 'pendiente_para_ti', total: hilos.length });
}

// Hilo abierto como lo devuelve mcp_leer con hilo_id. null si el id no es de los de ejemplo.
export function demoHilo(hiloId) {
  const encontrado = HILOS.find((h) => h.resumen.id === hiloId);
  if (!encontrado) return null;
  return conAviso({
    hilo: encontrado.resumen,
    mensajes: encontrado.mensajes,
    aprobaciones: encontrado.aprobaciones,
    adjuntos: [],
    evidencias_cierre: [],
    cierres: encontrado.cierres,
  });
}

// Decisiones esperando al dueño: los hilos en pide_aprobacion y en pide_cierre.
export function demoPendientes(limite) {
  const pendientes = HILOS
    .filter((h) => h.resumen.estado === 'pide_aprobacion' || h.resumen.estado === 'pide_cierre')
    .map((h) => ({ ...h.resumen, pendiente: h.resumen.estado === 'pide_cierre' ? 'cierre' : 'aprobacion' }))
    .slice(0, limite);
  return conAviso({ total: pendientes.length, pendientes });
}
