// The operator takes a card's link off rxn.gg: a link that misuses the page (a picture that is no card, a scam),
// by its id. The record goes at once and the picture with it; the page answers «No card here» within a minute.
//
//   cd apps/rxn && vercel env pull .env.drop --environment=production && node --env-file=.env.drop scripts/share-drop.mjs <id>
//
// Needs the project's KV_REST_API_URL / KV_REST_API_TOKEN and BLOB_READ_WRITE_TOKEN. Prints what it found and did.
import { linkStoreOf } from "../lib/share/links.ts";
import { isId } from "../lib/share/link.ts";

const id = process.argv[2];
if (!isId(id)) {
  console.error("usage: node scripts/share-drop.mjs <id> — the 16 letters after rxn.gg/s/");
  process.exit(2);
}
const store = linkStoreOf({ ...process.env, VERCEL_ENV: process.env.VERCEL_ENV ?? "production" });
if (!store) {
  console.error("no store: set KV_REST_API_URL, KV_REST_API_TOKEN and BLOB_READ_WRITE_TOKEN");
  process.exit(2);
}
const record = await store.get(id);
if (!record) {
  console.log(`${id}: no such link (gone already, or never made)`);
  process.exit(0);
}
await store.drop(id, record.type);
console.log(`${id}: dropped — ${record.facts.coin} ${record.facts.side}, made ${record.day}`);
