/**
 * For tests of what a draft does (the operator's Publish and Unpublish, the offers in the chat): the repository's articles
 * copied into a folder of their own as drafts — the way each stood before the operator's «yes» — and `RXN_NEWS_DIR` set to
 * it, so `REPO_DIR` (`store.ts`) reads them. Imported first by the test file, before anything reads the store; gone
 * when the process ends.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REAL = fileURLToPath(new URL('../../content/news', import.meta.url));

export function draftCopies() {
  const dir = mkdtempSync(join(tmpdir(), 'rxn-news-drafts-'));
  for (const name of readdirSync(REAL).filter((n) => n.endsWith('.md') && n !== 'README.md')) {
    const [, head, body] = readFileSync(join(REAL, name), 'utf8').split('---\n');
    /* As `redis-store.ts` makes a draft: no publication, so no update or correction after one either. */
    const meta = { ...JSON.parse(head), status: 'draft', published: null, approved: null, updated: null, corrections: [] };
    writeFileSync(join(dir, name), `---\n${JSON.stringify(meta, null, 2)}\n---\n${body}`);
  }
  return dir;
}

const dir = draftCopies();
process.env.RXN_NEWS_DIR = dir;
process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
