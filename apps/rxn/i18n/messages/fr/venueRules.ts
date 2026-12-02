import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Isolée uniquement',
    reduceOnly: 'Réduction seule',
    notPermitted: 'Non autorisé',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'Pas de prix externe à suivre : l’oracle est la moyenne sur 8 heures de son propre prix de marque, donc le funding peut peser lourd contre le côté le plus chargé.',
    hyperpTerms: 'Marge isolée uniquement, levier jusqu’à {lev}.',
    isolated: 'Sur ce marché, Hyperliquid n’accepte que la marge isolée.',
    strict: 'Marge isolée uniquement, et elle ne peut pas être retirée tant que la position est ouverte.',
    reduceOnly: 'Sur {dex}, ce compte ne peut que réduire ses positions : les autres ordres ne passent pas.',
    removed: '{dex} n’accepte que les ordres des comptes approuvés par son déployeur, et l’approbation de ce compte a été retirée.',
    notApproved: '{dex} n’accepte que les ordres des comptes approuvés par son déployeur, et ce compte n’est pas sur sa liste.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'La marge croisée n’est pas disponible sur ce marché : Hyperliquid n’y accepte que la marge isolée.',
    marginStays: 'Impossible de retirer de la marge de cette position : elle revient à mesure que la position se ferme.',
  },
  send: {
    reduceOnly: 'Part en « Réduction seule » : sur {dex}, ce compte ne peut que réduire, l’ordre n’ouvre donc rien au-delà de la position.',
    rest: 'Part en « Réduction seule » : il ferme la position, et la part au-delà ne s’ouvre pas.',
    unread: 'Part en « Réduction seule » : la position n’a pas été lue, l’ordre ne fait donc que fermer ce qui est ouvert.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'L’ordre qui ouvre {coin} n’est pas parti, car sur {dex} ce compte ne peut que réduire ; le reste de l’action est parti.',
    notApproved: 'L’ordre qui ouvre {coin} n’est pas parti, car {dex} n’a pas approuvé ce compte ; le reste de l’action est parti.',
    removed: 'L’ordre qui ouvre {coin} n’est pas parti, car {dex} a retiré l’approbation de ce compte ; le reste de l’action est parti.',
    cross: 'L’ordre qui ouvre {coin} n’est pas parti, car Hyperliquid n’accepte que la marge isolée sur ce marché ; le reste de l’action est parti.',
    other: 'L’ordre qui ouvre {coin} n’est pas parti, car les règles de Hyperliquid le refusent ici ; le reste de l’action est parti.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Marge',
    cross: 'Croisée sur tous les marchés',
    isolated: 'Isolée uniquement',
    mixed: 'Croisée sur {cross} des {n} marchés',
    rest: 'isolée uniquement sur les autres',
    about: 'Sur une plateforme HIP-3, le déployeur active la marge croisée marché par marché.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Retenu à sa limite de prix',
    heldNote: 'Au-delà de la limite, ses ordres ne sont pas exécutés ; il reprend quand le prix revient.',
    waiting: 'En attente de son déclencheur',
  },
} satisfies Messages['venueRules'];

export default venueRules;
