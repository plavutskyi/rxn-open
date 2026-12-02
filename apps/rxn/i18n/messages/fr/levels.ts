import type { Messages } from '../index.ts';

/** Niveaux sur le graphique du terminal : où le prix a rebroussé, la fourchette du jour, lignes de tendance et gros ordres du carnet. */
const levels = {
  label: 'Niveaux',
  show: 'Niveaux sur le graphique',
  head: 'Où le prix a déjà fait demi-tour, la fourchette du jour, les lignes de tendance et les gros ordres du carnet. Ce que le prix a fait, pas une prévision.',
  kinds: {
    levels: 'Niveaux',
    day: 'Plus haut et plus bas du jour',
    lines: 'Lignes de tendance',
    big: 'Gros ordres',
  },
  hints: {
    levels: 'Les prix où il a fait demi-tour au moins deux fois, sur bougies 1h, 4h et 1j : les deux plus proches au-dessus et en dessous.',
    day: 'Aujourd’hui depuis 00:00 UTC, comme Hyperliquid compte la journée.',
    lines: 'Une ligne oblique passant par trois retournements. Le graphique montre où elle se trouve maintenant.',
    big: 'Un niveau du carnet plusieurs fois plus gros que les autres, à moins de {pct} du prix.',
  },
  line: {
    level: 'Niveau · {n, plural, one {# contact} many {# contacts} other {# contacts}}',
    dayHigh: 'Plus haut du jour',
    dayLow: 'Plus bas du jour',
    support: 'Support de tendance {arrow}',
    resistance: 'Résistance de tendance {arrow}',
    bid: 'Gros ordre d’achat {usd} · {pct} · {age}',
    ask: 'Gros ordre de vente {usd} · {pct} · {age}',
    bidCard: 'Gros ordre d’achat {usd}',
    askCard: 'Gros ordre de vente {usd}',
  },
  age: {
    under: '<1 min',
    m: '{m} min',
    hm: '{h} h {m} min',
  },
  touches: '{n, plural, one {# contact} many {# contacts} other {# contacts}}',
  stands: 'en place depuis {age}',
  eats: '≈{age} d’échanges habituels',
  now: 'Sur le graphique',
  pick: 'Quoi afficher',
  states: {
    off: 'Activez pour voir les niveaux de ce marché.',
    reading: 'Lecture des bougies…',
    waiting: 'Le trading d’abord : les niveaux dans un instant.',
    thin: 'Trop peu de transactions sur ce marché pour des niveaux.',
    few: 'Pas encore assez d’historique sur ce marché pour des niveaux.',
    failed: 'Hyperliquid n’a pas répondu. Nouvel essai.',
    none: 'Aucun niveau près du prix.',
    noBig: 'Aucun gros ordre près du prix pour le moment.',
    noBook: 'Ouvrez le carnet d’ordres de ce marché pour voir les gros ordres.',
  },
  frames: {
    h1: '1h',
    h4: '4h',
    d1: '1j',
  },
} satisfies Messages['levels'];

export default levels;
