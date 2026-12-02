'use client';

import { useState } from 'react';
import s from './ai-connect-hub.module.css';

export type AiHubWords = Readonly<{
  title: string;
  sub: string;
  copy: string;
  copied: string;
  promptLabel: string;
  promptHint: string;
  mcpLabel: string;
  mcpHint: string;
  mcpConfig: string;
  apiLabel: string;
  apiHint: string;
  apiDocs: string;
  devDocs: string;
}>;

type Props = Readonly<{
  words: AiHubWords;
  sentence: string;
  mcpUrl: string;
  apiUrl: string;
  docsApiHref: string;
  docsDevHref: string;
  showApi: boolean;
  skipPrompt?: boolean;
  /** Closed under its title and one line: the agents page keeps the developers' part one tap away. */
  folded?: boolean;
}>;

function CopyBtn({ text, copy, copied, label }: { text: string; copy: string; copied: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={done ? `${s.copyBtn} ${s.copyDone}` : s.copyBtn}
      aria-label={label ? `${copy}: ${label}` : copy}
      onClick={() => {
        void navigator.clipboard
          ?.writeText(text)
          .then(() => {
            setDone(true);
            setTimeout(() => setDone(false), 1_600);
          })
          .catch(() => {});
      }}
    >
      {done ? copied : copy}
    </button>
  );
}

/**
 * One's own AI connected to RXN, for developers (rxn.gg/agents): the one-line setup for an AI chat, the hosted MCP
 * endpoint with its JSON config, and the public REST API — each with Copy. A title and one line over three
 * steps, nothing more; on the agents' first tab it stays closed under them (`folded`), so a trader's first screen reads
 * in plain words.
 */
export function AiConnectHub({ words: w, sentence, mcpUrl, apiUrl, docsApiHref, docsDevHref, showApi, skipPrompt = false, folded = false }: Props) {
  const mcpJson = JSON.stringify({ mcpServers: { rxn: { url: mcpUrl } } }, null, 2);
  const head = (
    <>
      <h2 id="ai-connect-hub-title" className={s.title}>
        {w.title}
      </h2>
      <p className={s.sub}>{w.sub}</p>
    </>
  );
  const rows = (
      <div className={s.rows}>
        {skipPrompt ? null : (
          <div className={s.row}>
            <div className={s.rowHead}>
              <span className={s.step}>1</span>
              <div>
                <h3 className={s.rowTitle}>{w.promptLabel}</h3>
                <p className={s.rowHint}>{w.promptHint}</p>
              </div>
            </div>
            <div className={s.cmdBox}>
              <code className={s.cmd}>{sentence}</code>
              <CopyBtn text={sentence} copy={w.copy} copied={w.copied} label={w.promptLabel} />
            </div>
          </div>
        )}

        <div className={s.row}>
          <div className={s.rowHead}>
            <span className={s.step}>{skipPrompt ? '1' : '2'}</span>
            <div>
              <h3 className={s.rowTitle}>{w.mcpLabel}</h3>
              <p className={s.rowHint}>{w.mcpHint}</p>
            </div>
          </div>
          <div className={s.cmdBox}>
            <code className={s.cmd}>{mcpUrl}</code>
            <CopyBtn text={mcpUrl} copy={w.copy} copied={w.copied} label={w.mcpLabel} />
          </div>
          <details className={s.cfg}>
            <summary>{w.mcpConfig}</summary>
            <div className={s.cfgBody}>
              <pre className={s.pre}>{mcpJson}</pre>
              <CopyBtn text={mcpJson} copy={w.copy} copied={w.copied} label={w.mcpConfig} />
            </div>
          </details>
        </div>

        {showApi ? (
          <div className={s.row}>
            <div className={s.rowHead}>
              <span className={s.step}>{skipPrompt ? '2' : '3'}</span>
              <div>
                <h3 className={s.rowTitle}>{w.apiLabel}</h3>
                <p className={s.rowHint}>{w.apiHint}</p>
              </div>
            </div>
            <div className={s.cmdBox}>
              <code className={s.cmd}>{apiUrl}</code>
              <CopyBtn text={apiUrl} copy={w.copy} copied={w.copied} label={w.apiLabel} />
            </div>
            <div className={s.links}>
              <a className={s.docLink} href={docsApiHref}>
                {w.apiDocs} →
              </a>
              <a className={s.docLink} href={docsDevHref}>
                {w.devDocs} →
              </a>
            </div>
          </div>
        ) : null}
      </div>
  );
  if (folded) {
    return (
      <details className={`${s.hub} ${s.folded}`} data-testid="ai-connect-hub">
        <summary className={s.top}>{head}</summary>
        {rows}
      </details>
    );
  }
  return (
    <section className={s.hub} aria-labelledby="ai-connect-hub-title" data-testid="ai-connect-hub">
      <div className={s.top}>{head}</div>
      {rows}
    </section>
  );
}
