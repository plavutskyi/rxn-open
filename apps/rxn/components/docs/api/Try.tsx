'use client';

import { createContext, useContext, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { useLocale } from '@/i18n/client';
import { LOCALE_INFO } from '@/i18n/config';
import type { RefParam } from '@/lib/docs/api/catalog';
import { prettyJson, tokensOf, type CodeLang } from '@/lib/docs/api/highlight';
import { callOf, SAMPLE_LANGS, SAMPLE_NAMES, sampleOf, urlOf, type SampleLang } from '@/lib/docs/api/samples';
import s from './api.module.css';

/**
 * A route of rxn.gg/docs/api to try: the call's address with «Run» beside it, its parameters as a form, the
 * live answer, and the call as curl, TypeScript and Python — the address and the code always the call the form makes. «Run» asks this site's own /v1 from the
 * visitor's browser, as their own code would: it counts against their address's limit like any call, nothing is asked
 * through a side door. The answer says its status, how long it took, when it came and what is left of the limit; past
 * the limit the button waits as long as the API says. A route the site does not serve yet («soon») has no «Run».
 */

/** The words the server hands down (`ApiDocs.tsx`), in the page's language; `{name}` — a value put in here. */
export type Words = Readonly<Record<'parameters' | 'noParameters' | 'required' | 'run' | 'running' | 'wait' | 'fill' | 'request' | 'response' | 'responseEmpty' | 'soonLine' | 'left' | 'failed' | 'showAll' | 'copy' | 'copied' | 'copyCode' | 'copyResponse', string>>;
/** A parameter's line and the facts under it (its type, range and default), by its name. */
export type ParamWords = Readonly<Record<string, Readonly<{ line: string; facts: string }>>>;

const WordsContext = createContext<Words | null>(null);

/** The words every route of the page says, handed to the browser once. */
export function TryWords({ words, children }: { words: Words; children: ReactNode }) {
  return <WordsContext.Provider value={words}>{children}</WordsContext.Provider>;
}

const put = (template: string, values: Readonly<Record<string, string | number>>): string => template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));

/** One small store a value: what every route of the page shares — the samples' language, and the limit's wait. */
function shared<T>(first: T) {
  let value = first;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** The language of the samples: picked once, shown on every route. */
const sampleLang = shared<SampleLang>('curl');
/** Until when the API asked this address to wait (`Retry-After`), in the clock's milliseconds: every «Run» waits. */
const waitUntil = shared(0);

/** An answer runs to thousands of lines (the document itself): this many show until asked for all. */
const FOLD_LINES = 60;
/** Past this an answer is drawn as plain text: colouring it would hold the page. */
const COLOUR_CHARS = 120_000;

function Code({ code, lang }: { code: string; lang: CodeLang }) {
  const tokens = useMemo(() => (code.length > COLOUR_CHARS ? [{ kind: 'text' as const, text: code }] : tokensOf(code, lang)), [code, lang]);
  return (
    <pre className={s.pre} tabIndex={0}>
      <code>
        {tokens.map((token, i) =>
          token.kind === 'text' ? (
            token.text
          ) : (
            <span key={i} className={s[`tok_${token.kind}`]}>
              {token.text}
            </span>
          ),
        )}
      </code>
    </pre>
  );
}

/** One tap, the whole text; the button says so for a moment. */
function Copy({ text, label, words }: { text: string; label: string; words: Words }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = setTimeout(() => setDone(false), 1_600);
    return () => clearTimeout(timer);
  }, [done]);
  return (
    <button
      type="button"
      className={s.copy}
      aria-label={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text).then(
          () => setDone(true),
          () => undefined,
        );
      }}
    >
      <span aria-live="polite">{done ? words.copied : words.copy}</span>
    </button>
  );
}

type Answer = Readonly<{ status: number; ms: number; at: number; left: string | null; text: string }>;
type Run = Readonly<{ kind: 'idle' } | { kind: 'busy' } | { kind: 'failed' } | { kind: 'done'; answer: Answer }>;

