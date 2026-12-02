/** Mots de rxn.gg/learn en français : les leçons du blog par niveaux et la mention d’un article sur une fonction pas encore activée. */
const learn = {
  title: 'Apprendre RXN',
  sub: 'Des leçons courtes, sur les vrais écrans du terminal. Commencez à votre niveau.',
  levels: 'Niveaux',
  step: 'Niveau {n}',
  level: {
    look: { name: 'Découvrir', line: 'Sans wallet : lire un marché, son carnet d’ordres et le coût d’un trade.' },
    demo: { name: 'Mode démo', line: 'De l’argent fictif sur des prix réels. Essayez chaque bouton d’abord.' },
    'first-trade': { name: 'Premier trade avec un stop', line: 'Un stop sur chaque position : d’abord en mode démo, puis avec votre wallet et un dépôt.' },
    plan: { name: 'Un plan', line: 'Décidez avant de cliquer : taille, sorties et alertes.' },
    bots: { name: 'Bots et agents', line: 'L’automatisation dans un budget que vous signez.' },
  },
  minutes: '{n} min',
  device: {
    both: 'Téléphone et ordinateur',
    desktop: 'Sur ordinateur',
    phone: 'Sur téléphone',
  },
  try: {
    title: 'Essayez en mode démo',
    text: 'Argent fictif, prix réels, sans wallet.',
    button: 'Ouvrir le mode démo',
  },
  blog: 'Tous les articles',
  empty: {
    title: 'Les premières leçons arrivent.',
    text: 'Une personne approuve chacune avant sa mise en ligne.',
  },
  all: 'Toutes les leçons',
  next: 'Leçon suivante',
  frame: {
    phone: 'Sur téléphone',
  },
  off: {
    title: 'Pas encore activé',
    text: 'La fonction présentée dans cette leçon n’est pas encore activée sur rxn.gg. Les étapes montrent comment elle fonctionne ; elle apparaîtra dans le terminal dès qu’elle sera activée.',
  },
  meta: {
    title: 'Apprendre RXN | Leçons pas à pas sur de vrais écrans',
    description: 'Les leçons du terminal RXN pour les contrats perpétuels sur Hyperliquid, niveau par niveau : un premier regard, le mode démo, un premier trade avec un stop, un plan, les bots et les agents.',
  },
};

export default learn;
