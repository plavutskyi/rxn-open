/**
 * The lessons' questions: three a lesson of rxn.gg/learn, each with three answers, and which is
 * right. The words are in every language (`i18n/messages/*\/missions.ts`, `lessons`); what is right is here only, on the
 * server: the page sends the three picks, and `/api/missions` checks them (`engine/missions.ts` `lessonPasses`). The
 * browser never receives the right answers.
 *
 * Each question is held to its lesson's own words (a test reads the article): the answer is in the lesson.
 *
 * Server only. Relative imports only: `node --test` imports this module directly.
 */

export type LessonQuiz = Readonly<{
  /** The mission's id (`engine/missions.ts`). */
  mission: string;
  /** The lesson on rxn.gg/news. */
  slug: string;
  /** The right answer of each question, by its place among the three. */
  right: readonly [number, number, number];
  /** Words of the lesson each right answer stands on — a test finds each in the English article. */
  source: readonly [string, string, string];
}>;

export const LESSON_QUIZZES: readonly LessonQuiz[] = [
  {
    mission: 'lesson-first-trade',
    slug: 'how-to-open-your-first-perp-trade',
    right: [0, 1, 1],
    source: ['$100 of margin at a leverage of 5 holds a $500 position', 'the price where losses have eaten your margin down to a small reserve', 'Stay on Isolated, the default, so the position risks only its own margin'],
  },
  {
    mission: 'lesson-stop',
    slug: 'how-to-set-a-take-profit-and-a-stop-loss-on-rxn',
    right: [2, 1, 1],
    source: ['the ticket works out the size from your stop loss', 'A stop fills at the next price there is', 'up to 5 take-profits or stops on one position, their shares adding up to 100%'],
  },
  {
    mission: 'lesson-costs',
    slug: 'what-a-trade-costs-on-rxn',
    right: [0, 1, 2],
    source: ['2 bps (0.02%) on crypto and standard markets', 'Together, $6.50 before slippage', 'A post-only limit order you place pays no RXN fee'],
  },
];

export const quizOf = (mission: string): LessonQuiz | null => LESSON_QUIZZES.find((q) => q.mission === mission) ?? null;