export function Try({ id, path, base, params, soon, perMinute, paramWords, more, children }: { id: string; path: string; base: string; params: readonly RefParam[]; soon: boolean; perMinute: number; paramWords: ParamWords; more: string; children?: ReactNode }) {
  const words = useContext(WordsContext);
  if (!words) throw new Error('Try stands inside TryWords');
  const locale = useLocale();
  const own = useId();
  const [values, setValues] = useState<Readonly<Record<string, string>>>(() => Object.fromEntries(params.flatMap((p) => (p.example !== undefined ? [[p.name, p.example]] : []))));
  const [run, setRun] = useState<Run>({ kind: 'idle' });
  const [missing, setMissing] = useState<string | null>(null);
  const [whole, setWhole] = useState(false);
  const request = useRef<AbortController | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const shown = useRef<HTMLElement>(null);
  const lang = useSyncExternalStore(sampleLang.subscribe, sampleLang.get, () => 'curl' as SampleLang);
  const until = useSyncExternalStore(waitUntil.subscribe, waitUntil.get, () => 0);
  const [clock, setClock] = useState(0);

  // While the API asks to wait, the button counts the seconds down.
  useEffect(() => {
    if (until <= Date.now()) return;
    setClock(Date.now());
    const timer = setInterval(() => setClock(Date.now()), 250);
    return () => clearInterval(timer);
  }, [until]);
  useEffect(() => () => request.current?.abort(), []);
  // An answer that came in below the screen's edge (a phone, a long form) is brought into sight; one in sight stays put.
  const answered = run.kind === 'done' ? run.answer.at : 0;
  useEffect(() => {
    if (answered) shown.current?.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }, [answered]);
  const waitS = until > clock && clock > 0 ? Math.ceil((until - clock) / 1000) : 0;

  const code = sampleOf(lang, base, path, params, values);
  const address = urlOf('/v1', path, params, values);
  const set = (name: string, value: string) => {
    setValues((now) => ({ ...now, [name]: value }));
    if (missing === name) setMissing(null);
  };

  async function send() {
    const call = callOf(path, params, values);
    if (call.missing.length > 0) {
      setMissing(call.missing[0]!);
      form.current?.querySelector<HTMLElement>(`[name="${call.missing[0]}"]`)?.focus();
      return;
    }
    setMissing(null);
    request.current?.abort();
    const control = new AbortController();
    request.current = control;
    setRun({ kind: 'busy' });
    setWhole(false);
    const started = performance.now();
    try {
      // The visitor's own call to this site's API — never kept by the browser, so each press is a real request.
      const response = await fetch(urlOf('/v1', path, params, values), { headers: { Accept: 'application/json' }, cache: 'no-store', signal: control.signal });
      const text = await response.text();
      const ms = Math.max(1, Math.round(performance.now() - started));
      const retry = Number(response.headers.get('Retry-After'));
      if ((response.status === 429 || response.status === 503) && Number.isFinite(retry) && retry > 0) waitUntil.set(Date.now() + retry * 1000);
      setRun({ kind: 'done', answer: { status: response.status, ms, at: Date.now(), left: response.headers.get('RateLimit-Remaining'), text: prettyJson(text) } });
    } catch {
      if (!control.signal.aborted) setRun({ kind: 'failed' });
    }
  }

  const field = (p: RefParam) => {
    const input = `${own}-${p.name}`;
    const said = paramWords[p.name];
    const common = { id: input, name: p.name, value: values[p.name] ?? '', 'aria-describedby': `${input}-line`, 'aria-required': p.required, 'aria-invalid': missing === p.name ? true : undefined };
    return (
      <div key={p.name} className={s.param}>
        <label htmlFor={input}>
          <code>{p.name}</code>
          {p.required && <span className={s.required}>{words.required}</span>}
        </label>
        {p.values ? (
          <select {...common} onChange={(event) => set(p.name, event.target.value)}>
            {!p.required && <option value="">—</option>}
            {p.values.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        ) : (
          <input {...common} type="text" inputMode={p.type === 'integer' ? 'numeric' : p.type === 'number' ? 'decimal' : 'text'} placeholder={p.fallback ?? ''} autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(event) => set(p.name, event.target.value)} />
        )}
        <p id={`${input}-line`} className={s.paramLine}>
          {said?.line}
          {said?.facts && <span className={s.paramFacts}>{said.facts}</span>}
        </p>
      </div>
    );
  };

  // What a call needs and what the form opens with stand in sight; the parameters a call rarely needs wait behind one line.
  const first = params.filter((p) => p.required || p.example !== undefined);
  const rest = params.filter((p) => !p.required && p.example === undefined);

  const tabs = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = SAMPLE_LANGS[(SAMPLE_LANGS.indexOf(lang) + step + SAMPLE_LANGS.length) % SAMPLE_LANGS.length]!;
    sampleLang.set(next);
    event.currentTarget.querySelector<HTMLElement>(`[data-lang="${next}"]`)?.focus();
  };

  const answer = run.kind === 'done' ? run.answer : null;
  const lines = answer ? answer.text.split('\n') : [];
  const folded = answer !== null && !whole && lines.length > FOLD_LINES;
  const tone = answer === null ? '' : answer.status < 300 ? s.status_ok : answer.status < 500 ? s.status_warn : s.status_bad;
  const time = (at: number) => new Intl.DateTimeFormat(LOCALE_INFO[locale].intl, { timeStyle: 'medium' }).format(at);
  const number = (n: number) => new Intl.NumberFormat(LOCALE_INFO[locale].intl).format(n);
  // «275 ms», «275 мс», «275毫秒»: the unit as the page's language writes it.
  const took = (ms: number) => new Intl.NumberFormat(LOCALE_INFO[locale].intl, { style: 'unit', unit: 'millisecond', unitDisplay: 'short' }).format(ms);

  return (
    <div className={s.try}>
      {/* The call as it stands — the address the form makes — and the page's one main action beside it. */}
      <div className={s.call}>
        <p className={s.address}>
          <span className={s.method}>GET</span>
          <code>{address.split(/(\{[^}]+\})/).map((part, i) => (part.startsWith('{') ? <i key={i}>{part}</i> : part))}</code>
        </p>
        {soon ? (
          <p className={s.soonLine}>{words.soonLine}</p>
        ) : (
          <button type="submit" form={`${own}-form`} className={s.run} disabled={run.kind === 'busy' || waitS > 0} aria-busy={run.kind === 'busy'}>
            {run.kind === 'busy' ? words.running : waitS > 0 ? put(words.wait, { s: waitS }) : words.run}
          </button>
        )}
        {missing && (
          <p className={s.problem} role="alert">
            {put(words.fill, { name: missing })}
          </p>
        )}
      </div>

      {/* What goes in, and — behind its disclosure, from the server — what comes back. */}
      <div className={s.asked}>
      <form
        ref={form}
        id={`${own}-form`}
        className={s.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!soon) void send();
        }}
      >
        <h3 className={s.label}>{words.parameters}</h3>
        {params.length === 0 ? (
          <p className={s.none}>{words.noParameters}</p>
        ) : (
          <>
            {first.map(field)}
            {rest.length > 0 && (
              <details className={s.more}>
                <summary>
                  {more}
                  <svg viewBox="0 0 16 16" aria-hidden="true">
                    <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
                  </svg>
                </summary>
                <div className={s.moreIn}>{rest.map(field)}</div>
              </details>
            )}
          </>
        )}
      </form>
      {children && <div className={s.schema}>{children}</div>}
      </div>

      {/* The call as code, and its live answer. */}
      <div className={s.got}>
      {!soon && (
        <section ref={shown} className={s.answer} aria-labelledby={`${own}-answer`}>
          <div className={s.bar}>
            <h3 id={`${own}-answer`} className={s.label}>
              {words.response}
            </h3>
            <p className={s.said} aria-live="polite">
              {answer && (
                <>
                  <b className={`${s.status} ${tone}`}>{answer.status}</b>
                  <span>{took(answer.ms)}</span>
                  <span>{time(answer.at)}</span>
                  {answer.left !== null && <span>{put(words.left, { left: answer.left, limit: perMinute })}</span>}
                </>
              )}
            </p>
            {answer && <Copy text={answer.text} label={words.copyResponse} words={words} />}
          </div>
          {answer ? (
            <>
              <Code code={folded ? lines.slice(0, FOLD_LINES).join('\n') : answer.text} lang="json" />
              {folded && (
                <button type="button" className={s.all} onClick={() => setWhole(true)}>
                  {put(words.showAll, { n: number(lines.length) })}
                </button>
              )}
            </>
          ) : (
            <p className={s.empty}>{run.kind === 'failed' ? words.failed : words.responseEmpty}</p>
          )}
        </section>
      )}

      <section className={s.code} aria-labelledby={`${own}-request`}>
        <div className={s.bar}>
          <h3 id={`${own}-request`} className={s.visuallyHidden}>
            {words.request}
          </h3>
          <div className={s.tabs} role="tablist" aria-labelledby={`${own}-request`} onKeyDown={tabs}>
            {SAMPLE_LANGS.map((one) => (
              <button key={one} type="button" role="tab" id={`${own}-tab-${one}`} data-lang={one} aria-selected={one === lang} aria-controls={`${own}-sample`} tabIndex={one === lang ? 0 : -1} onClick={() => sampleLang.set(one)}>
                {SAMPLE_NAMES[one]}
              </button>
            ))}
          </div>
          <Copy text={code} label={words.copyCode} words={words} />
        </div>
        <div role="tabpanel" id={`${own}-sample`} aria-labelledby={`${own}-tab-${lang}`} data-route={id}>
          <Code code={code} lang={lang} />
        </div>
      </section>
      </div>
    </div>
  );
}
