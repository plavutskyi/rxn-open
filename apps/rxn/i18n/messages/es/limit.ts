import type { Messages } from '../index.ts';

/**
 * Palabras del límite diario de la cuenta: un límite al día para toda la cuenta —la pérdida máxima, el volumen
 * máximo y el apalancamiento máximo—, guardado en este dispositivo y comprobado antes de cada orden que abre, desde el
 * ticket, un algoritmo, el grid o un agente. Un límite que frena, nunca una promesa: ninguna palabra aquí dice que proteja
 * de toda pérdida (un gap puede costar más) ni que valga fuera de RXN.
 */
const limit = {
  title: 'Límite diario',
  off: 'Desactivado',
  set: 'Fijar',
  edit: 'Editar',
  reading: 'Leyendo las operaciones de hoy…',
  unread: 'Operaciones de hoy aún sin leer: las órdenes que abren esperan',
  left: {
    loss: 'Quedan {usd} de pérdida para hoy',
    volume: 'Quedan {usd} de volumen para hoy',
    leverage: 'hasta {x}',
  },
  part: {
    loss: 'perder como máximo {usd} al día',
    volume: 'operar como máximo {usd} al día',
  },
  reached: {
    title: 'Límite diario alcanzado',
    loss: 'El resultado de hoy es {result}. Tu límite es una pérdida de {limit}.',
    volume: 'Hoy operaste {volume}. Tu límite es {limit}.',
    tomorrow: 'A medianoche, en tu hora, empieza un nuevo día y las órdenes vuelven a abrir. Hasta entonces, cerrar, cancelar y Pánico siguen funcionando.',
    resting: 'Las órdenes que ya están en el libro y los TWAP en curso no se cancelan: cancélalos tú si quieres.',
  },
  refused: {
    DAY_LOSS: 'Límite diario alcanzado: la pérdida de hoy llegó a tu límite. No se abre nada nuevo hasta medianoche; puedes seguir cerrando.',
    DAY_VOLUME: 'Límite diario alcanzado: el volumen de hoy llegó a tu límite. No se abre nada nuevo hasta medianoche; puedes seguir cerrando.',
    DAY_VOLUME_ORDER: 'Esta orden llevaría el volumen de hoy por encima de tu límite diario. Una más pequeña aún puede pasar.',
    DAY_LEVERAGE: 'Tu límite diario no permite tanto apalancamiento. Baja el apalancamiento para abrir.',
    DAY_UNREAD: 'No se pudieron leer las operaciones de hoy, así que tu límite diario no se puede comprobar. Inténtalo de nuevo en un momento.',
  },
  form: {
    title: 'Límite diario de esta cuenta',
    lead: 'Un límite para todo lo que RXN envía desde este dispositivo: el ticket, los algoritmos, el grid y tu agente.',
    loss: 'Pérdida máxima al día, $',
    volume: 'Volumen máximo al día, $',
    leverage: 'Apalancamiento máximo, ×',
    empty: 'Sin límite',
    counts: 'Cuenta operaciones cerradas, comisiones y financiación desde la medianoche en este dispositivo. Una posición abierta cuenta al cerrarse.',
    only: 'Se aplica a las órdenes enviadas a través de RXN, no desde la app de Hyperliquid.',
    later: 'Un límite más estricto rige al instante; uno más flexible, o ninguno, desde mañana.',
    waiting: 'Desde mañana: {parts}',
    none: 'sin límite',
    agent: 'Para tu agente (MCP), añade a su configuración:',
    copy: 'Copiar',
    copied: 'Copiado',
    save: 'Guardar',
    cancel: 'Cancelar',
    turnOff: 'Desactivar',
  },
} satisfies Messages['limit'];

export default limit;
