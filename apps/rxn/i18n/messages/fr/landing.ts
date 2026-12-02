import type { Messages } from '../index.ts';

const landing = {
  nav: {
    label: 'Principal',
    brand: 'RXN, haut de la page',
    x: 'RXN sur X',
    menu: 'Menu',
    leaderboard: 'Classement',
  },
  cta: {
    open: 'Ouvrir le terminal',
    start: 'Commencer à trader',
    demo: 'Essayer le mode démo',
    openFull: 'Ouvrir le terminal',
    practice: 'Démo aux prix en direct',
    more: 'Voir plus',
  },
  invite: {
    line: 'Invitation de {code}. Essayez d’abord le mode démo : Bitcoin aux prix en direct, sans wallet.',
  },
  hero: {
    title: '<line>{market} {when, select, sat {un samedi} sun {un dimanche} other {à toute heure}}.</line> <line>Sans relâche.</line>',
    titlePlain: 'NVDA à toute heure. Sans relâche.',
    rotate: 'NVDA · Or · Tesla · Pétrole · S&P 500',
    sub: 'Tous les marchés Hyperliquid dans un seul terminal. Guard avant la liquidation, tout le coût avant le clic.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {ouvert} other {fermé}}',
    newYork: 'New York {time}',
    timeFallback: 'lun. 09:30',
    rxn: 'RXN ouvert',
  },
  ticker: {
    label: 'Marchés en direct d’Hyperliquid',
  },
  safety: {
    title: 'Un terminal.\nPas un dépositaire.',
    link: 'Comment fonctionne la clé de trading',
    wallet: { tag: 'Votre wallet', title: 'Vous signez tout', line: 'Les dépôts et retraits se font uniquement sur Hyperliquid, signés par vous. Une seule signature active une clé de trading.' },
    terminal: { tag: 'Terminal RXN', title: 'Il trade, ne retire jamais', line: 'Graphiques, carnet, ticket et Guard. Il détient une clé limitée au trading, valable de {min} à {max} jours ; ensuite, vous signez à nouveau.' },
    account: { tag: 'Compte Hyperliquid', title: 'Votre argent reste ici', line: 'Votre marge et vos positions sont sur votre propre compte Hyperliquid, à votre nom. L’exécution et le règlement s’y font.' },
    signs: 'Signe la clé',
    sends: 'Envoie les ordres',
    fine: 'Le trading reste risqué : dans un marché rapide, Guard peut être exécuté à un prix moins favorable.',
    can: {
      title: 'La clé RXN peut',
      orders: 'Placer et annuler vos ordres',
      guard: 'Poser un stop Guard',
      close: 'Clôturer les positions',
    },
    never: {
      title: 'Elle ne peut jamais',
      withdraw: 'Retirer les fonds',
      transfer: 'Transférer les fonds',
      outlive: 'Durer au-delà de {max, plural, one {# jour} many {# jours} other {# jours}}',
    },
  },
  markets: {
    title: 'Tous les marchés.\nUn seul screener.',
    shares: 'Ici, les actions et les indices sont des perpétuels qui suivent le prix, pas de vraies actions.',
    seeAll: 'Voir tous les marchés',
    live: 'En direct d’Hyperliquid',
  },
  screener: {
    counts: {
      all: '{n, plural, one {marché} many {marchés} other {marchés}}',
      stocks: '{n, plural, one {action US} many {actions US} other {actions US}}, 24/7',
      crypto: '{n, plural, one {perpétuel crypto} many {perpétuels crypto} other {perpétuels crypto}}',
      other: '{n, plural, one {indices, matières premières, forex et plus} many {indices, matières premières, forex et plus} other {indices, matières premières, forex et plus}}',
    },
    label: 'Marchés en direct d’Hyperliquid',
    kinds: 'Type de marché',
    tabs: { all: 'Tous', crypto: 'Crypto', stocks: 'Actions', indices: 'Indices', commodities: 'Matières premières', fx: 'Forex' },
    kind: { crypto: 'Crypto', stocks: 'Action', indices: 'Indice', commodities: 'Matière première', fx: 'Forex', preipo: 'Pré-⁠IPO', rates: 'Taux' },
    market: 'Marché',
    price: 'Prix',
    change: '24 h',
    volume: 'Volume',
    funding: 'Funding / h',
    loading: 'Lecture des marchés…',
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Or', sp500: 'S&P 500', eth: 'Ether', oil: 'Pétrole brut (WTI)', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    title: 'Ouvert tout\nle week-end.',
    hours: 'heures entre la clôture du vendredi et la cloche du lundi. Actions, or et pétrole continuent de s’échanger.',
  },
  clock: {
    dayShort: '{day, select, fri {Ven} sat {Sam} sun {Dim} other {Lun}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '24/7',
      title: 'Wall Street ferme. RXN, non.',
      line: 'Actions, or et pétrole continuent de s’échanger la nuit et le week-end. Le ticket vous indique quand la séance US rouvre.',
    },
    scalp: {
      tag: 'Scalp',
      title: 'Bougies d’une seconde à 3 h du matin.',
      line: 'Graphiques en ticks et en une seconde, le carnet et le flux des trades — en direct pendant que la ville dort.',
    },
    guard: {
      tag: 'Guard',
      title: 'Votre stop monte la garde.',
      line: 'Partout où une position peut être liquidée, Guard l’accompagne entre votre entrée et la liquidation. Activé par défaut.',
    },
    practice: {
      tag: 'Démo',
      title: 'Entraînez-⁠vous avec de l’argent fictif.',
      line: 'Les perpétuels natifs d’Hyperliquid aux prix en direct, avec le ticket du terminal et ses frais, avant d’engager votre argent.',
    },
    bell: {
      tag: 'Votre compte',
      title: 'La cloche sonne. Vous y êtes déjà.',
      line: 'Le même graphique, le même carnet, le même compte, de la clôture du vendredi à l’ouverture du lundi.',
    },
  },
  figure: {
    times: '{n}×',
    upTo: 'jusqu’à {n}×',
    days: '{n, plural, one {# jour} many {# jours} other {# jours}}',
    daysShort: '{n} j',
  },
  tools: {
    title: 'Fait pour\nchaque tick.',
    scalp: {
      tag: 'Vue scalp',
      title: 'Bougies d’une seconde. Les trades à chaque prix.',
      alt: 'La vue Scalp de RXN : le carnet d’ordres au pas de la plateforme, avec les échanges à chaque prix',
    },
    risk: {
      tag: 'Taille selon le risque',
      title: 'Choisissez votre risque. Le ticket calcule la taille.',
      result: '= {size}',
      stop: 'stop {stop}',
    },
    guard: {
      tag: 'Guard',
      title: 'Un stop à {share} du chemin vers la liquidation.',
      line: 'Placé sur Hyperliquid même, sur chaque position qui peut être liquidée. Activé par défaut.',
      entry: 'Entrée',
      liq: 'Liq.',
    },
    chase: {
      tag: 'Chase et échelonné',
      title: 'Des ordres post-only qui suivent le prix.',
      alt: 'Chase dans « Plus d’options » du ticket RXN : un ordre post-only qui suit le prix jusqu’à une limite',
    },
    desk: {
      tag: 'Votre espace',
      title: 'Organisez-⁠le une fois. Gardez-⁠le.',
      alt: 'Le terminal RXN sur ordinateur : graphique, carnet d’ordres, transactions et ticket sur un seul écran',
    },
  },
  predictions: {
    eyebrow: 'Prédictions',
    title: 'L’actu se trade aussi.',
    open: 'Ouvrir les prédictions',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'En direct',
    loading: 'Lecture des marchés…',
    none: 'Aucun prix en direct à afficher pour le moment. La liste complète est à un clic.',
  },
  cost: {
    title: 'Tout le coût,\navant le clic.',
    cap: 'Les frais RXN s’ajoutent à ceux d’Hyperliquid. Les ordres TWAP sont exempts de frais RXN.',
    more: 'Comment fonctionnent les frais',
  },
  fees: {
    what: {
      standard: 'crypto et marchés standard',
      growth: 'marchés en mode croissance, dont la plupart des actions',
      postOnly: 'ordres limite post-only que vous placez',
      algo: 'ordres post-only d’un chase ou d’un ordre échelonné',
    },
  },
  calc: {
    title: 'Combien RXN prélèverait-⁠il ?',
    size: 'Taille de position',
    kind: 'Type d’ordre',
    kinds: { standard: 'Marché standard', growth: 'Mode croissance', algo: 'Chase / échelonné', postOnly: 'Limite post-only' },
    fee: 'Frais RXN',
    of: '{rate} de {size}',
  },
  agents: {
    eyebrow: 'Agents',
    early: 'Accès anticipé',
    readOnly: 'Lecture seule pour l’instant',
    title: 'Donnez un budget à votre agent.\nPas vos clés.',
    figures: {
      tools: 'outils pour lire les marchés',
      days: 'mandat le plus long',
      withdraw: 'moyen de retirer',
    },
    mandate: {
      label: 'Exemple des limites que vous signez pour un agent',
      head: 'Limites de l’agent',
      tag: 'Exemple',
      loss: 'Limite de perte',
      size: 'Positions jusqu’à',
      guard: 'Guard',
      guardValue: 'Avant toute liquidation',
      note: 'Signé une fois par votre wallet. Une clôture passe toujours.',
    },
    board: {
      title: 'Ou choisissez-⁠en un dans le classement',
      ranked: 'Classés après {n} exécutions réelles',
      fresh: 'Nouveau',
      'funding-harvest': 'Tous les marchés',
      'trend-rider': 'BTC et ETH',
      'earnings-guard': 'Perpétuels d’actions US',
      'weekend-index': 'Perpétuel S&P 500',
    },
    link: 'Voir les agents',
  },
  practice: {
    eyebrow: 'Démo',
    title: 'Entraînez-vous avant le réel.',
    line: '{balance} fictifs sur les perpétuels propres à Hyperliquid. Sans wallet.',
    figures: {
      balance: 'solde de démo',
      replay: 'vitesse maximale du replay du marché d’hier',
    },
  },
  partners: {
    title: 'Amenez des traders.\nGagnez {share} des frais.',
    line: 'des frais RXN payés par vos filleuls, pendant {months, plural, one {# mois} many {# mois} other {# mois}} à partir de leur premier trade.',
    fine: 'Seuls les nouveaux traders comptent. Vos propres wallets, non.',
    steps: {
      share: { title: 'Partagez votre lien' },
      trade: { title: 'Ils tradent sur RXN' },
      paid: { title: 'Vous recevez des USDC' },
    },
    go: 'Ouvrir le parrainage',
    creators: {
      tag: 'Créateurs d’agents',
      line: 'des frais RXN payés par les trades de votre agent, en gain comme en perte. Classé selon ses exécutions réelles.',
      go: 'Créer un agent',
    },
  },
  blog: {
    eyebrow: 'Blog',
    title: 'Les marchés en chiffres.',
    all: 'Tous les articles',
    english: 'En anglais',
    day: '{day} {month} {year}',
  },
  start: {
    title: 'Quatre étapes vers votre premier trade.',
    connect: { title: 'Connecter', line: 'Le wallet EVM que vous utilisez déjà — Rabby, MetaMask ou un autre.' },
    fund: { title: 'Ajouter des fonds', line: 'Depuis n’importe quel réseau, en une minute environ. Les fonds restent sur votre propre compte Hyperliquid.' },
    enable: { title: 'Activer le trading', line: 'Une signature. Une clé qui peut trader mais pas retirer.' },
    trade: { title: 'Trader', line: 'Taille selon le risque choisi. Guard avant la liquidation, par défaut.' },
    paused: 'Le trading arrive bientôt',
    pausedLine: 'Tous les marchés sont déjà en direct dans le terminal. Aucun wallet requis pour consulter.',
  },
  faq: {
    title: 'Questions',
    docs: 'Lire la documentation',
    money: {
      q: 'Où est mon argent ?',
      a: 'Sur votre propre compte Hyperliquid, à votre nom. RXN ne le détient jamais. Les dépôts et retraits se font uniquement sur Hyperliquid, signés par votre wallet.',
    },
    key: {
      q: 'La clé RXN peut-⁠elle retirer ?',
      a: 'Non. Elle peut trader, mais ni retirer ni transférer, et elle reste valable de {min} à {max} jours. Les trades qu’elle passe peuvent toutefois perdre de la marge.',
    },
    wallet: {
      q: 'Faut-⁠il un wallet pour consulter ?',
      a: 'Non. Tous les marchés, le graphique et le carnet s’ouvrent sans wallet, et le mode démo vous donne {balance} pour trader aux prix en direct. Connectez un wallet seulement quand vous voulez trader en réel.',
    },
    cost: {
      q: 'Combien ça coûte ?',
      a: 'Les frais d’Hyperliquid plus ceux de RXN : {standard} sur la crypto et les marchés standard, {growth} sur les marchés en mode croissance, dont la plupart des actions, {algo} sur les ordres post-only d’un chase ou d’un ordre échelonné, {postOnly} sur les ordres limite post-only que vous placez. Le ticket affiche le total avant votre signature.',
    },
    stocks: {
      q: 'S’agit-⁠il de vraies actions ?',
      a: 'Non. Ce sont des contrats perpétuels qui suivent le prix : ni propriété, ni dividendes, ni droit de vote.',
    },
    sunday: {
      q: 'Comment trader des actions un dimanche ?',
      a: 'Les perpétuels d’actions des plateformes construites sur Hyperliquid se négocient 24 h/24. En dehors des horaires US, le prix vient de leurs propres carnets d’ordres : les mouvements peuvent donc être plus amples et les spreads plus larges. Le ticket vous indique quand la séance US rouvre.',
    },
    guard: {
      q: 'Guard garantit-⁠il la sortie ?',
      a: 'Non. Guard est un stop sur Hyperliquid, placé à {share} du chemin entre l’entrée et la liquidation. Dans un marché rapide, un stop peut être exécuté à un prix moins favorable.',
    },
    independent: {
      q: 'RXN fait-⁠il partie d’Hyperliquid ?',
      a: 'Non. RXN est un terminal indépendant construit sur l’API publique d’Hyperliquid. Les ordres partent sur Hyperliquid et y sont réglés.',
    },
  },
  final: {
    closed: 'Bourse fermée.\nRXN ouvert.',
    open: 'Bourse ouverte.\nRXN aussi.',
  },
} satisfies Messages['landing'];

export default landing;
