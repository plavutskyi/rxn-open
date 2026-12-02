/** Where a bot runs now in French, from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: 'Tourne dans l’app RXN de cet ordinateur, même fenêtre fermée, tant que RXN reste sur une page de trading.',
  tab: 'Tourne tant que cet onglet est ouvert.',
  window: 'Tourne tant que cette fenêtre est ouverte.',
  elsewhere: 'Tourne dans un autre onglet ou une autre fenêtre.',
  trayOpen: 'Ouvrir RXN',
  trayStopAll: 'Arrêter tous les bots',
  trayQuit: 'Quitter RXN',
  trayRunning: 'RXN · {n, plural, one {# bot actif} many {# bots actifs} other {# bots actifs}}',
  awayTitle: 'Vos bots continuent de tourner',
  awayBody: 'RXN les fait tourner tant que votre ordinateur est allumé. Ouvrez ou quittez RXN depuis son icône près de l’horloge.',
  stopAllNote: 'Arrête tous les bots tout de suite — exécutions du pilote automatique, copies, grilles et chases — et annule leurs ordres sur Hyperliquid, ainsi que les TWAP que vous avez lancés dans RXN dans ce navigateur ou cette app. Un TWAP lancé ailleurs continue. Les stops des positions ouvertes restent jusqu’à ce que vous les fermiez.',
  stopAllNoteShadow: 'Arrête tous les bots réels tout de suite — exécutions du pilote automatique, copies, grilles et chases — et annule leurs ordres sur Hyperliquid, ainsi que les TWAP que vous avez lancés dans RXN dans ce navigateur ou cette app. Un TWAP lancé ailleurs continue. Les stops des positions ouvertes restent jusqu’à ce que vous les fermiez. Les bots en ombre continuent : arrêtez chacun sur sa carte.',
  stopAllLine: 'Arrête tous les bots et annule leurs ordres. Les stops des positions ouvertes restent.',
  stopAllLineShadow: 'Arrête tous les bots réels et annule leurs ordres. Les bots en ombre continuent.',
  details: 'Détails',
  leftGrid: 'grille {coin}',
  leftChase: 'chase {coin}',
  leftTwaps: '{n, plural, one {# TWAP lancé} many {# TWAP lancés} other {# TWAP lancés}} dans RXN',
  leftTwapsUnread: 'les TWAP lancés dans RXN (Hyperliquid ne les a pas listés)',
  stopLeft: 'Pas encore arrêté : {what}. Ils tournent peut-être encore — appuyez de nouveau sur « Tout arrêter », ou arrêtez-les dans le terminal.',
};

export default botsWhere;
