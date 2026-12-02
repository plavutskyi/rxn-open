// Written by scripts/locales.mjs from app/docs.md/route.ts: edit that page, then run `node scripts/locales.mjs`.
import { markdownResponse } from '@/lib/docs/markdown';

// rxn.gg/docs.md: the introduction of the docs as Markdown, in this page's language (`lib/docs/markdown.ts`) — for an AI
// agent, a chat, «Copy page». Written once at build from the chapter and the build's switches; a day on the CDN.
export const dynamic = 'force-static';

export function GET() {
  return markdownResponse('ja', 'intro');
}
