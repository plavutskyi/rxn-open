'use client';

import { useState } from 'react';
import { signAndSend, type Say } from '@/lib/agents/client';
import { commitOf, repoKey, repoOf, shortCommit, SOURCE, type SourceCheck, type Version } from '@/lib/agents/source';
import type { Connected } from './Wallet';
import s from './agents.module.css';
import c from './creators.module.css';

/**
 * The words the creator's card says about code: the server writes them from `i18n/messages/<lang>/creators.ts`
 * and hands them over, so the creators' dictionary never rides in a page's payload (`i18n/messages/index.ts`).
 */
export type CodeWords = Readonly<{
  open: string;
  title: string;
  repo: string;
  commit: string;
  commitHint: string;
  file: string;
  sign: string;
  badRepo: string;
  badCommit: string;
  fine: string;
  /** «Signed: {check}.» */
  done: string;
  page: string;
  /** «Latest: {repo} at {commit} · {check}» */
  latest: string;
  checks: Readonly<Record<SourceCheck, string>>;
  /** The creators' own refusals: too many versions, with `{n}`; and a wallet that did not publish the agent signing its code. */
  versions: string;
  notYours: string;
  busy: string;
}>;

/** The latest version of an agent's code in one line, for the creator's own card. */
export function latestLine(versions: readonly Version[], words: CodeWords): string | null {
  const v = versions[versions.length - 1];
  return v ? words.latest.replace('{repo}', v.repo).replace('{commit}', shortCommit(v.commit)).replace('{check}', words.checks[v.check]) : null;
}

/**
 * Sign where an agent's code is: a public GitHub repository and a commit. The page shows the file the commit must hold —
 * this agent's id and this wallet — checks the two fields as the server will, and has the wallet sign the server's words.
 * RXN's server then reads that one file once; the answer is the versions with what it found.
 */
export function CodeForm({ agent, connected, words, say, onDone }: { agent: string; connected: Connected; words: CodeWords; say: Say; onDone: (versions: readonly Version[]) => void }) {
  const [repo, setRepo] = useState('');
  const [commit, setCommit] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // What RXN found, in words, and whether it was found to match: «Not found» is said plainly, never as a success.
  const [done, setDone] = useState<Readonly<{ words: string; matches: boolean }> | null>(null);
  const manifest = JSON.stringify({ agent, creator: connected.address.toLowerCase() }, null, 2);

  const send = async () => {
    const r = repoOf(repo);
    const h = commitOf(commit);
    if (!r) return setError(words.badRepo);
    if (!h) return setError(words.badCommit);
    setBusy(true);
    setError(null);
    setDone(null);
    const refusal: Say['refusal'] = (code, values) => (code === 'versions' ? words.versions.replace('{n}', String(values?.n ?? SOURCE.maxVersions)) : code === 'notYours' ? words.notYours : say.refusal(code, values));
    const sent = await signAndSend(connected.wallet.provider, { kind: 'code', agent, repo: repoKey(r), commit: h }, connected.address, { ...say, refusal });
    setBusy(false);
    const versions = sent.ok && Array.isArray(sent.value.versions) ? (sent.value.versions as readonly Version[]) : null;
    if (!sent.ok) return setError(sent.error);
    if (!versions) return setError(say.noAnswer);
    const last = versions.find((v) => v.repo === repoKey(r) && v.commit === h);
    setDone(last ? { words: words.done.replace('{check}', words.checks[last.check]), matches: last.check === 'matches' } : null);
    onDone(versions);
  };

  return (
    <form
      className={`${s.form} ${c.codeForm}`}
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <p className={c.codeLine}>{words.title}</p>
      <label>
        {words.repo}
        <input value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="github.com/you/your-agent" spellCheck={false} autoCapitalize="off" autoComplete="off" inputMode="url" required />
      </label>
      <label>
        {words.commit}
        <input value={commit} onChange={(e) => setCommit(e.target.value)} placeholder={words.commitHint} spellCheck={false} autoCapitalize="off" autoComplete="off" maxLength={64} required />
      </label>
      <p className={c.codeLine}>{words.file}</p>
      <pre className={c.manifest}>{manifest}</pre>
      <button type="submit" className={s.go} disabled={busy}>
        {busy ? words.busy : words.sign}
      </button>
      {done ? <p className={done.matches ? s.ok : s.error}>{done.words}</p> : null}
      {error ? <p className={s.error}>{error}</p> : null}
      <p className={s.fine}>{words.fine}</p>
    </form>
  );
}
