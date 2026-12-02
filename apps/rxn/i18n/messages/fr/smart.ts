import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: 'Mode d’exécution',
  passive: 'Passif',
  balanced: 'Équilibré',
  urgent: 'Immédiat',
  risk: { mayNot: 'Peut ne pas s’exécuter', after: 'Au marché après {s} s', now: 'Exécuté tout de suite' },
  line: '{risk} · frais RXN {usd}',
  sum: { thin: 'Carnet mince', pastCap: 'Écart large' },
  thin: 'Carnet trop mince',
  pastCap: 'Écart plus large que {cap}',
  noExits: 'Équilibré ne porte ni TP/SL ni taille par risque',
  about: 'À propos des trois modes',
  aboutText: 'Le même ordre, trois façons de l’exécuter, chacune calculée pour votre taille sur le carnet actuel : le prix d’exécution, les frais de Hyperliquid et ceux de RXN, tout compris depuis le prix médian. Passif : un ordre post-only au meilleur bid (au meilleur ask pour vendre) — frais maker de Hyperliquid ; il attend et peut ne jamais s’exécuter si le prix s’éloigne. Équilibré : un chase — post-only au meilleur prix, qui le suit jusqu’à {cap} d’écart, tant que cette page est ouverte ; après {s} secondes le reste part au marché, jamais au-delà de ce prix. Immédiat : un ordre au marché maintenant, à {slip} au plus du prix médian. Une comparaison, pas un conseil : le carnet bouge. Votre choix reste sur cet appareil.',
  button: {
    way: '{way, select, reduce {Réduire} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Équilibré : sans TP/SL',
  },
  allIn: 'Tout compris {price}',
  press: {
    STALE: 'Le carnet ne bouge plus : aucun prix où placer l’ordre. Appuyez à nouveau quand il se met à jour.',
    MOVED: 'Le meilleur prix a bougé depuis l’affichage de la ligne. Vérifiez-la et appuyez à nouveau.',
    NO_PRICE: 'Pas encore de meilleur prix où placer l’ordre. Appuyez à nouveau dans un instant.',
  },
} satisfies Messages['smart'];

export default smart;
