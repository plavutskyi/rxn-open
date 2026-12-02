'use client';

import { useEffect, useMemo, useState } from 'react';
import { playbookStats, type ProTrade } from '@/engine/journal-pro';
import { DEFAULT_STRATEGIES, strategyJournalStatsOf } from '@/engine/strategies';
import { useHref, useT } from '@/i18n/client';
import { useStrategies } from '@/lib/movers/strategies';
import { DEFAULT_PLAYBOOKS, useJournalExtra } from '@/lib/portfolio/journal-extra';
import { ENTER_TAGS } from '@/lib/portfolio/journal-kept';
import { usdWord } from '@/lib/portfolio/view';
import s from '../account/page.module.css';
import v from './journal-v2.module.css';

const BUILTIN_IDS = new Set(DEFAULT_PLAYBOOKS.map((p) => p.id));
const BUILTIN_STRAT_NAMES = new Set(DEFAULT_STRATEGIES.map((st) => st.name));

type UnifiedSection = 'strategies' | 'playbooks';

/**
 * Unified Strategies & Playbooks workspace:
 * Brings Screener's versioned Strategies (`v1.0 → v1.1`, On-Strategy vs Off-Strategy adherence) and
 * Journal's tag-based Playbooks into one clean segmented workspace instead of two competing stacked grids.
 */
