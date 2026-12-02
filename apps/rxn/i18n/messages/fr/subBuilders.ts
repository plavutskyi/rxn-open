import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in French: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Non envoyé : les parts des frais RXN pour {who} totalisent {total} %, au-delà du plafond de {limit} % fixé sur ce site. Envoyé sans elles, ces parts seraient perdues sans que personne le voie. Clôturer une position et vendre ce que vous détenez fonctionne toujours.',
    whole: 'Non envoyé : les parts des frais RXN pour {who} totalisent {total} %, plus que la totalité des frais. Envoyé sans elles, ces parts seraient perdues sans que personne le voie. Clôturer une position et vendre ce que vous détenez fonctionne toujours.',
    split: 'Les ordres qui clôturent sont partis, sans les parts ; ceux qui ouvrent ont été retenus. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'l’auteur',
    agent: 'le créateur de l’agent',
    partner: 'le partenaire',
    order: 'cet ordre',
    two: '{a} et {b}',
    three: '{a}, {b} et {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
