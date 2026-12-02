/**
 * What the terminal and RXN Assistant's panel say to each other, over the one
 * `MessageChannel` port the terminal hands the panel. The panel lives in a sandboxed frame of no origin: it holds no key,
 * no cookie, no network — it draws what the terminal sends and sends back what the person pressed. The terminal takes
 * from the port only the messages below, each checked field by field (`fromPanel`), and the panel's words never become
 * the person's words except through the composer the person typed in.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { AiWords } from './words.ts';

/** A ticket card as the panel draws it: every figure already written by the terminal. */
export type CardView = Readonly<{
  id: string;
  title: string;
  side: 'long' | 'short';
  sideWord: string;
  /** The numbers a decision stands on — always in sight. */
  rows: readonly (readonly [string, string])[];
  /** The rest of the engine's numbers, behind «Details»: one tap away, never in the way. */
  more: readonly (readonly [string, string])[];
  venue: string;
  rxnLine: string;
  /** The price moved past the ticket's room: its buttons give way to «Recalculate». */
  stale: string | null;
  /** A line the person must not miss (a limit that fills at once). */
  warn: string | null;
}>;

export type PickView = Readonly<{
  groups: readonly Readonly<{ title: string; rows: readonly (readonly [string, string])[] }>[];
  calendar: readonly string[];
}>;

export type PanelMessage = Readonly<{
  id: string;
  role: 'user' | 'assistant';
  text: string;
  unverified?: readonly string[];
  cards?: readonly CardView[];
  pick?: PickView;
  /** A line in the panel's own voice: a notice, a refusal, an error. */
  note?: string;
  tone?: 'warn' | 'bad' | 'info';
  credits?: string;
}>;

export type JournalRow = Readonly<{ when: string; what: string; model: string; credits: string }>;

export type PanelState = Readonly<{
  messages: readonly PanelMessage[];
  busy: boolean;
  status: string | null;
  /** The pill at the top: «≈ 240 answers left» — or a guest's. */
  balance: string | null;
  balanceTone: 'ok' | 'low' | 'zero';
  signedIn: boolean;
  signing: boolean;
  /** Deep is for a signed-in person's credits; a guest's answers are Quick. */
  deepAllowed: boolean;
  deep: boolean;
  deepCost: string;
  market: string | null;
  /** Words the terminal puts in the composer (a quick button's start); taken only when `draftSeq` changes. */
  draft: string;
  draftSeq: number;
  view: 'chat' | 'journal';
  journal: readonly JournalRow[] | null;
  journalHead: readonly string[];
}>;

export type ToPanel = Readonly<{ type: 'init'; words: AiWords; lang: string }> | Readonly<{ type: 'state'; state: PanelState }>;

export type QuickKind = 'moving' | 'calendar' | 'check' | 'explain' | 'ticket';
export const QUICK_KINDS: readonly QuickKind[] = ['moving', 'calendar', 'check', 'explain', 'ticket'];

export type FromPanel =
  | Readonly<{ type: 'ready' }>
  | Readonly<{ type: 'ask'; text: string }>
  | Readonly<{ type: 'quick'; kind: QuickKind }>
  | Readonly<{ type: 'pick'; kind: 'ticket' | 'check' }>
  | Readonly<{ type: 'deep'; on: boolean }>
  | Readonly<{ type: 'draft'; text: string }>
  | Readonly<{ type: 'open-ticket'; id: string }>
  | Readonly<{ type: 'practice-ticket'; id: string }>
  | Readonly<{ type: 'recalc'; id: string }>
  | Readonly<{ type: 'sign-in' }>
  | Readonly<{ type: 'sign-out' }>
  | Readonly<{ type: 'view'; view: 'chat' | 'journal' }>
  | Readonly<{ type: 'new-chat' }>
  | Readonly<{ type: 'stop' }>
  | Readonly<{ type: 'close' }>;

const ID = /^t_[0-9a-f]{12}$/;

/** A message from the panel's port, or null — anything else is dropped unread. */
export function fromPanel(data: unknown): FromPanel | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
  const d = data as Record<string, unknown>;
  switch (d.type) {
    case 'ready':
    case 'sign-in':
    case 'sign-out':
    case 'new-chat':
    case 'stop':
    case 'close':
      return { type: d.type };
    case 'ask':
      return typeof d.text === 'string' && d.text.trim().length > 0 && d.text.length <= 2_000 ? { type: 'ask', text: d.text } : null;
    case 'draft':
      return typeof d.text === 'string' && d.text.length <= 2_000 ? { type: 'draft', text: d.text } : null;
    case 'quick':
      return (QUICK_KINDS as readonly unknown[]).includes(d.kind) ? { type: 'quick', kind: d.kind as QuickKind } : null;
    case 'pick':
      return d.kind === 'ticket' || d.kind === 'check' ? { type: 'pick', kind: d.kind } : null;
    case 'deep':
      return typeof d.on === 'boolean' ? { type: 'deep', on: d.on } : null;
    case 'view':
      return d.view === 'chat' || d.view === 'journal' ? { type: 'view', view: d.view } : null;
    case 'open-ticket':
    case 'practice-ticket':
    case 'recalc':
      return typeof d.id === 'string' && ID.test(d.id) ? { type: d.type, id: d.id } : null;
    default:
      return null;
  }
}

/** The panel's address: a document of its own, with its own policy (`panel.ts`). */
export const PANEL_PATH = '/ai/panel';
/** The first message on the window, carrying the port: the only one the panel takes from outside the port. */
export const HELLO = 'rxn-ai-port';