export function JournalPlaybooks({
  trades,
  sample = false,
  onFilterTag,
}: {
  trades: readonly ProTrade[];
  sample?: boolean;
  onFilterTag: (tag: string) => void;
}) {
  const t = useT('traderJournal');
  const tm = useT('movers');
  const href = useHref();
  const playbooks = useJournalExtra((st) => st.playbooks);
  const addPlaybook = useJournalExtra((st) => st.addPlaybook);
  const removePlaybook = useJournalExtra((st) => st.removePlaybook);
  const strategies = useStrategies((st) => st.strategies);
  const tradeTags = useStrategies((st) => st.tradeTags);

  useEffect(() => {
    useStrategies.getState().load();
  }, []);

  const stratSummary = useMemo(
    () => strategyJournalStatsOf(trades, tradeTags, strategies),
    [trades, tradeTags, strategies],
  );
  const hasStrategyActivity = stratSummary.onAll.count + stratSummary.offAll.count > 0 || strategies.some((st) => !st.builtin);

  const [section, setSection] = useState<UnifiedSection>(() => (sample ? 'playbooks' : hasStrategyActivity ? 'strategies' : 'playbooks'));
  const [userPicked, setUserPicked] = useState(false);

  // Respect explicit user choice; otherwise auto-land on the section that actually has data for this view mode.
  useEffect(() => {
    if (userPicked) return;
    setSection(sample ? 'playbooks' : hasStrategyActivity ? 'strategies' : 'playbooks');
  }, [sample, hasStrategyActivity, userPicked]);

  const stratLabel = (name: string, builtin: boolean) =>
    builtin && BUILTIN_STRAT_NAMES.has(name)
      ? tm(`v2.strategy.templates.${name}` as Parameters<typeof tm>[0])
      : name;
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [tag, setTag] = useState<string>('breakout');
  const [rule1, setRule1] = useState('');
  const [rule2, setRule2] = useState('');

  const metrics = useMemo(() => new Map(playbookStats(playbooks, trades).map((m) => [m.id, m] as const)), [playbooks, trades]);

  const titleOf = (pb: (typeof playbooks)[number]) => (BUILTIN_IDS.has(pb.id) ? t(`v2.playbooks.starters.${pb.name}.name` as Parameters<typeof t>[0]) : pb.name);
  const ruleOf = (pb: (typeof playbooks)[number], r: string) => (BUILTIN_IDS.has(pb.id) ? t(`v2.playbooks.starters.${pb.name}.${r}` as Parameters<typeof t>[0]) : r);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    addPlaybook({ id: `pb-${Date.now().toString(36)}`, name: name.trim(), tag, rules: [rule1, rule2].filter((x) => x.trim()) });
    setName('');
    setRule1('');
    setRule2('');
    setAdding(false);
  };

  return (
    <div className={v.edgeLab} data-testid="journal-playbooks">
      {/* Unified Header: clean switcher between Versioned Strategies and Tag Playbooks */}
      <div className={v.panelHead} style={{ marginBottom: 0, flexWrap: 'wrap', gap: 10 }}>
        <div className={v.pillGroup} role="tablist" aria-label={t('v2.playbooks.title')}>
          <button
            type="button"
            role="tab"
            className={v.pillBtn}
            aria-selected={section === 'strategies'}
            onClick={() => (setSection('strategies'), setUserPicked(true))}
            data-testid="playbooks-tab-strategies"
          >
            ⚑ {t('v2.strategies.title')} ({strategies.length})
          </button>
          <button
            type="button"
            role="tab"
            className={v.pillBtn}
            aria-selected={section === 'playbooks'}
            onClick={() => (setSection('playbooks'), setUserPicked(true))}
            data-testid="playbooks-tab-setups"
          >
            {t('v2.playbooks.title')} ({playbooks.length})
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {section === 'strategies' ? (
            <a className={v.leakGhost} href={href('/screener')}>
              {t('v2.strategies.openScreener')} ↗
            </a>
          ) : (
            <button type="button" className={v.btnSample} style={{ height: 34, padding: '0 14px', fontSize: 12.5 }} onClick={() => setAdding((x) => !x)}>
              {adding ? t('v2.playbooks.cancel') : t('v2.playbooks.add')}
            </button>
          )}
        </div>
      </div>

      {section === 'strategies' ? (
        <section className={`${v.glass} ${v.panel}`} data-testid="journal-strategy-scorecard" style={{ gap: 12 }}>
          <div className={v.panelHead} style={{ marginBottom: 0 }}>
            <p className={v.panelTitle}>
              <span>⚑ {t('v2.strategies.title')}</span>
              <span className={v.help} tabIndex={0} aria-label={t('v2.strategies.help')}>
                ?
                <span className={v.helpTip}>{t('v2.strategies.help')}</span>
              </span>
            </p>
          </div>

          <div className={v.pbStats}>
            <div>
              <small>{t('v2.strategies.onStrategy')}</small>
              <b className={stratSummary.onAll.count ? (stratSummary.onAll.net >= 0 ? s.up : s.down) : s.dim} data-pnl={stratSummary.onAll.count ? '' : undefined}>
                {stratSummary.onAll.count
                  ? `${usdWord(stratSummary.onAll.net, { sign: true, compact: true })} · ${stratSummary.onAll.count}`
                  : '—'}
              </b>
            </div>
            <div>
              <small>{t('v2.strategies.offStrategy')}</small>
              <b className={stratSummary.offAll.count ? (stratSummary.offAll.net >= 0 ? s.up : s.down) : s.dim} data-pnl={stratSummary.offAll.count ? '' : undefined}>
                {stratSummary.offAll.count
                  ? `${usdWord(stratSummary.offAll.net, { sign: true, compact: true })} · ${stratSummary.offAll.count}`
                  : '—'}
              </b>
            </div>
            <div>
              <small>{t('v2.strategies.untagged')}</small>
              <b className={s.dim}>{stratSummary.untagged.count}</b>
            </div>
          </div>

          <div className={v.pbGrid}>
            {stratSummary.cards.map((card) => (
              <article key={card.strategyId} className={`${v.glass} ${v.pbCard}`} style={{ background: 'rgba(10, 8, 20, 0.55)' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                    <h4 style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>{stratLabel(card.name, card.builtin)}</h4>
                    <span className={v.classTag}>{card.currentVersion}</span>
                  </div>
                  <div className={v.pbStats}>
                    <div>
                      <small>{t('v2.strategies.onShort')}</small>
                      <b className={card.on.count ? (card.on.net >= 0 ? s.up : s.down) : s.dim} data-pnl={card.on.count ? '' : undefined}>
                        {card.on.count ? `${usdWord(card.on.net, { sign: true, compact: true })} (${card.on.count})` : '—'}
                      </b>
                    </div>
                    <div>
                      <small>{t('v2.strategies.offShort')}</small>
                      <b className={card.off.count ? (card.off.net >= 0 ? s.up : s.down) : s.dim} data-pnl={card.off.count ? '' : undefined}>
                        {card.off.count ? `${usdWord(card.off.net, { sign: true, compact: true })} (${card.off.count})` : '—'}
                      </b>
                    </div>
                    <div>
                      <small>{t('v2.playbooks.winrate')}</small>
                      <b>{card.on.count ? `${Math.round(card.on.winShare * 100)}%` : '—'}</b>
                    </div>
                  </div>
                  {card.versions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {card.versions.map((ver) => (
                        <span key={ver.version} className={v.classTag}>
                          {ver.version}: {ver.on.count ? usdWord(ver.on.net, { sign: true, compact: true }) : '—'} ({ver.on.count})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <a className={v.leakGhost} href={href('/screener')}>
                    {t('v2.strategies.openScreener')} ↗
                  </a>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <>
          {adding && (
            <form className={`${v.glass} ${v.panel}`} onSubmit={submit} style={{ gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.4fr) minmax(0,1fr)', gap: 10 }}>
                <input className={v.searchInput} style={{ width: '100%', height: 38 }} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('v2.playbooks.nameHint')} maxLength={48} required />
                <select className={v.searchInput} style={{ width: '100%', height: 38 }} value={tag} onChange={(e) => setTag(e.target.value)}>
                  {ENTER_TAGS.map((tg) => (
                    <option key={tg} value={tg}>
                      {t(`card.enterTags.${tg}` as Parameters<typeof t>[0])}
                    </option>
                  ))}
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input className={v.searchInput} style={{ width: '100%', height: 36 }} value={rule1} onChange={(e) => setRule1(e.target.value)} placeholder={t('v2.playbooks.ruleHint1')} maxLength={120} />
                <input className={v.searchInput} style={{ width: '100%', height: 36 }} value={rule2} onChange={(e) => setRule2(e.target.value)} placeholder={t('v2.playbooks.ruleHint2')} maxLength={120} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className={v.btnPrimary} style={{ height: 36, padding: '0 16px', fontSize: 13 }}>
                  {t('card.reasons.save')}
                </button>
              </div>
            </form>
          )}

          <div className={v.pbGrid}>
            {playbooks.map((pb) => {
              const m = metrics.get(pb.id);
              const count = m?.count ?? 0;
              const net = m?.net ?? 0;
              const wr = count ? `${Math.round((m?.winShare ?? 0) * 100)}%` : '—';
              const pf = m?.profitFactor !== null && m?.profitFactor !== undefined ? m.profitFactor.toFixed(2) : '—';
              const avgR = m?.avgR !== null && m?.avgR !== undefined ? `${m.avgR > 0 ? '+' : ''}${m.avgR}R` : '—';
              return (
                <article key={pb.id} className={`${v.glass} ${v.pbCard}`}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
                      <h3 style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>{titleOf(pb)}</h3>
                      <span className={v.classTag}>
                        {(ENTER_TAGS as readonly string[]).includes(pb.tag) ? t(`card.enterTags.${pb.tag}` as Parameters<typeof t>[0]) : pb.tag}
                      </span>
                    </div>

                    <div className={v.pbStats}>
                      <div>
                        <small>{t('v2.playbooks.net')}</small>
                        <b className={count ? (net >= 0 ? s.up : s.down) : s.dim} data-pnl={count ? '' : undefined}>
                          {count ? usdWord(net, { sign: true, compact: true }) : '—'}
                        </b>
                      </div>
                      <div>
                        <small>{t('v2.playbooks.winrate')}</small>
                        <b>{wr}</b>
                      </div>
                      <div>
                        <small>PF · R</small>
                        <b>
                          {pf} · {avgR}
                        </b>
                      </div>
                    </div>

                    {pb.rules.length > 0 && (
                      <ul className={v.pbRules} style={{ marginTop: 10 }}>
                        {pb.rules.map((r, i) => (
                          <li key={i}>{ruleOf(pb, r)}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <button type="button" className={v.leakGhost} disabled={!pb.tag || count === 0} onClick={() => pb.tag && onFilterTag(pb.tag)}>
                      {t('v2.playbooks.showTrades', { count })}
                    </button>
                    {!BUILTIN_IDS.has(pb.id) && (
                      <button type="button" className={v.leakGhost} onClick={() => removePlaybook(pb.id)}>
                        ×
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
