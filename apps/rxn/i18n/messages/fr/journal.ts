/**
 * The trader journal and the week's mirror, in this language: every key of `en/journal.ts`, the same values in
 * braces.
 */
const journal = {
  tab: 'Trades',
  lead: 'Vos propres trades, chacun avec le marché à son entrée.',
  device: 'Vos notes restent sur cet appareil.',
  empty: 'Aucun trade à vous ces 30 derniers jours.',
  more: 'Voir plus',
  open: 'Ouvert',
  capped: 'Hyperliquid fournit les 2 000 dernières exécutions : les trades plus anciens ne sont pas ici.',
  partial: 'Certaines données de marché n’ont pas chargé : ces entrées indiquent « Non lu ».',
  // The trades' results without the funding of their hours, when it could not be read.
  beforeFunding: 'hors financement',
  noFunding: 'Une partie du financement n’a pas chargé : ces trades sont après frais, hors financement. Il se charge à votre prochaine visite.',
  // While the funding of the trades' hours is still being read.
  fundingReading: 'Financement en cours de chargement : d’ici là, résultats après frais.',
  // Builder-deployed markets: their funding is not counted in the results yet.
  hip3Funding: 'Certains marchés d’autres plateformes : après frais, hors financement — Hyperliquid ne le fournit pas en entier.',
  entry: 'Prix d’entrée',
  funding: 'Financement',
  fundingRate: '{rate} par heure',
  trend: 'Tendance',
  frames: {
    h1: '1 h',
    h4: '4 h',
    d1: '1 j',
  },
  way: {
    up: 'Hausse',
    down: 'Baisse',
    flat: 'Latéral',
    unread: 'Non lu',
  },
  align: {
    with: 'Avec la tendance',
    against: 'Contre la tendance',
    mixed: 'Mixte',
    unread: 'Non lu',
  },
  checks: {
    AGAINST_TREND: 'Contre la tendance',
    REENTRY_AFTER_GUARD: 'Nouvelle entrée après Guard',
    TOPUP_AFTER_LIMIT: 'Dépôt après la limite du jour',
    OVERNIGHT: 'Gardé la nuit',
  },
  plan: 'Plan',
  noPlan: 'Sans plan',
  why: {
    trend: 'Tendance',
    level: 'Niveau',
    news: 'Actu',
    other: 'Autre',
  },
  planLine: '{why} · stop {stop} · risque {risk}',
  // A closed trade's result in parts: each line whole, {funding} — a number only (funded).
  result: 'Résultat',
  resultLine: {
    funded: 'PnL {pnl} · frais {fees} · financement {funding}',
    reading: 'PnL {pnl} · frais {fees} · financement en chargement',
    unread: 'PnL {pnl} · frais {fees} · financement non chargé',
    hip3: 'PnL {pnl} · frais {fees} · Hyperliquid ne fournit pas en entier le financement de ce marché',
  },
  news: 'Actualités de cette heure',
  noNews: 'Aucun titre à cette heure',
  note: 'Ma note',
  add: 'Ajouter une note',
  edit: 'Modifier',
  save: 'Enregistrer',
  cancel: 'Annuler',
  placeholder: 'Pourquoi je suis entré, ce que j’ai vu',
  notSaved: 'Ce navigateur ne garde rien : la note dure le temps de cette visite.',
  mirror: {
    title: 'Cette semaine',
    with: 'Avec la tendance',
    against: 'Contre la tendance',
    afterGuard: 'Après Guard',
    kept: 'Plan tenu',
    broken: 'Plan rompu',
    mixed: 'Mixte',
    unread: 'Non lu',
    closed: 'Clôturés',
    // {count}: «2» — the week's closed trades whose result is without funding.
    unfunded: '{count} hors financement',
    reading: 'financement en chargement',
    planPending: 'une fois le financement chargé',
    open: 'Ouverts',
    none: 'Aucun trade clôturé cette semaine.',
    // What the week could not count. {count}: «2»; {date}: «Nov 10, 14:00».
    outside: 'Non comptés : {count} clôturés cette semaine, ouverts il y a plus de 30 jours ou avant la plus ancienne exécution lue.',
    before: 'Hyperliquid fournit les 2 000 dernières exécutions : cette semaine avant le {date} n’est pas comptée.',
    about: 'Comment la semaine est comptée',
    about1: 'Avec la tendance : à l’entrée, 1 h, 4 h et 1 j allaient dans le sens du trade. Contre : les trois dans l’autre sens. Mixte : le reste.',
    about2: 'Après Guard : ouvert après que Guard a fermé deux fois en 6 heures le même marché dans le même sens.',
    about3: 'Les trades clôturés cette semaine, du lundi au dimanche selon l’horloge de cet appareil, et ce qu’ils ont rapporté après frais et financement.',
    about3Fees: 'Les trades clôturés cette semaine, du lundi au dimanche selon l’horloge de cet appareil, et ce qu’ils ont rapporté après frais ; le financement seulement là où il a chargé.',
    about4: 'Une tendance, c’est ce que le prix a fait, pas une prévision.',
    // {times}: «1.5».
    about5: 'Plan rompu : un trade ouvert avec un plan a dépassé la taille du plan, ou perdu plus de {times}× le risque du plan.',
  },
};

export default journal;
