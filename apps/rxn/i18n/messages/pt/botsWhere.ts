/** Where a bot runs now in Portuguese (Brazil), from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'Roda no app da RXN deste computador, também com a janela fechada, enquanto a RXN estiver numa página de trading.',
  tab: 'Roda enquanto esta aba estiver aberta.',
  window: 'Roda enquanto esta janela estiver aberta.',
  elsewhere: 'Roda em outra aba ou janela.',
  trayOpen: 'Abrir a RXN',
  trayStopAll: 'Parar todos os bots',
  trayQuit: 'Sair da RXN',
  trayRunning: 'RXN · {n, plural, one {# bot rodando} many {# bots rodando} other {# bots rodando}}',
  awayTitle: 'Seus bots continuam rodando',
  awayBody: 'A RXN roda seus bots enquanto o computador está ligado. Abra ou feche a RXN pelo ícone ao lado do relógio.',
  stopAllNote: 'Para todos os bots na hora — execuções do piloto automático, cópias, grids e chases — e cancela as ordens deles na Hyperliquid, junto com os TWAPs que você iniciou na RXN neste navegador ou app. Um TWAP iniciado em outro lugar continua rodando. Os stops das posições abertas ficam até você fechá-las.',
  stopAllNoteShadow: 'Para todos os bots reais na hora — execuções do piloto automático, cópias, grids e chases — e cancela as ordens deles na Hyperliquid, junto com os TWAPs que você iniciou na RXN neste navegador ou app. Um TWAP iniciado em outro lugar continua rodando. Os stops das posições abertas ficam até você fechá-las. Os bots em sombra continuam: pare cada um no próprio cartão.',
  stopAllLine: 'Para todos os bots e cancela as ordens deles. Os stops das posições abertas ficam.',
  stopAllLineShadow: 'Para todos os bots reais e cancela as ordens deles. Os bots em sombra continuam.',
  details: 'Detalhes',
  leftGrid: 'grid de {coin}',
  leftChase: 'chase de {coin}',
  leftTwaps: '{n, plural, one {# TWAP iniciado} many {# TWAPs iniciados} other {# TWAPs iniciados}} na RXN',
  leftTwapsUnread: 'os TWAPs iniciados na RXN (a Hyperliquid não os listou)',
  stopLeft: 'Ainda não parou: {what}. Pode ainda estar rodando — toque em Parar tudo de novo ou pare no terminal.',
};

export default botsWhere;
