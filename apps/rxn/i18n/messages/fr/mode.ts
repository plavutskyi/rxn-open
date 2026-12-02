import type { Messages } from '../index.ts';

/** Le mode du compte sur Hyperliquid, dit simplement : une carte sur rxn.gg/portfolio et une ligne sous le ticket. Des faits de la documentation d’Hyperliquid seulement : ni conseil de changer, ni jugement sur le meilleur mode. */
const mode = {
  title: 'Mode du compte',
  name: {
    standard: 'Compte standard',
    unified: 'Compte unifié',
    portfolio: 'Marge de portefeuille',
  },
  means: {
    standard: 'Chaque plateforme de perpétuels a son propre solde, à part du spot : une position ne prend de marge que sur le solde de sa plateforme.',
    unified: 'Un solde par token, en spot : son USDC sert de marge aux perpétuels d’Hyperliquid et à chaque plateforme réglée en USDC.',
    portfolio: 'Le spot et les perpétuels sont margés comme un seul portefeuille : des tokens comme HYPE et BTC comptent dans la marge, pour une part de leur valeur.',
    other: 'Hyperliquid appelle ce mode « {name} ». RXN compte sa marge comme celle d’un compte standard, plateforme par plateforme.',
  },
  fact: {
    venues: 'HIP-3 et prédictions',
    venuesApart: 'Chaque plateforme HIP-3 a son propre solde ; les prédictions s’achètent depuis le spot.',
    venuesShared: 'Les plateformes et prédictions en USDC partagent le même solde USDC ; celles dans un autre token utilisent ce token.',
    liquidation: 'Liquidation',
    byVenue: 'Les positions croisées d’une plateforme partagent son solde et sont liquidées ensemble ; une position isolée repose sur sa propre marge.',
    byAccount: 'Par tranches, au-delà d’un ratio de marge de {ratio}',
    actions: 'Actions par jour',
    upTo: 'Jusqu’à {n}',
    noCap: 'Pas de plafond quotidien',
    limits: 'Limites',
    capped: 'Quand les plafonds d’Hyperliquid sont atteints, le compte revient à une marge sans marge de portefeuille.',
  },
  others: 'Ce qui distingue les modes',
  this: 'ce compte',
  change: {
    money: {
      venue: 'Chaque plateforme de perpétuels a son propre solde, à part du spot.',
      token: 'Un solde par token, en spot, pour chaque plateforme dans ce token.',
      portfolio: 'Le spot et les perpétuels sont margés comme un seul portefeuille.',
    },
    collateral: {
      none: 'Seul le token propre à une plateforme compte dans sa marge.',
      some: 'Des tokens comme HYPE et BTC comptent dans la marge, pour une part de leur valeur.',
    },
    liquidation: {
      venue: 'Les positions croisées d’une plateforme partagent son solde et sont liquidées ensemble ; une position isolée repose sur sa propre marge.',
      account: 'Au-delà d’un ratio de marge de {ratio}, le compte peut être liquidé par tranches.',
    },
    actions: {
      none: 'Pas de plafond quotidien d’actions.',
      limit: 'Jusqu’à {n} actions par jour.',
    },
  },
  set: 'Un réglage du compte sur Hyperliquid, seulement affiché ici. Les clés de RXN ne le changent jamais.',
  docs: 'Documentation d’Hyperliquid',
  about: 'Ce que signifie ce mode',
  more: 'Votre mode dans le portefeuille',
} satisfies Messages['mode'];

export default mode;
