/** Where a bot runs now in Spanish, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'Funciona en la app de RXN de esta computadora, también con la ventana cerrada, mientras RXN siga en una página de trading.',
  tab: 'Funciona mientras esta pestaña esté abierta.',
  window: 'Funciona mientras esta ventana esté abierta.',
  elsewhere: 'Funciona en otra pestaña o ventana.',
  trayOpen: 'Abrir RXN',
  trayStopAll: 'Detener todos los bots',
  trayQuit: 'Salir de RXN',
  trayRunning: 'RXN · {n, plural, one {# bot activo} many {# bots activos} other {# bots activos}}',
  awayTitle: 'Tus bots siguen funcionando',
  awayBody: 'RXN los mantiene mientras tu computadora esté encendida. Abre o cierra RXN desde su ícono junto al reloj.',
  stopAllNote: 'Detiene todos los bots al instante —ejecuciones del piloto automático, copias, grids y chases— y cancela sus órdenes en Hyperliquid, junto con los TWAP que iniciaste en RXN en este navegador o app. Un TWAP iniciado en otro lugar sigue funcionando. Los stops de las posiciones abiertas se quedan hasta que las cierres.',
  stopAllNoteShadow: 'Detiene al instante todos los bots en real —ejecuciones del piloto automático, copias, grids y chases— y cancela sus órdenes en Hyperliquid, junto con los TWAP que iniciaste en RXN en este navegador o app. Un TWAP iniciado en otro lugar sigue funcionando. Los stops de las posiciones abiertas se quedan hasta que las cierres. Los bots en modo sombra siguen: detén cada uno en su tarjeta.',
  stopAllLine: 'Detiene todos los bots y cancela sus órdenes. Los stops de las posiciones abiertas se quedan.',
  stopAllLineShadow: 'Detiene todos los bots en real y cancela sus órdenes. Los bots en modo sombra siguen.',
  details: 'Detalles',
  leftGrid: 'grid de {coin}',
  leftChase: 'chase de {coin}',
  leftTwaps: '{n, plural, one {# TWAP iniciado} many {# TWAP iniciados} other {# TWAP iniciados}} en RXN',
  leftTwapsUnread: 'los TWAP iniciados en RXN (Hyperliquid no los mostró)',
  stopLeft: 'Aún sin detener: {what}. Puede que sigan funcionando: pulsa «Detener todo» otra vez o detenlos en el terminal.',
};

export default botsWhere;
