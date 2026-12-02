import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Ordre',
    simple: 'Simplifié',
    pro: 'Avancé',
  },
  terms: '1× · isolée',
  guard: '{on, select, yes {Guard activé} other {Guard désactivé}}',
  noLiquidation: 'sans liquidation',
  guardTurnOn: 'Activer',
  amount: 'Montant',
  free: 'Disponible {usd}',
  act: '{way, select, buy {Acheter {coin}} sell {Vendre {coin}} long {Long {coin}} close {Clôturer {coin}} other {Short {coin}}}',
  actFor: '{way, select, buy {Acheter {coin} pour {usd}} sell {Vendre {coin} pour {usd}} long {Long {coin} · {usd}} other {Short {coin} · {usd}}}',
  close: 'Clôturer {coin} · {usd}',
  lines: {
    lose: 'Perte maximale ≈ {usd}',
    loseAbout: 'À 1× en marge isolée, vous perdez au plus ce que vous engagez : {usd} avec les frais d’ouverture.',
    noLiquidation: '{way, select, buy {Un achat} sell {Une vente} long {Un Long} other {Un Short}} à 1× n’a pas de prix de liquidation : aucun stop automatique n’est placé.',
    guardAbout: '{way, select, buy {Sur un achat} sell {Sur une vente} long {Sur un Long} other {Sur un Short}}, Guard ferme la position avant la liquidation, mais un prix qui saute — à une ouverture, sur une nouvelle — peut le dépasser.',
    pay: 'Vous payez ≈ {usd}',
    payAbout: 'Pour ouvrir maintenant, sur le carnet en direct : les frais de Hyperliquid, ceux de RXN et ce qu’ajoute la profondeur du carnet pour cette taille. Fermer coûte à peu près autant ; garder coûte le financement.',
    counting: 'Calcul sur le carnet en direct…',
    open: 'Bourse ouverte jusqu’à {time}',
    closed: 'Bourse fermée jusqu’à {time} : le prix suit le carnet, le spread est plus large',
    hoursAbout: 'Hyperliquid négocie {coin} jour et nuit. Tant que sa bourse américaine est fermée, le prix ne suit que le carnet de Hyperliquid : le spread est plus large et l’ouverture peut sauter un stop.',
  },
  held: 'Vous détenez {coin} à {leverage}× en marge {mode, select, cross {croisée} other {isolée}} : cette position se gère en Avancé.',
  passport: {
    about: 'À propos de {coin}',
    what: 'Ce que c’est',
    future: '{stock, select, yes {Un contrat perpétuel, pas une action : ni propriété ni dividendes} other {Un contrat perpétuel : vous ne détenez pas la crypto elle-même}}',
    listed: 'Listé par',
    price: 'Prix issu de',
    oracleDeployer: 'L’oracle du déployeur',
    oracleHyperliquid: 'L’oracle de Hyperliquid : une médiane des grandes plateformes',
    growth: 'Mode croissance',
    growthYes: 'Actif : frais réduits sur ce marché',
    holding: 'Un jour de détention de {usd}',
    holdingPays: '{stock, select, yes {un achat paie ≈ {fee}, une vente le reçoit} other {un long paie ≈ {fee}, un short le reçoit}}',
    holdingGets: '{stock, select, yes {un achat reçoit ≈ {fee}, une vente le paie} other {un long reçoit ≈ {fee}, un short le paie}}',
  },
} satisfies Messages['simple'];

export default simple;
