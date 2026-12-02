import type { RyntraChartProps } from '@ryntra/core/chart';
import type { PaperExecutor } from '@ryntra/core/chart/replay';

/**
 * The practice contract (`ryntra.chart/2.5`, in 2.6) as RXN reads it — every type taken from the core's own: the paper executor of
 * `@ryntra/core/chart/replay` and the chart's `practice` prop. Types only.
 */

export type PaperRules = ConstructorParameters<typeof PaperExecutor>[0]['rules'];
export type PaperState = ReturnType<PaperExecutor['state']>;
export type PaperTick = Parameters<PaperExecutor['feed']>[0];
export type PaperTrade = PaperState['trades'][number];
export type PaperAccount = PaperState['account'];
export type PaperAnswer = ReturnType<PaperExecutor['take']>;
export type PaperRefusal = Extract<PaperAnswer, { ok: false }>['reason'];
export type PaperTradeCause = PaperTrade['cause'];
export type ChartPracticeOptions = NonNullable<RyntraChartProps['practice']>;
export type ChartPaperExecutor = ChartPracticeOptions['executor'];
export type PracticeGoLive = Parameters<NonNullable<ChartPracticeOptions['onGoLive']>>[0];
