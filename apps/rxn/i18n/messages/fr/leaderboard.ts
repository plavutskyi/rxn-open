import type { Messages } from '../index.ts';

const leaderboard = {
  title: 'Classement',
  past: 'Les performances passées ne préjugent pas des performances futures.',
  card: {
    kicker: 'SAISON {season} · {metric, select, volume {VOLUME} other {PNL}} · {period, select, week {CETTE SEMAINE} month {4 DERNIÈRES SEMAINES} other {SAISON}}',
  },
  post: '{metric, select, volume {{figure} de volume} other {{figure} de PnL}} sur RXN {period, select, week {pendant la semaine {week}} month {sur les 4 dernières semaines} other {depuis le début de la saison {season}}} : rang #{rank} sur {of}.',
  sub: 'Saison {n} · traders RXN',
  volume: 'Volume',
  pnl: 'PnL',
  week: 'Semaine',
  month: 'Mois',
  season: 'Saison',
  table: 'Tableau',
  period: 'Période',
  search: 'Chercher un wallet 0x…',
  searchLabel: 'Chercher un wallet',
  you: 'Vous',
  notOn: 'Pas encore dans ce tableau',
  share: 'Partager',
  rank: 'Rang',
  trader: 'Trader',
  showMore: 'Voir plus',
  noMatch: 'Aucun wallet de ce tableau ne correspond.',
  noOne: 'Personne dans ce tableau pour l’instant.',
  ranked: '{n, plural, one {{n} classé} many {{n} classés} other {{n} classés}}',
  top: 'Top {shown} sur {of}',
  how: 'Mode de calcul',
  rule1: 'Le volume, c’est ce que vous avez tradé via RXN. Une semaine où les règles des points ont signalé un dixième ou plus de vos propres exécutions ne compte pas.',
  rule2: 'Le PnL additionne les dollars de chaque semaine où vous figurez au tableau hebdomadaire du PnL, qui demande au moins $1 000 sur le compte, $25 000 tradés sur RXN, 5 exécutions de clôture sur 2 jours et un levier jamais au-dessus de 20×.',
  rule3: 'Mois correspond aux quatre dernières semaines de la saison ; Saison, à toutes les semaines écoulées. Mis à jour une fois par semaine, après le calcul de la semaine.',
  rule4: 'Calculé à partir des données publiques d’Hyperliquid sur les exécutions de RXN.',
  notYetLine: 'Tradez sur RXN cette semaine pour figurer dans les premiers tableaux : volume et PnL.',
  openTerminal: 'Ouvrir le terminal',
} satisfies Messages['leaderboard'];

export default leaderboard;
