import type { Messages } from '../index.ts';

/** The header's Live / Demo switch and the practice account it opens: the same keys as English's (`../en/demo.ts`). */
const demo = {
  label: 'Mode de trading',
  live: 'Réel',
  demo: 'Démo',
  title: 'Tradez aux prix en direct avec {amount} d’argent fictif',
  elsewhere: 'La démo est ouverte dans un autre onglet. Touchez pour la reprendre ici',
  details: 'Détails du compte',
  guardNone: 'Guard <b>inutile</b>',
} satisfies Messages['demo'];

export default demo;
