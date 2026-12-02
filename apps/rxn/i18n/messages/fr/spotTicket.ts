import type { Messages } from '../index.ts';

/**
 * Mots du spot dans le ticket : acheter et vendre la paire spot d’un perpétuel sur Hyperliquid (UBTC/USDC à côté de BTC) avec la même clé RXN. Le spot achète le jeton lui-même : sans effet de levier ni liquidation, dit simplement, sans promesse. La commission de RXN ne porte que sur les ventes.
 */
const spotTicket = {
  market: { label: 'Perpétuel ou spot', perp: 'Perpétuel', spot: 'Spot' },
  head: { about: 'À propos de {pair}' },
  about: 'Spot : vous achetez le {base} lui-même, payé en entier avec vos {quote} spot. Pas d’effet de levier, pas de liquidation, pas de financement. Pour vendre, il faut le {base} que vous détenez. Hyperliquid prélève sa commission spot sur ce que vous recevez ; la commission de RXN ne porte que sur les ventes.',
  side: { label: 'Acheter ou vendre', buy: 'Acheter', sell: 'Vendre' },
  unit: { label: 'Montant en', coins: '{base}', usd: 'USD' },
  amount: 'Montant',
  held: 'En spot : {coins} {base} · {usd} {quote}',
  reading: 'Lecture de votre solde spot…',
  lines: { pay: 'Vous payez', get: 'Vous recevez', hyperliquid: 'Commission Hyperliquid', hyperliquidUpTo: 'Commission Hyperliquid, au plus', rxn: 'Commission RXN', rxnNone: 'aucune à l’achat', slippage: 'Glissement', total: 'Prix complet', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} en {base}', worst: 'Exécuté au pire à {price}' },
  linesAbout: 'Ce que coûte cet ordre',
  linesAboutText: 'Hyperliquid prélève sa commission spot sur ce que l’ordre reçoit : du {base} à l’achat, des {quote} à la vente. La commission de RXN est de {rate} sur une vente qui peut prendre de la liquidité, 0 en Post-only, et aucune à l’achat. Le glissement est le parcours du carnet à l’écran par rapport à son milieu. Un ordre au marché s’exécute maintenant, au pire au prix affiché, ou pas du tout.',
  act: { buy: 'Acheter du {base}', sell: 'Vendre du {base}', buyFor: 'Acheter du {base} pour {usd}', sellFor: 'Vendre {usd} de {base}' },
  simple: { cost: 'Commissions et glissement jusqu’à {usd}', none: 'Vous ne détenez pas de {base} à vendre' },
  problem: { NO_AMOUNT: 'Saisissez un montant', NO_PRICE: 'Pas encore de prix pour {pair}', NO_TOKEN: 'Vous ne détenez pas de {base} à vendre', NOT_ENOUGH_TOKEN: 'Vous détenez moins de {base} que cette vente', NOT_ENOUGH: 'Pas assez de {quote} en spot pour cet achat', BELOW_MINIMUM: 'Hyperliquid accepte les ordres à partir de 10 $', POST_ONLY_CROSSES: 'À ce prix, l’ordre Post-only prendrait de la liquidité : il serait annulé', DEPTH: 'Le carnet contient moins que cette taille en ce moment', NOT_ENABLED: 'Le spot n’est pas activé dans cette version', NO_BOOK: 'Pas de carnet en direct pour {pair} : rien n’a été envoyé', STALE: 'Le carnet de {pair} ne s’est pas mis à jour depuis quelques secondes : rien n’a été envoyé' },
  move: { needed: 'Votre spot contient moins de {quote} que cet achat. Déplacez d’abord {usd} depuis les perpétuels.', act: 'Déplacer {usd} vers le spot', confirm: 'Confirmez dans votre portefeuille', after: 'Déplacé. Le solde se met à jour dans un instant.' },
  done: { bought: 'Acheté {size} {base} à {price}', sold: 'Vendu {size} {base} à {price}', boughtSize: 'Acheté {size} {base}', soldSize: 'Vendu {size} {base}', resting: 'Votre ordre attend à {price}', unmatched: 'Rien d’exécuté : le carnet n’avait aucune contrepartie dans la limite du prix', silent: 'Pas encore de réponse d’Hyperliquid. Vérifiez votre solde spot avant de réessayer', expired: 'Hyperliquid l’a refusé, arrivé trop tard. Rien n’a été échangé', cancelled: 'Ordre annulé' },
  orders: { title: 'Ordres spot ouverts', cancel: 'Annuler', cancelLabel: 'Annuler l’ordre : {side} {size} à {price}', side: { buy: 'Achat', sell: 'Vente' } },
  confirm: { title: '{act} ?', send: 'Envoyer' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket.
  page: {
    title: 'Spot',
    sub: 'Achetez et gardez des jetons sur Hyperliquid. Sans effet de levier, sans liquidation.',
    metaTitle: 'Spot : acheter et vendre des jetons sur Hyperliquid | RXN',
    metaDescription: 'Achetez et vendez des jetons sur le spot d’Hyperliquid depuis votre propre wallet. Sans effet de levier ni liquidation, avec les frais affichés avant de valider.',
    pairs: 'Paires',
    noLeverage: 'Sans levier',
    available: 'Disponible {amount}',
    shares: 'Part de ce que vous détenez',
    unit: 'Montant en {unit}. Modifier',
    youGet: 'Vous recevez',
    fee: 'Frais',
    details: 'Détails',
    hide: 'Masquer',
    go: '{side, select, buy {Acheter} other {Vendre}} {base} · {amount}',
    reading: 'Lecture des paires spot d’Hyperliquid…',
    none: 'Aucune paire spot à afficher pour le moment. Réessayez dans une minute.',
    perp: 'Trader {coin} avec effet de levier →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
