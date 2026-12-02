// Prints the docs of one language as Markdown, the way a production build reads them:
// node lib/docs/dump.mjs <locale> — with the deployment's switches in the environment.
import { chapterOf } from './content/index.ts';
import { featureAt, featuresIn, stateOf } from './features.ts';
import { docFacts } from './facts.ts';
import { DOC_SECTIONS, docPath } from './sections.ts';
import { fill, standing } from './text.ts';

const locale = process.argv[2] ?? 'en';
const { values, flags } = docFacts(locale);
const say = (t) => fill(t, values);
const out = [];
const block = (b, depth = 0) => {
  if ('h2' in b) { const f = featureAt(current, b.id); out.push(`\n## ${say(b.h2)}${f ? ` · [${stateOf(f, flags)}]` : ''}\n`); }
  else if ('map' in b) out.push(featuresIn(b.map, flags).map((f) => `- ${f.id} → /docs/${f.chapter}#${f.anchor}`).join('\n') + '\n');
  else if ('h3' in b) out.push(`\n### ${say(b.h3)}\n`);
  else if ('p' in b) out.push(say(b.p) + '\n');
  else if ('ul' in b) out.push(b.ul.map((x) => `- ${say(x)}`).join('\n') + '\n');
  else if ('ol' in b) out.push(b.ol.map((x, i) => `${i + 1}. ${say(x)}`).join('\n') + '\n');
  else if ('table' in b) out.push(['| ' + b.table.head.map(say).join(' | ') + ' |', '|' + b.table.head.map(() => '---|').join(''), ...b.table.rows.map((r) => '| ' + r.map(say).join(' | ') + ' |')].join('\n') + '\n');
  else if ('note' in b) out.push(`> **[${b.tone}]** ${say(b.note)}\n`);
  else if ('more' in b) { out.push(`<details><summary>${say(b.more)}</summary>\n`); b.body.forEach((x) => block(x, depth + 1)); out.push('</details>\n'); }
  else if ('figures' in b) out.push(b.figures.map((x) => `**${say(x.figure)}** — ${say(x.label)}`).join(' · ') + '\n');
  else if ('cards' in b) out.push(b.cards.map((x) => `- [${say(x.title)}](${x.href}) — ${say(x.text)}`).join('\n') + '\n');
  else if ('faq' in b) out.push(b.faq.map((x) => `**${say(x.q)}**\n${x.a.map(say).join('\n')}`).join('\n\n') + '\n');
  else if ('terms' in b) out.push(b.terms.map((x) => `- **${say(x.term)}** — ${say(x.def)}`).join('\n') + '\n');
  else if ('code' in b) out.push('`' + say(b.code) + '`\n');
  else if ('steps' in b) out.push(b.steps.map((x, i) => `**${i + 1}. ${say(x.title)}** — ${say(x.text)}`).join('\n') + '\n');
  else if ('shot' in b) out.push(`![${say(b.alt)}](/docs-shots/${b.shot}/${locale}.webp)\n_${say(b.caption)}_\n`);
  else if ('scheme' in b) out.push(`[scheme: ${b.scheme}] ${b.labels.map(say).join(' · ')}\n_${say(b.caption)}_\n`);
  else if ('flow' in b) out.push(b.flow.map((x) => `[${say(x.title)}: ${say(x.text)}]`).join(' → ') + `\n_${say(b.caption)}_\n`);
};
let current = 'intro';
for (const section of DOC_SECTIONS) {
  current = section;
  const { chapter, lang } = chapterOf(locale, section);
  out.push(`\n---\n\n# ${say(chapter.title)}  \`${docPath(section)}\`${lang !== locale ? ' (English fallback)' : ''}\n\n_${say(chapter.description)}_\n\n${say(chapter.lead)}\n`);
  standing(chapter.blocks, flags).forEach((b) => block(b));
}
console.log(out.join('\n'));
