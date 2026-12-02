import type { Messages } from '../index.ts';

/** Слова, спільні для всіх сторінок. */
const common = {
  notFound: {
    title: 'Сторінку не знайдено | RXN',
    heading: 'Сторінку не знайдено',
    line: 'Такої адреси на rxn.gg немає. Спробуйте одну з цих сторінок:',
    terminal: 'Відкрити термінал',
    markets: 'Ринки',
    docs: 'Документація',
    home: 'Головна',
  },
  wallet: {
    declined: 'Ви відхилили запит у гаманці.',
    silent: 'Гаманець не відповів.',
  },
} satisfies Messages['common'];

export default common;
