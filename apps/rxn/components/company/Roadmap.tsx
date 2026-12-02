import type { Locale } from '@/i18n/config';
import { getT } from '@/i18n/server';
import { roadmapMark, roadmapOf, roadmapWhy, ROADMAP_STAGES } from '@/lib/company/roadmap';
import { messagesOf } from '@/i18n/messages';
import { flagsOf } from '@/lib/docs/facts';
import { CompanyFrame } from './Company';
import s from './company.module.css';
import { StageLines } from './StageLines';

/**
 * rxn.gg/roadmap: three columns — live, building, next — a line each, no dates: the order is what each step
 * needs, and a line is a plan, never a promise. Each line's column is read, when the page is built, from the states its
 * features have on this deployment — the same switches the product map at /docs/map reads. A server component: the
 * feature registry `lib/company/roadmap.ts` reads stays on the server; a stage's lines go to the browser as words. On a
 * phone each stage shows its first lines under its heading, the rest one tap away (`StageLines`).
 */
export function Roadmap({ locale }: { locale: Locale }) {
  const t = getT(locale, 'company');
  const roadmap = roadmapOf(flagsOf(process.env));
  const flags = flagsOf(process.env);
  // The registry's word beside a line that already works for some: the same one /docs and /status say. Under
  // a line whose place another switch took, one plain line of why (`roadmapWhy`).
  const states = messagesOf(locale).docs.states;
  return (
    <CompanyFrame locale={locale} page="roadmap" title={t('roadmap.title')} lead={t('roadmap.lead')} wide>
      <div className={s.stages}>
        {/* A stage with no line on this deployment is left out rather than drawn empty. */}
        {ROADMAP_STAGES.filter((stage) => roadmap[stage].length > 0).map((stage) => (
          <section key={stage} className={s.stage} data-stage={stage} aria-labelledby={`${stage}-title`}>
            <h2 className={s.stageHead} id={`${stage}-title`}>
              <span className={s.light} aria-hidden="true" />
              {t(`roadmap.stages.${stage}`)}
            </h2>
            <StageLines id={`${stage}-lines`} lines={roadmap[stage].map((id) => t(`roadmap.items.${id}` as Parameters<typeof t>[0]))} marks={roadmap[stage].map((id) => {
              const mark = roadmapMark(id, flags);
              return mark ? states[mark] : null;
            })} whys={roadmap[stage].map((id) => (roadmapWhy(id, flags) ? t(`roadmap.why.${id}` as Parameters<typeof t>[0]) : null))} all={t('roadmap.all', { n: roadmap[stage].length })} less={t('roadmap.less')} />
          </section>
        ))}
      </div>
      <p className={s.note}>{t('roadmap.note')}</p>
    </CompanyFrame>
  );
}
