import { Fragment, type ReactNode } from 'react';

/**
 * A sentence of the dictionary with a part in a tag — `Published · <link>rxn.gg/agents/{id}</link>` — drawn with that part
 * as the page wants it (a link), so a language can put the link wherever its sentence needs it. Words outside a
 * known tag stay words; an unknown tag is dropped, its text kept.
 */
export function rich(text: string, tags: Readonly<Record<string, (chunk: string) => ReactNode>>): ReactNode {
  const out: ReactNode[] = [];
  const re = /<(\w+)>(.*?)<\/\1>/g;
  let at = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const draw = tags[m[1]];
    out.push(draw ? <Fragment key={m.index}>{draw(m[2])}</Fragment> : m[2]);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out;
}
