import type { Messages } from '../index.ts';

const chart = {
  label: 'Graphique {market}',
  tickLine: 'Ligne de ticks {market}',

  intervals: {
    seconds: 'Secondes',
    minutes: 'Minutes',
    hours: 'Heures',
    days: 'Jours et plus',
    trades: 'Par nombre de trades',
    tick: 'Tick',
    tickLabel: 'Ligne de ticks',
    all: 'Tous les intervalles',
    pin: 'Épingler {interval}',
    unpin: 'Désépingler {interval}',
  },

  settings: {
    label: 'Paramètres du graphique',
    volume: 'Volume',
    funding: 'Funding',
    interest: 'Intérêt ouvert',
    grid: 'Grille',
    spot: 'Niveau spot',
    candles: 'Bougies',
    scale: 'Échelle',
    colours: 'Couleurs',
    zone: 'Fuseau horaire',
    device: 'Cet appareil',
    styles: {
      candles: 'Bougies',
      hollow: 'Creuses',
      bars: 'Barres',
      line: 'Ligne',
    },
    scales: {
      linear: 'Lin.',
      log: 'Log.',
      percent: '%',
    },
    colors: {
      mint: 'Menthe et flamme',
      classic: 'Sarcelle et rose',
      contrast: 'Bleu et ambre',
      mono: 'Blanc et ardoise',
    },
    zones: {
      utc: 'UTC',
      newYork: 'New York',
      chicago: 'Chicago',
      london: 'Londres',
      kyiv: 'Kyiv',
      dubai: 'Dubaï',
      singapore: 'Singapour',
      hongKong: 'Hong Kong',
      tokyo: 'Tokyo',
      sydney: 'Sydney',
    },
  },

  layers: {
    label: 'Lignes sur le graphique',
    labelHidden: 'Lignes sur le graphique : {n} masquées',
    head: 'Ce qui, de votre compte, s’affiche sur les bougies. Masqué ici, cela reste dans Positions et Ordres.',
    kinds: {
      position: 'Position et PnL',
      orders: 'Ordres, TP et SL',
      liquidation: 'Liquidation',
      guard: 'Guard',
    },
    fills: 'Mes achats et ventes',
    tags: 'Étiquettes',
    tagStyles: { compact: 'Compactes', full: 'Complètes' },
    showAll: 'Tout afficher',
    hideAll: 'Tout masquer',
  },

  menu: {
    label: 'Menu du graphique',
    order: 'Ordre à {price}',
    notLive: 'Les données du graphique ne sont pas en direct.',
    alert: 'Alerte à {price}',
    removeAlert: 'Supprimer l’alerte à {price}',
    blocked: 'Les notifications sont bloquées dans ce navigateur.',
    reading: 'Lecture du marché…',
    copy: 'Copier {price}',
    copied: 'Copié',
    reset: 'Réinitialiser la vue',
  },

  alertAbove: 'Au-dessus',
  alertBelow: 'En dessous',

  tick: {
    lastPrice: 'Dernier prix {market}',
    lastPriceAt: 'Dernier prix {market}, {price}',
    entry: 'Entr.',
    tp: 'TP',
    sl: 'SL',
    liquidation: 'Liq.',
  },

  bigTrades: {
    label: 'Gros trades, {threshold} et plus',
    title: 'Gros trades',
    from: '{threshold}+',
    seconds: '{n} s',
    minutes: '{n} min',
    hours: '{n} h',
  },
  draft: { buy: 'Achat', sell: 'Vente', shown: 'Brouillon d’ordre', hide: 'Masquer', guard: 'Guard une fois envoyé' },
} satisfies Messages['chart'];

export default chart;
