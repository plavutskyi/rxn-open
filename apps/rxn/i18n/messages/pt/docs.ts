import type { Messages } from '../index.ts';

/** O quadro de rxn.gg/docs. Os capítulos — em `lib/docs/content/pt.ts`. */
const docs = {
  name: "Documentação",
  groups: { basics: "Primeiros passos", use: "Usar a RXN", auto: "Automação e agentes", reference: "Referência", company: "Empresa" },
  menu: "Capítulos",
  menuButton: "Capítulos",
  search: {
    label: "Buscar na documentação",
    placeholder: "Buscar na doc",
    empty: "Nada encontrado para “{query}”",
    keys: "Pressione / para buscar",
    count: "{n, plural, one {# resultado} many {# resultados} other {# resultados}}",
  },
  onThisPage: "Nesta página",
  prev: "Anterior",
  next: "Próximo",
  updated: "Atualizado em {date}",
  readTime: "{n} min de leitura",
  fallback: "Este capítulo ainda não está em {language}. Aqui está ele em inglês.",
  anchor: "Link para esta parte",
  notes: { info: "Bom saber", warn: "Risco", off: "Ainda não ativado" },
  stateLabel: "Estado",
  states: { live: "No ar", early: "Acesso antecipado", practice: "No simulado", building: "Em construção", planned: "Planejado" },
  stateHints: { live: "Já funciona na rxn.gg", early: "Aberto aos primeiros usuários; ainda pode mudar", practice: "Funciona no simulado, com dinheiro fictício", building: "Em construção agora; ainda não está na rxn.gg", planned: "Descrito por completo; o trabalho ainda não começou" },
  mapEmpty: "No momento, nada neste site está neste estado.",
  mapCount: "{n, plural, one {# recurso} many {# recursos} other {# recursos}}",
  mapFeature: "Recurso",
  mapWhere: "Capítulo",
  copy: "Copiar",
  copied: "Copiado",
  copyLabel: "Copiar o endereço",
  copyCommand: "Copiar o comando",
  copyPage: "Copiar página",
  copyPageLabel: "Copiar esta página como Markdown, para uma IA ou suas notas",
  markdown: "Markdown",
  markdownLabel: "Abrir esta página como Markdown",
  foot: "A RXN é software, não recomendação. Nada aqui promete lucro. Operar perpétuos pode fazer você perder mais do que espera.",
} satisfies Messages['docs'];

export default docs;
