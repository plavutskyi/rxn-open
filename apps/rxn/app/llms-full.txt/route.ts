import { docsMarkdown } from '@/lib/docs/markdown';

// rxn.gg/llms-full.txt: every chapter of the docs in English as one Markdown text (`lib/docs/markdown.ts`), beside
// rxn.gg/llms.txt, which lists them. Written once at build from the chapters and the build's switches; a day on the CDN.
export const dynamic = 'force-static';

export function GET() {
  return new Response(docsMarkdown(), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
}
