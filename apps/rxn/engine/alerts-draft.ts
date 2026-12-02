/**
 * A condition as the person writes it in the alert's form — a kind, a
 * market, a direction and a number in the units they read (dollars, per
 * cent, minutes, funding per the unit they chose) — and back again.
 *
 * Relative imports only: `node --test` imports this module directly.
 */

import { sanitizeCondition, type AlertCondition, type AlertOp, type FundingShown, type OrderEvent, type PriceSource } from "./alerts.ts";

export const DRAFT_KINDS = ["price", "move", "funding", "basis", "fundingDue", "imbalance", "wall", "pnl", "roe", "liqDistance", "ratio", "free", "order"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

export const KIND_GROUPS: ReadonlyArray<Readonly<{ group: "market" | "book" | "account"; kinds: readonly DraftKind[] }>> = [
  { group: "market", kinds: ["price", "move", "funding", "basis", "fundingDue"] },
  { group: "book", kinds: ["imbalance", "wall"] },
  { group: "account", kinds: ["pnl", "roe", "liqDistance", "ratio", "free", "order"] },
];

/** The kinds that read the person's own account. */
export function accountKind(kind: DraftKind): boolean {
  return kind === "pnl" || kind === "roe" || kind === "liqDistance" || kind === "ratio" || kind === "free" || kind === "order";
}

/** Kinds read with no market of their own, and kinds that may read «any market». */
export const NO_MARKET: ReadonlySet<DraftKind> = new Set(["fundingDue", "ratio", "free"]);
export const ANY_MARKET: ReadonlySet<DraftKind> = new Set(["pnl", "roe", "liqDistance", "order"]);

/** What the number is in. */
export function unitOf(kind: DraftKind): "usd" | "percent" | "minutes" | null {
  if (kind === "order") return null;
  if (kind === "fundingDue") return "minutes";
  return kind === "price" || kind === "wall" || kind === "pnl" || kind === "free" ? "usd" : "percent";
}

export type DraftCondition = Readonly<{
  kind: DraftKind;
  /** Null — any market, where the kind allows it. */
  coin: string | null;
  source: PriceSource;
  op: AlertOp;
  side: "bid" | "ask" | "any";
  unit: FundingShown;
  event: OrderEvent;
  /** A move's window, in minutes. */
  minutes: number;
  text: string;
}>;

const HOURS: Readonly<Record<FundingShown, number>> = { hour: 1, "8h": 8, day: 24, year: 8_760 };

export function blankDraft(kind: DraftKind, coin: string | null): DraftCondition {
  return { kind, coin: NO_MARKET.has(kind) ? null : coin, source: "mark", op: kind === "liqDistance" || kind === "free" || kind === "pnl" ? "below" : "above", side: "any", unit: "8h", event: "filled", minutes: 15, text: "" };
}

/** A number as people type it: «80 000», «0,01», «-500», «12%», «$2,000,000» — or null. */
export function readNumber(text: string): number | null {
  let t = text.trim().replace(/[\s  ]/g, "").replace(/[%$]/g, "").replace(/^−/, "-");
  if (!t) return null;
  /* «2,000,000» — commas between groups of three; «0,01» — a decimal comma. */
  if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, "");
  else t = t.replace(",", ".");
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** The condition a draft says, checked as any rule is; null when its number does not read or is out of range. */
export function conditionOf(draft: DraftCondition): AlertCondition | null {
  const n = draft.kind === "order" ? 0 : readNumber(draft.text);
  if (n === null) return null;
  const coin = draft.coin;
  let raw: unknown;
  switch (draft.kind) {
    case "price":
      raw = { kind: "price", coin, source: draft.source, op: draft.op, value: n };
      break;
    case "funding":
      raw = { kind: "funding", coin, op: draft.op, value: n / 100 / HOURS[draft.unit], unit: draft.unit };
      break;
    case "basis":
      raw = { kind: "basis", coin, op: draft.op, value: n / 100 };
      break;
    case "move":
      /* Typed as a size, «2» or «-2»: the direction is the form's «up» or «down». */
      raw = { kind: "move", coin, minutes: draft.minutes, op: draft.op, value: (draft.op === "below" ? -1 : 1) * Math.abs(n / 100) };
      break;
    case "fundingDue":
      raw = { kind: "fundingDue", minutes: n };
      break;
    case "imbalance":
      raw = { kind: "imbalance", coin, op: draft.op, value: n / 100 };
      break;
    case "wall":
      raw = { kind: "wall", coin, side: draft.side, value: n };
      break;
    case "pnl":
      raw = { kind: "position", coin, metric: "pnl", op: draft.op, value: n };
      break;
    case "roe":
      raw = { kind: "position", coin, metric: "roe", op: draft.op, value: n / 100 };
      break;
    case "liqDistance":
      raw = { kind: "position", coin, metric: "liqDistance", op: draft.op, value: n / 100 };
      break;
    case "ratio":
      raw = { kind: "margin", metric: "ratio", op: draft.op, value: n / 100 };
      break;
    case "free":
      raw = { kind: "margin", metric: "free", op: draft.op, value: n };
      break;
    case "order":
      raw = { kind: "order", coin, event: draft.event };
      break;
  }
  return sanitizeCondition(raw);
}

/** A number written back without noise: up to ten significant digits, no grouping. */
function plain(value: number): string {
  return String(Number(value.toPrecision(10)));
}

/** A condition back as the form shows it. */
export function draftOf(condition: AlertCondition): DraftCondition {
  const base = blankDraft("price", null);
  switch (condition.kind) {
    case "price":
      return { ...base, kind: "price", coin: condition.coin, source: condition.source, op: condition.op, text: plain(condition.value) };
    case "funding":
      return { ...base, kind: "funding", coin: condition.coin, op: condition.op, unit: condition.unit, text: plain(condition.value * HOURS[condition.unit] * 100) };
    case "basis":
      return { ...base, kind: "basis", coin: condition.coin, op: condition.op, text: plain(condition.value * 100) };
    case "move":
      return { ...base, kind: "move", coin: condition.coin, op: condition.op, minutes: condition.minutes, text: plain(Math.abs(condition.value) * 100) };
    case "fundingDue":
      return { ...base, kind: "fundingDue", text: plain(condition.minutes) };
    case "imbalance":
      return { ...base, kind: "imbalance", coin: condition.coin, op: condition.op, text: plain(condition.value * 100) };
    case "wall":
      return { ...base, kind: "wall", coin: condition.coin, side: condition.side, text: plain(condition.value) };
    case "position":
      return { ...base, kind: condition.metric, coin: condition.coin, op: condition.op, text: plain(condition.metric === "pnl" ? condition.value : condition.value * 100) };
    case "margin":
      return { ...base, kind: condition.metric, op: condition.op, text: plain(condition.metric === "free" ? condition.value : condition.value * 100) };
    case "order":
      return { ...base, kind: "order", coin: condition.coin, event: condition.event };
  }
}
