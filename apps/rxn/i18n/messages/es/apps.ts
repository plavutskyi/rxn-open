import type { Messages } from '../index.ts';

const apps = {
  title: 'Descarga RXN',
  sub: 'El mismo terminal y la misma cuenta en cada pantalla desde la que operas.',
  ready: 'Disponible',
  web: {
    title: 'Acceso directo en móvil o Mac',
    line: 'Sin descargar instalador: añade un icono de rxn.gg a la pantalla de inicio de iPhone, iPad, Android o al Dock de Mac en su propia ventana.',
  },
  ships: {
    desktop: {
      line: 'El terminal en su propia ventana, repartido entre tus monitores. Tu billetera sigue firmando en el navegador. Aún sin firma: Windows puede pedirte que lo confirmes.',
      action: 'Descargar para Windows',
    },
    android: {
      line: "Disponible en la tienda de Solana Seeker — app nativa de RXN a pantalla completa para Solana Seeker y Android.",
      action: 'Descargar para Android',
    },
    bot: {
      line: 'Alertas de precio, financiación y liquidación, tus posiciones con el comando /status y enlaces de operación que se abren en RXN.',
      action: 'Abrir en Telegram',
      actionNamed: 'Abrir {bot}',
    },
  },
  more: '¿Operas con un agente de IA? <docs>Agentes en la documentación</docs> · o simplemente <terminal>abre el terminal</terminal>',
  install: {
    go: 'Añadir acceso directo',
    installed: 'Instalada en este dispositivo. Abre RXN desde tu pantalla de inicio o tu lista de apps.',
    share: 'Toca <icon></icon> <b>Compartir</b> y luego <b>Agregar a inicio</b>.',
    elsewhere: 'Chrome y Edge: Instalar, en la barra de direcciones o en el menú. Safari en Mac: Archivo → Agregar al Dock.',
    apple: 'En iPhone o iPad: Compartir y luego Agregar a inicio.',
  },
} satisfies Messages['apps'];

export default apps;
