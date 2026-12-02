/**
 * How figures read on this page: the gear's number format and «Compact numbers», kept here for the formatters
 * that write RXN's figures (`../market/hyperliquid.ts`, the account's dollars). The settings in the page set it
 * (`./use-settings.ts`); on the server, and before the browser reads its settings, it is RXN's own: `1,234.56`, compact.
 * Pure.
 */

import { DEFAULTS, inFormat, type NumberFormat } from './settings.ts';

type Display = Readonly<{ numbers: NumberFormat; compact: boolean }>;

let current: Display = { numbers: DEFAULTS.numbers, compact: DEFAULTS.compact };

export const displayNow = (): Display => current;

export function setDisplay(next: Display): void {
  current = next;
}

/** A figure written as RXN writes it (`1,234.56`), in the page's number format. */
export const figure = (text: string): string => inFormat(text, current.numbers);
