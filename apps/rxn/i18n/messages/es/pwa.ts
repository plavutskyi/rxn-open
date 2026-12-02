import type { Messages } from '../index.ts';

const pwa = {
  install: {
    go: 'Instalar RXN',
    share: 'Toca <icon></icon> Compartir y luego Agregar a inicio.',
  },
  alerts: {
    on: 'Alertas',
    blocked: 'Alertas bloqueadas',
    allow: 'Permite las notificaciones de este sitio en la configuración del navegador.',
    full: 'Ahora no hay sitio para más alertas con RXN cerrado. Mientras RXN esté abierto, siguen llegando.',
    account: 'Esta cuenta ya tiene el máximo de dispositivos desde esta red para alertas con RXN cerrado. Mientras RXN esté abierto aquí, siguen llegando.',
    busy: 'Demasiados dispositivos nuevos desde esta red hoy. Mientras RXN esté abierto, las alertas siguen llegando.',
  },
  bell: {
    title: 'Alertas de precio · {coin}',
    field: 'Precio de alerta para {coin}',
    add: 'Agregar',
    none: 'Aún no hay alertas en {coin}. Ingresa un precio: te avisamos cuando el mercado lo cruce.',
    side: '{op, select, above {Por encima} other {Por debajo}}',
    remove: 'Quitar la alerta {op, select, above {por encima de} other {por debajo de}} {price}',
  },
  window: {
    full: 'Pantalla completa',
    exitFull: 'Salir de pantalla completa',
    close: 'Cerrar',
    openWindows: 'Bloques abiertos',
    goOut: 'Abrir en otro monitor',
    backToDesk: 'Volver al escritorio',
    confirmInWallet: 'Confirma en tu billetera',
    outTray: 'Bloques en otro monitor',
    bringBack: 'Traer de vuelta {title}',
    loading: 'Cargando',
    snap: 'Soltar aquí',
  },
  offline: {
    title: 'Sin conexión',
    retry: 'Reintentar',
  },
  desktop: {
    title: 'RXN para escritorio',
    soon: 'El trading abre pronto',
  },
  wayBack: {
    label: 'Salir de esta página',
    terminal: 'Abrir el terminal',
    download: 'Descargar RXN para Windows',
    home: 'Inicio',
  },
  aggCheck: {
    wait: 'Un momento: AGG pide una verificación rápida mientras mucha gente inicia sesión.',
    wrongWay: 'Abre esto desde el ticket de predicciones en RXN.',
    done: 'Listo. Vuelve al ticket.',
    failed: 'La verificación no cargó. Cierra esta ventana e inténtalo de nuevo.',
  },
} satisfies Messages['pwa'];

export default pwa;
