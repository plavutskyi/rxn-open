// A language's dictionary against English's, before it is live: `node i18n/check-lang.mjs uk` from apps/rxn (or
// with the path to this file). Prints one line a fault; exits 1 if there is any. A live language is checked by the tests.
import { existsSync } from 'node:fs';
import { faultsOf } from './check.ts';
import { isLocale } from './config.ts';
import en from './messages/en/index.ts';

const locale = process.argv[2];
if (!isLocale(locale) || locale === 'en') throw new Error(`usage: node i18n/check-lang.mjs <uk|es|tr|ru|zh|ko|pt|vi|ja|id|fr>`);
const file = new URL(`./messages/${locale}/index.ts`, import.meta.url);
if (!existsSync(file)) throw new Error(`no dictionary yet: i18n/messages/${locale}/index.ts`);
const own = (await import(file.href)).default;
const faults = faultsOf(locale, own, en);
for (const fault of faults) console.log(`${locale}.${fault}`);
console.log(faults.length ? `${faults.length} faults` : `${locale}: whole`);
process.exitCode = faults.length ? 1 : 0;
