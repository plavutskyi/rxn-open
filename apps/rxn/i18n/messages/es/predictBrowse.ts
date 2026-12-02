/** Palabras del escaparate de predicciones, clave por clave con el inglés. */
const predictBrowse = {
  names: {
    draw: 'Empate',
    tie: 'Empate',
    other: 'Otro',
    none: 'Ninguno',
    yes: 'Sí',
    no: 'No',
    over: 'Más',
    under: 'Menos',
    up: 'Sube',
    down: 'Baja',
  },
  lines: {
    over: 'Más de {line}',
    under: 'Menos de {line}',
    higher: 'Más alto',
    lower: 'Más bajo',
  },
  viewOnly: 'Solo ver',
  viewOnlyTitle: 'Solo se opera en {venues}: RXN no puede comprar ahí por ti',
  fastAll: 'Todos',
  embed: {
    action: 'Insertar',
    title: 'Insertar este evento',
    line: 'Una línea para cualquier web o blog: la probabilidad, un pequeño gráfico y un botón para operar en RXN.',
    code: 'Código de socio',
    optional: 'opcional',
    copy: 'Copiar',
    copied: 'Copiado',
  },
  widget: {
    chance: 'probabilidad',
    week: '7 días',
    ends: 'Cierra el {date}',
    thin: 'Mercado poco líquido',
    none: 'Aún sin precio',
    lost: 'Este evento no está en RXN ahora.',
    down: 'El mercado no respondió. Inténtalo en un minuto.',
    open: 'Abrir en RXN',
    sourceAgg: '{venues} vía AGG · {time} UTC',
    title: '{title}: probabilidad en RXN',
  },
};

export default predictBrowse;
