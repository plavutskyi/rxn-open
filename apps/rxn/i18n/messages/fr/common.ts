import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: 'Page introuvable | RXN',
    heading: 'Page introuvable',
    line: 'Cette adresse n’existe pas sur rxn.gg. Essayez l’une de celles-ci.',
    terminal: 'Ouvrir le terminal',
    markets: 'Marchés',
    docs: 'Documentation',
    home: 'Accueil',
  },
  wallet: {
    declined: 'Vous avez refusé dans votre wallet.',
    silent: 'Votre wallet n’a pas répondu.',
  },
} satisfies Messages['common'];

export default common;
