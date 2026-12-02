/**
 * Words of rxn.gg/news: the list, the sections, an article's frame, the author, how the desk works and its
 * method, written whole by the server (lib/news/pages.ts). An article's own words are its file's (content/news), and
 * its translations' (content/news/<lang>/). The titles and descriptions for search are `meta`; English's are the same
 * as `lib/site.ts` PAGES (a test keeps them so). In Brazilian Portuguese.
 */
const news = {
  skip: 'Pular para o conteúdo',
  blog: 'Blog',
  sub: 'Lições, mercados e o que construímos. Cada número lido dos dados.',
  howWeWork: 'Como trabalhamos',
  methodology: 'Metodologia',
  rss: 'Feed RSS',
  sections: 'Seções',
  all: 'Todas',
  empty: {
    title: 'As primeiras matérias estão a caminho.',
    text: 'Dados de mercado, conferidos e aprovados antes de ir ao ar.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'Notícias', line: 'O que acabou de acontecer nos mercados da Hyperliquid, em números.' },
    learn: { name: 'Aprenda', line: 'Como funcionam a RXN e os perpétuos: taxas, ordens, risco e o terminal, explicados de forma simples.' },
    'stocks-indices': { name: 'Ações e índices', line: 'Perpétuos de ações e índices na Hyperliquid: balanços, documentos regulatórios e trading com as bolsas fechadas.' },
    crypto: { name: 'Cripto', line: 'Bitcoin, Ether e o resto do mercado cripto na Hyperliquid, em números.' },
    'commodities-fx': { name: 'Ouro, petróleo e câmbio', line: 'Ouro, prata, petróleo e moedas como perpétuos na Hyperliquid, em números.' },
    predictions: { name: 'Previsões', line: 'Mercados de previsão na RXN e na Hyperliquid: o que são, como são resolvidos, o que foi negociado.' },
    'rxn-updates': { name: 'Novidades da RXN', line: 'O que há de novo no terminal RXN, e como funciona.' },
  },
  categoryEmpty: {
    title: 'Ainda não há artigos nesta seção.',
    text: 'Cada um é aprovado por uma pessoa antes de ir ao ar.',
  },
  chip: {
    draft: 'Rascunho · não aprovado',
    sample: 'Exemplo · fora do rxn.gg',
    corrected: 'Corrigido',
    english: 'Em inglês',
  },
  // {when}: a day and a time, «2 Nov 2026, 10:00 UTC».
  published: 'Publicado em {when}',
  notPublished: 'Não publicado',
  updated: 'Atualizado em {when}',
  seeCorrections: 'Ver correções',
  corrections: 'Correções',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'Operar {ticker} na RXN',
  tradeAny: 'Operar na RXN',
  made: {
    guide: 'Cada número é o que o rxn.gg/docs informa, conferido por código.',
    data: 'Redigido a partir dos dados. Cada número conferido por código.',
    approved: 'Aprovado por uma pessoa antes da publicação.',
    notApproved: 'Ainda não aprovado por uma pessoa.',
  },
  sources: 'Fontes',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n} min de leitura',
  onThisPage: 'Nesta página',
  keepLearning: 'Continue aprendendo',
  startHere: 'Comece aqui',
  startHereLine: 'Passo a passo, com telas reais do terminal.',
  latest: 'Mais recentes',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Українська».
  translated: 'Traduzido do inglês. Cada número é o do original, conferido por código.',
  readEnglish: 'Ler em inglês',
  untranslated: 'Este artigo ainda não tem versão em {language}. Aqui está o original em inglês.',
  breadcrumb: 'Trilha de navegação',
  author: {
    line: 'Os mercados da Hyperliquid em números. Redigido por um modelo, cada número conferido por código, cada artigo aprovado por uma pessoa.',
    articles: 'Artigos',
    none: 'Ainda não há artigos.',
    noneText: 'Cada um é aprovado por uma pessoa antes de ir ao ar.',
  },
  steps: {
    title: 'Como funciona',
    read: 'Ler',
    readText: 'O código lê os dados públicos da Hyperliquid. Nenhum modelo adivinha um número.',
    draft: 'Redigir',
    draftText: 'Um modelo escreve o texto a partir desses números, em inglês, e o traduz para os idiomas do site.',
    check: 'Conferir',
    checkText: 'O código confere cada número do texto e de cada tradução com os dados, e as palavras com as nossas regras.',
    approve: 'Aprovar',
    approveText: 'Uma pessoa lê o artigo em inglês e o aprova. Nada vai ao ar sem isso.',
  },
  how: {
    sub: 'Um modelo redige. O código confere cada número. Uma pessoa aprova cada artigo.',
    rules: 'Nossas regras',
    rule1: 'Fatos e números, com a fonte e o horário em UTC.',
    rule2: 'Sem previsões, sem recomendações, sem promessas de retorno.',
    rule3: 'Não republicamos matérias de outros veículos: um fato, um número, um link para a fonte original.',
    rule4: 'As correções ficam no próprio artigo, com data, no topo e no final.',
    model: 'O que o modelo faz e o que não faz',
    model1: 'O modelo escreve frases em torno de números que o código já leu. Ele não decide o valor de nenhum número: se o texto tiver um número que não está nos dados do artigo, o artigo é barrado antes que uma pessoa o veja.',
    model2: 'Uma pessoa lê cada artigo antes de ir ao ar e pode alterá-lo ou descartá-lo. Nada é publicado automaticamente.',
    languages: 'Outros idiomas',
    languages1: 'Cada artigo é escrito em inglês e traduzido para os outros idiomas do site depois que uma pessoa o aprova. O código confere se cada número, ticker e link da tradução é o do original; uma tradução que não passa não é exibida, e a página mostra o texto em inglês.',
    mistakes: 'Erros',
    mistakes1: 'Se errarmos, corrigimos e avisamos no artigo: o que mudou e quando. A data da alteração aparece ao lado da data de publicação.',
  },
  method: {
    sub: 'De onde vêm os nossos números e como os arredondamos.',
    data: 'Os dados',
    source: 'Fonte.',
    sourceText: 'A API pública da Hyperliquid: mercados, preços, velas, financiamento e contratos em aberto.',
    time: 'Horário.',
    timeText: 'UTC. Um dia vai de 00:00 a 24:00 UTC; o fim de semana é sábado e domingo, em UTC.',
    volume: 'Volume.',
    volumeText: 'Nocional, em dólares americanos. Quando o estimamos a partir das velas, o artigo informa.',
    rounding: 'Arredondamento.',
    roundingText: 'Dois ou três algarismos significativos. Cada número de um artigo fica guardado nos dados dele, ao lado da fonte, e o código confere o texto com eles.',
    weekend: 'Preços em fins de semana e feriados',
    weekendText: 'Os mercados HIP-3 funcionam 24 horas por dia, inclusive quando as bolsas que listam os ativos subjacentes estão fechadas. Os preços de fim de semana vêm do livro de ofertas até a abertura, então podem se afastar do preço em que o ativo subjacente abre.',
    dont: 'O que não fazemos',
    dontText: 'Não prevemos preços nem dizemos a ninguém o que operar. Um número no rxn.gg/news descreve o que aconteceu na Hyperliquid, no horário que ele informa.',
  },
  lost: {
    title: 'Não está aqui',
    text: 'Esta matéria não está no rxn.gg.',
    all: 'Todos os posts',
  },
  unavailable: {
    title: 'Voltamos já',
    text: 'O blog não está disponível no momento.',
    open: 'Abrir o terminal',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'Blog da RXN | Mercados da Hyperliquid em números', description: 'Matérias de dados sobre a Hyperliquid: ações, índices e commodities HIP-3, financiamento, listagens e fins de semana. Cada número lido dos dados.' },
    howWeWork: { title: 'Como trabalhamos | Blog da RXN', description: 'Como o Blog da RXN é feito: um modelo redige a partir dos dados da Hyperliquid, o código confere cada número e uma pessoa aprova cada artigo.' },
    methodology: { title: 'Metodologia | Blog da RXN', description: 'De onde vêm os números do Blog da RXN: a API pública da Hyperliquid, dias em UTC, volume nocional, arredondamento e preços de fim de semana.' },
    author: { title: 'RXN Data Desk | Blog da RXN', description: 'O RXN Data Desk mostra os mercados da Hyperliquid em números: redigido por um modelo, cada número conferido por código, aprovado por uma pessoa.' },
    category: '{name} | Blog da RXN',
    article: '{title} | Blog da RXN',
    lost: 'Não encontrado | Blog da RXN',
    lostText: 'Esta página não está no rxn.gg.',
    unavailable: 'Indisponível | Blog da RXN',
    previewAlt: 'RXN — Todos os mercados. Um terminal. Cripto, ações, índices, pré-IPO, ouro, petróleo e câmbio. Perpétuos 24/7, construído sobre a Hyperliquid.',
  },
};

export default news;
