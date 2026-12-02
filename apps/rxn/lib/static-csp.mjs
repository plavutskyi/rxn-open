// The pure half of the build's step `scripts/static-csp.mjs`: the hashes of a built page's inline scripts, into the policy of
// that page in the build's routes. See there.
import { createHash } from 'node:crypto';

const SELF = "script-src 'self'";

/** Every script of a page the browser would run as written there: no `src`, and no data block (`application/ld+json`). */
export function inlineScripts(html) {
  const found = [];
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    if (/(?:^|\s)src\s*=/i.test(attrs)) continue;
    const type = attrs.match(/(?:^|\s)type\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase();
    if (type && !['module', 'text/javascript', 'application/javascript'].includes(type)) continue;
    found.push(body);
  }
  return found;
}

/** The hash a policy names a script by: of its text as the browser's parser sees it, where a line ends with `\n` alone. */
export function hashOf(script) {
  return createHash('sha256').update(script.replace(/\r\n?/g, '\n'), 'utf8').digest('base64');
}

/** The routes with the hashes of each page in its policy. `pageHtml` gives a built page's HTML, or null if it was not built. */
export function withHashes(routes, pages, pageHtml) {
  const headers = routes.headers.map((rule) => {
    if (!pages.includes(rule.source)) return rule;
    const html = pageHtml(rule.source);
    if (html === null) throw new Error(`${rule.source} is not a page built once: it would run nothing under its policy`);
    const hashes = [...new Set(inlineScripts(html).map(hashOf))];
    if (hashes.length === 0) throw new Error(`${rule.source}: no inline scripts found in the built page`);
    let written = false;
    const next = rule.headers.map((header) => {
      if (header.key !== 'Content-Security-Policy') return header;
      if (!header.value.includes(`${SELF};`)) throw new Error(`${rule.source}: the policy is not the built page's: ${header.value}`);
      written = true;
      return { ...header, value: header.value.replace(`${SELF};`, `${SELF} ${hashes.map((hash) => `'sha256-${hash}'`).join(' ')};`) };
    });
    if (!written) throw new Error(`${rule.source}: no policy in the build's routes`);
    return { ...rule, headers: next };
  });
  for (const page of pages) if (!routes.headers.some((rule) => rule.source === page)) throw new Error(`${page}: no rule in the build's routes`);
  return { ...routes, headers };
}

/** Why a page would outlive its hashes: built again later (ISR) or built on demand, its inline scripts change and stop running. */
export function rebuiltPages(manifest, pages) {
  const again = pages.filter((page) => manifest.routes[page] && manifest.routes[page].initialRevalidateSeconds !== false);
  return [...again, ...Object.keys(manifest.dynamicRoutes ?? {})];
}

/** A page built as HTML that no policy of its own covers: the middleware would give it a nonce its scripts don't carry. */
export function strayPages(prerendered, pages, hasHtml) {
  return prerendered.filter((route) => route !== '/_not-found' && !pages.includes(route) && hasHtml(route));
}
