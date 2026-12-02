/**
 * Words of rxn.gg/news in French («vous»): the list, the sections, an article's frame, the author, how the desk
 * works and its method, written whole by the server (lib/news/pages.ts). An article's own words are in its translation
 * (content/news/fr/). The titles and descriptions for search are `meta`.
 */
const news = {
  skip: 'Aller au contenu',
  blog: 'Blog',
  sub: 'Des leçons, des marchés et ce que nous construisons. Chaque chiffre est lu dans les données.',
  howWeWork: 'Comment nous travaillons',
  methodology: 'Méthodologie',
  rss: 'Flux RSS',
  sections: 'Rubriques',
  all: 'Tout',
  empty: {
    title: 'Les premiers articles arrivent.',
    text: 'Des données de marché, vérifiées et approuvées avant leur mise en ligne.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'Actualités', line: 'Ce qui vient de se passer sur les marchés d’Hyperliquid, en chiffres.' },
    learn: { name: 'Apprendre', line: 'Comment fonctionnent RXN et les contrats perpétuels : frais, ordres, risque et terminal, expliqués simplement.' },
    'stocks-indices': { name: 'Actions et indices', line: 'Les perpétuels sur actions et indices d’Hyperliquid : résultats, publications réglementaires et trading quand les Bourses sont fermées.' },
    crypto: { name: 'Crypto', line: 'Bitcoin, Ether et le reste de la crypto sur Hyperliquid, en chiffres.' },
    'commodities-fx': { name: 'Or, pétrole et forex', line: 'L’or, l’argent, le pétrole et les devises en perpétuels sur Hyperliquid, en chiffres.' },
    predictions: { name: 'Prédictions', line: 'Les marchés de prédiction sur RXN et Hyperliquid : ce qu’ils sont, comment ils se règlent, ce qui s’est échangé.' },
    'rxn-updates': { name: 'Nouveautés RXN', line: 'Ce qui change dans le terminal RXN, et comment ça marche.' },
  },
  categoryEmpty: {
    title: 'Aucun article dans cette rubrique pour l’instant.',
    text: 'Chacun est approuvé par une personne avant sa mise en ligne.',
  },
  chip: {
    draft: 'Brouillon · non approuvé',
    sample: 'Exemple · absent de rxn.gg',
    corrected: 'Corrigé',
    english: 'En anglais',
  },
  // {when}: a day and a time, «2 nov. 2026, 10:00 UTC».
  published: 'Publié le {when}',
  notPublished: 'Non publié',
  updated: 'Mis à jour le {when}',
  seeCorrections: 'Voir les rectificatifs',
  corrections: 'Rectificatifs',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'Trader {ticker} sur RXN',
  tradeAny: 'Trader sur RXN',
  made: {
    guide: 'Chaque chiffre est celui qu’indique rxn.gg/docs, vérifié par du code.',
    data: 'Rédigé à partir des données. Chaque chiffre vérifié par du code.',
    approved: 'Approuvé par une personne avant publication.',
    notApproved: 'Pas encore approuvé par une personne.',
  },
  sources: 'Sources des données',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n} min de lecture',
  onThisPage: 'Sur cette page',
  keepLearning: 'Continuer à apprendre',
  startHere: 'Commencez ici',
  startHereLine: 'Pas à pas, sur les vrais écrans du terminal.',
  latest: 'Les plus récents',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Français».
  translated: 'Traduit de l’anglais. Chaque chiffre est celui de l’original, vérifié par du code.',
  readEnglish: 'Lire en anglais',
  untranslated: 'Cet article n’est pas encore traduit ({language}). Le voici en anglais.',
  breadcrumb: 'Fil d’Ariane',
  author: {
    line: 'Les marchés Hyperliquid en chiffres. Rédigé par un modèle, chaque chiffre vérifié par du code, chaque article approuvé par une personne.',
    articles: 'Ses articles',
    none: 'Aucun article pour l’instant.',
    noneText: 'Chacun est approuvé par une personne avant sa mise en ligne.',
  },
  steps: {
    title: 'Comment ça marche',
    read: 'Lire',
    readText: 'Du code lit les données publiques d’Hyperliquid. Aucun modèle ne devine un chiffre.',
    draft: 'Rédiger',
    draftText: 'Un modèle écrit le texte à partir de ces chiffres, en anglais, puis le traduit dans les langues du site.',
    check: 'Vérifier',
    checkText: 'Du code confronte chaque chiffre du texte et de chaque traduction aux données, et chaque mot à nos règles.',
    approve: 'Approuver',
    approveText: 'Une personne lit l’article en anglais et l’approuve. Rien n’est mis en ligne sans cela.',
  },
  how: {
    sub: 'Un modèle rédige. Du code vérifie chaque chiffre. Une personne approuve chaque article.',
    rules: 'Nos règles',
    rule1: 'Des faits et des chiffres, avec leur source et leur heure en UTC.',
    rule2: 'Ni prévisions, ni conseils, ni promesses de rendement.',
    rule3: 'Nous ne reprenons pas les articles d’autres médias : un fait, un chiffre, un lien vers la source d’origine.',
    rule4: 'Les rectificatifs restent sur l’article, datés, en haut et en bas de page.',
    model: 'Ce que fait le modèle, et ce qu’il ne fait pas',
    model1: 'Le modèle écrit des phrases autour de chiffres que le code a déjà lus. Il n’a pas son mot à dire sur la valeur d’un chiffre : si le texte contient un chiffre absent des données de l’article, l’article est bloqué avant qu’une personne ne le voie.',
    model2: 'Une personne lit chaque article avant sa mise en ligne et peut le modifier ou l’écarter. Rien n’est publié automatiquement.',
    languages: 'Autres langues',
    languages1: 'Chaque article est écrit en anglais, puis traduit dans les autres langues du site une fois approuvé par une personne. Du code vérifie que chaque chiffre, ticker et lien d’une traduction est celui de l’original ; une traduction qui échoue n’est pas affichée, et la page donne le texte anglais à la place.',
    mistakes: 'Erreurs',
    mistakes1: 'Si nous nous trompons, nous corrigeons et le signalons sur l’article : ce qui a changé, et quand. La date de la modification s’affiche à côté de la date de publication.',
  },
  method: {
    sub: 'D’où viennent nos chiffres, et comment nous les arrondissons.',
    data: 'Les données',
    source: 'Provenance.',
    sourceText: 'L’API publique d’Hyperliquid : marchés, prix, bougies, financement et intérêt ouvert.',
    time: 'Heure.',
    timeText: 'UTC. Une journée va de 00:00 à 24:00 UTC ; le week-end, c’est le samedi et le dimanche, en UTC.',
    volume: 'Volume.',
    volumeText: 'Notionnel, en dollars américains. Quand nous l’estimons à partir des bougies, l’article le précise.',
    rounding: 'Arrondi.',
    roundingText: 'Deux ou trois chiffres significatifs. Chaque chiffre d’un article est conservé dans ses données avec sa source, et du code vérifie le texte au regard de ces données.',
    weekend: 'Prix le week-end et les jours fériés',
    weekendText: 'Les marchés HIP-3 s’échangent 24/7, y compris quand les Bourses qui cotent leurs sous-jacents sont fermées. Le week-end, les prix viennent du carnet d’ordres jusqu’à l’ouverture : ils peuvent donc s’écarter du cours d’ouverture du sous-jacent.',
    dont: 'Ce que nous ne faisons pas',
    dontText: 'Nous ne prévoyons pas les prix et ne disons à personne quoi trader. Un chiffre sur rxn.gg/news décrit ce qui s’est passé sur Hyperliquid, à l’heure qu’il indique.',
  },
  lost: {
    title: 'Introuvable',
    text: 'Cet article n’est pas sur rxn.gg.',
    all: 'Tous les articles',
  },
  unavailable: {
    title: 'De retour bientôt',
    text: 'Le blog est indisponible pour le moment.',
    open: 'Ouvrir le terminal',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'Blog RXN | Les marchés Hyperliquid en chiffres', description: 'Les marchés Hyperliquid en données : actions, indices et matières premières HIP-3, financement, listings et week-ends. Chaque chiffre est lu dans les données.' },
    howWeWork: { title: 'Comment nous travaillons | Blog RXN', description: 'Comment se fait le Blog RXN : un modèle rédige à partir des données d’Hyperliquid, du code vérifie chaque chiffre et une personne approuve chaque article.' },
    methodology: { title: 'Méthodologie | Blog RXN', description: 'D’où viennent les chiffres du Blog RXN : l’API publique d’Hyperliquid, journées UTC, volume notionnel, arrondis et prix du week-end.' },
    author: { title: 'RXN Data Desk | Blog RXN', description: 'RXN Data Desk raconte les marchés Hyperliquid en chiffres : rédigé par un modèle, chaque chiffre vérifié par du code, chaque article approuvé par une personne.' },
    category: '{name} | Blog RXN',
    article: '{title} | Blog RXN',
    lost: 'Introuvable | Blog RXN',
    lostText: 'Cette page n’est pas sur rxn.gg.',
    unavailable: 'Indisponible | Blog RXN',
    previewAlt: 'RXN — Tous les marchés. Un seul terminal. Crypto, actions, indices, pré-IPO, or, pétrole et forex. Contrats perpétuels 24/7, sur Hyperliquid.',
  },
};

export default news;
