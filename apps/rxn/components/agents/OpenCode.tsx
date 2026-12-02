import { dayOf } from '@/lib/agents/format';
import { commitUrl, openCodeOf, repoUrl, shortCommit, type Version } from '@/lib/agents/source';
import type { Locale } from '@/i18n/config';
import { getFormat, getT } from '@/i18n/server';
import type { CodeWords } from './CodeForm';
import c from './creators.module.css';

/**
 * The open-code mark: where the agent's creator signed its code is — the repository and the commit, both a
 * click away — and what RXN found there, in one word with its day: «Checked {day}» only for a commit that was checked
 * (`matches`), «As of {day}» for every other word. Beside it, always, what cannot be checked: that a run used this code.
 * An agent with no code signed says so. Every word — `i18n/messages/en/creators.ts`.
 */
export function OpenCode({ locale, versions, cannot = true }: { locale: Locale; versions: readonly Version[]; cannot?: boolean }) {
  const t = getT(locale, 'creators');
  const f = getFormat(locale);
  const mark = openCodeOf(versions);
  if (!mark) {
    return (
      <div className={c.code}>
        <span className={`${c.check} ${c.check_none}`}>{t('code.none')}</span>
        <p className={c.codeLine}>{t('code.noneLine')}</p>
      </div>
    );
  }
  const { latest } = mark;
  return (
    <div className={c.code}>
      <div className={c.codeHead}>
        <span className={`${c.check} ${c[`check_${latest.check}`]}`}>
          <svg viewBox="0 0 12 12" aria-hidden="true">
            {latest.check === 'matches' ? <path d="M2.5 6.2l2.3 2.3 4.7-5" fill="none" stroke="currentColor" strokeWidth="1.6" /> : latest.check === 'unread' || latest.check === 'limited' ? <circle cx="6" cy="6" r="3.6" fill="none" stroke="currentColor" strokeWidth="1.4" /> : <path d="M3 3l6 6M9 3l-6 6" fill="none" stroke="currentColor" strokeWidth="1.6" />}
          </svg>
          {t('code.open')} · {t(`checks.${latest.check}`)}
        </span>
        <a className={c.repo} href={repoUrl(latest.repo)} target="_blank" rel="noopener noreferrer nofollow">
          {latest.repo}
          <span aria-hidden="true"> ↗</span>
        </a>
        <a className={c.commit} href={commitUrl(latest.repo, latest.commit)} target="_blank" rel="noopener noreferrer nofollow" title={latest.commit}>
          {t('code.commit', { commit: shortCommit(latest.commit) })}
        </a>
      </div>
      <p className={c.codeLine}>
        {t(`checkLines.${latest.check}`)} <span className={c.when}>{t(mark.matches ? 'code.checkedOn' : 'code.asOf', { day: dayOf(latest.checkedAt, f) })}</span>
      </p>
      {cannot ? <p className={c.codeLine}>{t('code.cannot')}</p> : null}
    </div>
  );
}

/** The words the creator's card says about code, written on the server in the page's language (`CodeForm`). */
export function codeWordsOf(locale: Locale): CodeWords {
  const t = getT(locale, 'creators');
  const a = getT(locale, 'agents');
  return {
    open: t('form.open'),
    title: t('form.title'),
    repo: t('form.repo'),
    commit: t('form.commit'),
    commitHint: t('form.commitHint'),
    file: t('form.file'),
    sign: t('form.sign'),
    badRepo: t('form.badRepo'),
    badCommit: t('form.badCommit'),
    fine: t('form.fine'),
    // Their placeholders stay for the card to fill: the dictionary's raw words, not a formatted line.
    done: t('form.done', { check: '{check}' }),
    page: t('form.page'),
    latest: t('form.latest', { repo: '{repo}', commit: '{commit}', check: '{check}' }),
    checks: { matches: t('checks.matches'), mismatch: t('checks.mismatch'), missing: t('checks.missing'), outside: t('checks.outside'), dropped: t('checks.dropped'), limited: t('checks.limited'), unread: t('checks.unread') },
    versions: t('errors.versions', { n: '{n}' }),
    notYours: t('errors.notYours'),
    busy: a('wallet.busy'),
  };
}
