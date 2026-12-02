import { PUBLIC_API } from '@/lib/network';
import { llmsTxt } from '@/lib/seo/llms';

// rxn.gg/llms.txt (lib/seo/llms.ts): what RXN is and where each thing is, for a language model or an agent.
// Written once at build from the site's own words and the build's switches; a day on the CDN.
export const dynamic = 'force-static';

export function GET() {
  return new Response(llmsTxt({ publicApi: PUBLIC_API }), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600, s-maxage=86400' } });
}
