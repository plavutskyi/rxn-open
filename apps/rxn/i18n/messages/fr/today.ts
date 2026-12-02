/**
 * Today, rxn.gg/today, in French: every key of `en/today.ts`, the same values in braces. Plain words a newcomer
 * reads at a glance; never a signal to buy or sell, never a promise.
 */
const today = {
  metaTitle: 'Aujourd’hui : quoi surveiller sur le marché',
  metaDescription: 'Le marché en une ligne, les événements d’aujourd’hui et de demain, et les marchés à regarder. Choisissez-en un à trois pour votre journée.',
  title: 'Aujourd’hui',
  lead: 'Le marché en une ligne, les événements du jour et les marchés à regarder. Choisissez-en un à trois pour votre journée.',
  // {time}: «09:14».
  readAt: 'Lu à {time}',
  readAgain: 'Relire',
  reading: 'Lecture du marché…',
  offline: 'Pas de connexion à Hyperliquid : les chiffres reviendront avec elle.',
  fullScreener: 'Détecteur complet',
  mood: {
    label: 'Le marché',
    up: 'La plupart des marchés montent',
    down: 'La plupart des marchés baissent',
    mixed: 'Pas de direction commune',
    selective: 'soyez sélectif aujourd’hui',
    // {pct}: «62%».
    breadth: '{pct} des marchés en hausse',
    // {market}: «FARTCOIN»; {rate}: «0.031%».
    fundingLongs: 'Le plus parié à la hausse : {market}, les longs paient {rate} par heure',
    fundingShorts: 'Le plus parié à la baisse : {market}, les shorts paient {rate} par heure',
  },
  events: {
    label: 'Événements',
    none: 'Aucune publication ni aucun rapport prévu aujourd’hui ni demain',
    failed: 'Impossible de lire les événements du jour.',
    retry: 'Réessayer',
    cpi: 'Inflation américaine (CPI)',
    jobs: 'Rapport sur l’emploi américain',
    fomc: 'Décision de taux de la Fed',
    eia: 'Stocks de brut américains',
    opec: 'Réunion de l’OPEP',
    // {market}: «NVDA».
    earnings: 'Résultats de {market}',
    // {n}: «2».
    more: '+{n} de plus',
  },
  // When an event is, in the person's own calendar. A time only where the calendar has one; a company's report is said
  // as before the US open or after its close — the calendar knows no more.
  when: {
    today: 'aujourd’hui',
    tomorrow: 'demain',
    // {time}: «16:30».
    todayAt: 'aujourd’hui à {time}',
    tomorrowAt: 'demain à {time}',
    pre: 'avant l’ouverture aux États-Unis',
    post: 'après la clôture aux États-Unis',
    todayPre: 'aujourd’hui avant l’ouverture aux États-Unis',
    todayPost: 'aujourd’hui après la clôture aux États-Unis',
    tomorrowPre: 'demain avant l’ouverture aux États-Unis',
    tomorrowPost: 'demain après la clôture aux États-Unis',
  },
  picks: {
    title: 'À regarder aujourd’hui',
    note: 'Classés par activité : volume, mouvement, funding et niveaux. Ce n’est pas un signal d’achat ou de vente.',
    empty: 'Le marché est calme : rien ne ressort pour l’instant. Être sélectif, c’est aussi un plan.',
    why: {
      // {when}: «today after the US close».
      earnings: 'Publie ses résultats {when}',
      // {kind}: «US crude stocks»; {when}: «today at 16:30».
      eventMarket: '{kind} {when}',
      // {pct}: «0.4%»; {n}: «3» — two at least.
      levelBelow: 'Cours à {pct} au-dessus d’un niveau touché {n, plural, one {# fois} many {# fois} other {# fois}}',
      levelAbove: 'Cours à {pct} en dessous d’un niveau touché {n, plural, one {# fois} many {# fois} other {# fois}}',
      levelAt: 'Cours pile sur un niveau touché {n, plural, one {# fois} many {# fois} other {# fois}}',
      // {rate}: «0.031%».
      crowdedShort: 'Beaucoup parient sur la baisse : les shorts paient {rate} par heure',
      crowdedLong: 'Beaucoup parient sur la hausse : les longs paient {rate} par heure',
      // {pct}: «8.4%»; {volume}: «$120M».
      moveUp: 'En hausse de {pct} sur 24 heures, {volume} échangés',
      moveDown: 'En baisse de {pct} sur 24 heures, {volume} échangés',
      // {pct}: «5.2%».
      ownUp: 'Évolue à part : {pct} d’avance sur BTC aujourd’hui',
      ownDown: 'Évolue à part : {pct} de retard sur BTC aujourd’hui',
      // {x}: «3.1».
      burst: 'Volume à {x} fois son rythme habituel en ce moment',
      // {volume}: «$310M».
      busy: 'L’un des marchés les plus actifs aujourd’hui : {volume} échangés',
    },
    // Where the situation the reason names is over — a fact of the chart, never «where to buy or sell». {price}: «$178.10».
    edge: {
      rise: 'La hausse est rompue sous {price}',
      fall: 'La baisse est rompue au-dessus de {price}',
      support: 'Le niveau cède sous {price}',
      resistance: 'Le niveau cède au-dessus de {price}',
      // {low}: «$176.20»; {high}: «$184.90».
      range: 'Dernières 4 heures : {low} – {high}',
    },
    edgeWhy: {
      rise: 'le plus bas des 4 dernières heures',
      fall: 'le plus haut des 4 dernières heures',
      support: 'le bas du niveau',
      resistance: 'le haut du niveau',
    },
    edgeWait: 'Lecture des bougies…',
    edgeNone: 'Pas encore de limite claire',
    add: 'Ajouter à ma journée',
    added: 'Dans la liste du jour',
    // {max}: «3».
    full: 'Liste pleine ({max})',
    details: 'Détails',
    figures: {
      volume: 'Volume 24 h',
      funding: 'Funding par heure',
      oi: 'Intérêt ouvert',
      activity: 'Score d’activité',
      range: 'Fourchette du jour',
    },
    open: 'Ouvrir dans le terminal',
    // {market}: «NVDA».
    chart: '{market} : prix sur les dernières 24 heures',
  },
  list: {
    title: 'Liste du jour',
    // {n}: «2»; {max}: «3».
    count: '{n} sur {max}',
    empty: 'Ajoutez un à trois marchés de cette lecture. Sur cet appareil, ils restent épinglés avec ★ dans le terminal et dans la vue Scalping.',
    pinned: 'Épinglés avec ★ dans le terminal et dans la vue Scalping, sur cet appareil.',
    // {n}: «5».
    many: 'Votre liste en compte {n} : une journée se passe mieux avec un à trois.',
    // {market}: «NVDA».
    remove: 'Retirer {market}',
    start: 'Commencer dans le terminal',
    desk: 'Ouvrir la vue Scalping',
  },
  rules: {
    title: 'Mes règles du jour',
    connect: 'Connectez un wallet pour voir vos règles : elles sont gardées pour chaque wallet sur cet appareil.',
  },
  disclaimer: 'Les chiffres sont les données en direct d’Hyperliquid, calculées par le moteur de RXN. Ce n’est pas un conseil d’achat ou de vente ; aucun résultat n’est promis.',
};

export default today;
