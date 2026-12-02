import { AGENTS } from '@/lib/docs';
import { flagsOf } from '@/lib/docs/facts';
import { agentsMd } from '@/lib/seo/agents-md';

// rxn.gg/agents.md (lib/seo/agents-md.ts): how an AI agent connects to RXN, read whole from one pasted sentence.
// Written once at build from the code's own figures and this deployment's switches, as the docs are; a day on the CDN.
export const dynamic = 'force-static';

export function GET() {
  return new Response(agentsMd({ flags: flagsOf(process.env), packageName: AGENTS.package }), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' },
  });
}
