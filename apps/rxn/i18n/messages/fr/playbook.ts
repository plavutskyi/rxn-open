import type { Messages } from '../index.ts';

/**
 * Words of a playbook in French: the card of a HIP-3 position before an event that can jump past a stop, its
 * numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor the Guard
 * protects from a gap. No promise.
 */
const playbook = {
  name: 'Plan',
  about: 'À propos de ce plan',
  head: '{event}',
  liquidates: 'À {leverage}×, un mouvement de {move} contre vous la liquide',
  noLiquidation: 'Pas de prix de liquidation sur cette marge',
  guard: 'Guard {price} · à {move}',
  guardOff: 'Guard désactivé',
  stop: 'Stop {price} · à {move}',
  gap: 'Ni le stop ni le Guard ne protègent d’un gap : si le prix saute au-delà, ils peuvent s’exécuter loin de leur niveau, ou pas du tout.',
  internal: '{from} – {until} : le prix propre de l’action est figé, donc sur XYZ {coin} ne bouge qu’avec les échanges sur Hyperliquid — et peut sauter à son retour.',
  within: 'Sa valeur vaut {leverage}× sa marge : dans le ≤{cap}× recommandé par RXN pour cet événement.',
  reduced: 'Déjà réduite pour cet événement. Toujours à {leverage}× : la marge a baissé avec la valeur, fermer davantage ne fera pas baisser ce chiffre.',
  reduce: 'Réduire à {cap}×',
  moveStop: 'Rapprocher le stop',
  addStop: 'Placer un stop',
  keep: 'Laisser tel quel',
  kept: 'Laissé tel quel.',
  change: 'Modifier',
  advice: 'Recommandation de RXN, pas une prévision : au plus {cap}× pendant cet événement. La carte n’agit jamais seule : chaque action est un ordre que vous vérifiez d’abord, et aucune n’augmente la position.',
  sources: 'Source : <sources></sources>. Heures dans votre fuseau horaire.',
  reduceReview: {
    title: 'Réduire {coin} à {cap}× ?',
    what: 'Clôture {size} {coin} au marché. Réduction uniquement : l’ordre ne peut que réduire la position.',
    left: 'Il reste {size} {coin}, soit {value} — {leverage}× la marge actuelle de {margin}. Frais d’environ {fee}.',
    whole: 'C’est toute la position : il resterait moins d’un lot. Frais d’environ {fee}.',
    act: 'Réduire',
  },
  stopReview: {
    title: 'Déplacer le stop sur {coin}',
    field: 'Prix du stop',
    fires: 'Se déclenche sur un mouvement de {move}. Exécuté là : {result}, frais inclus.',
    problem: {
      NO_PRICE: 'Saisissez un prix.',
      SIDE: 'C’est de l’autre côté du prix : il se déclencherait aussitôt.',
      LOOSER: 'Plus loin que votre stop actuel ({at}) : ici, un stop ne peut que se rapprocher.',
      PAST_LIQUIDATION: 'Au-delà du prix de liquidation ({at}).',
    },
    note: 'Dans un gap, il peut s’exécuter loin du stop, ou pas du tout.',
    act: 'Déplacer le stop',
  },
  after: '{kind, select, earnings {Après les résultats} closed {Après la réouverture} other {Après {title}}}',
  afterOf: '{coin} · {kind, select, earnings {après les résultats} closed {après la réouverture} other {après {title}}}',
  jump: '{gap, select, yes {Gap} other {Pas de gap}} : {move} {span, select, report {sur l’ensemble des résultats} other {en 5 minutes}} ({from} → {to}).',
  jumpUnknown: 'Le prix autour de ce moment ne peut pas être lu pour l’instant.',
  fired: {
    guard: 'Le Guard a clôturé {size} {coin} à {price}{trigger, select, yes { — il était à {at}} other {}}.',
    stop: 'Votre stop a clôturé {size} {coin} à {price}{trigger, select, yes { — il était à {at}} other {}}.',
    liquidation: 'Liquidation : {size} {coin} à {price}.',
    close: 'Clôturé : {size} {coin} à {price}.',
    none: 'Rien n’a clôturé la position.',
  },
  dismiss: 'Fermer',
  dismissOf: 'Fermer le plan pour {coin}',
} satisfies Messages['playbook'];

export default playbook;
