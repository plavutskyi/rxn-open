import type { Messages } from '../index.ts';

/** Compteur de frais sur rxn.gg/portfolio : les 30 derniers jours et le bilan de la semaine. Des faits seulement : ni jugement ni « tradez plus ». */
const meter = {
  month: '30 derniers jours',
  week: '7 derniers jours',
  since: 'Depuis le {day}',
  volume: 'Volume',
  fees: 'Frais',
  funding: 'Funding',
  net: 'Résultat net',
  netNote: '{funding, select, part {trades clôturés, après frais ; funding partiel} other {trades clôturés, après frais et funding}}',
  share: 'Frais = {pct} de la valeur moyenne du compte ({value})',
  perDay: 'Trades par jour',
  closed: '{n, plural, one {# trade clôturé} many {# trades clôturés} other {# trades clôturés}}',
  makerTaker: 'Maker · Taker',
  ofVolume: 'part du volume',
  guard: 'Guard déclenché',
  times: '{n, plural, one {# fois} many {# fois} other {# fois}}',
  noneMonth: 'Aucun trade sur les 30 derniers jours.',
  noneWeek: 'Aucun trade sur les 7 derniers jours.',
  about: 'Comment ces chiffres sont calculés',
  about1: 'D’après vos exécutions et votre funding sur Hyperliquid : les mêmes chiffres que votre carte Résultats. Positions clôturées uniquement.',
  about2: 'Frais : tous les frais des perpétuels, ceux d’Hyperliquid et de RXN. Volume : le chiffre d’Hyperliquid lui-même, perpétuels et spot.',
  about3: 'Maker : votre ordre a attendu dans le carnet d’ordres. Taker : il a été exécuté aussitôt contre le carnet.',
  about4: 'Guard : le stop de RXN avant la liquidation. Déclenché : il a clôturé une position.',
  about5: 'Chaque chiffre est arrondi du côté le moins favorable pour vous.',
  about6: 'Le Résultat net ne compte que les trades clôturés ; le PnL au-dessus compte aussi les positions ouvertes.',
} satisfies Messages['meter'];

export default meter;
