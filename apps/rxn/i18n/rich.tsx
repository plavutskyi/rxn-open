import { Fragment, type ReactNode } from 'react';

/**
 * A sentence whose parts are a link, a figure or bold words, kept whole for the translator: the dictionary marks
 * the parts with tags, the page says what each is. Never a sentence cut into pieces, whose order another language can't
 * change. Tags do not nest. Server and browser alike.
 *
 *   rich(t('fees.line', { fee: '0.025%' }), { docs: (words) => <a href={href('/docs')}>{words}</a> })
 *   // «Every fee is in the <docs>docs</docs>.» → Every fee is in the <a>docs</a>.
 */
export function rich(text: string, parts: Readonly<Record<string, (words: string) => ReactNode>>): ReactNode {
  const out: ReactNode[] = [];
  const tag = /<([a-zA-Z][\w-]*)>([\s\S]*?)<\/\1>/g;
  let at = 0;
  for (let m = tag.exec(text); m; m = tag.exec(text)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    const part = parts[m[1]];
    out.push(<Fragment key={out.length}>{part ? part(m[2]) : m[2]}</Fragment>);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out.length === 1 && typeof out[0] === 'string' ? out[0] : <>{out}</>;
}
