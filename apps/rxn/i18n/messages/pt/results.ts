/**
 * Words of a results card, in Brazilian Portuguese («você»): what an account — or one of RXN's algorithms in it,
 * or an agent — did over a period, from Hyperliquid's fills and funding, drawn in the browser, posted on X and kept on its
 * own page rxn.gg/s/<id>. `{pct}`, `{usd}`, `{rate}` and `{days}` are figures already written. Honest words only: every
 * fee as charged, no promise of money. Past results say nothing of the next.
 */
const results = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: written so. */
  card: {
    practice: 'Simulado · sem dinheiro real',
    tagline: 'Todos os mercados. Um terminal.',
    // Across a practice card. Capitals.
    stamp: 'SIMULADO',
    // Whose results. Capitals.
    scope: '{scope, select, grid {BOT DE GRID} twap {TWAP} chase {PERSEGUIÇÃO} scale {ORDENS ESCALONADAS} agent {AGENTE} other {CONTA}}',
    // The span. Capitals.
    since: 'DESDE {day}',
    period: '{period, select, 24h {24 HORAS} 7d {7 DIAS} 30d {30 DIAS} weeks {{weeks, plural, one {ÚLTIMA SEMANA} many {ÚLTIMAS # SEMANAS} other {ÚLTIMAS # SEMANAS}}} other {TODO O HISTÓRICO}}',
    // Under the large figure: what it is. « · » between the parts.
    caption: '{practice, select, yes {Simulado · } other {}}{kind, select, usd {PnL líquido} account {Retorno sobre o valor da conta} balance {Retorno sobre o saldo} budget {Retorno sobre o orçamento em jogo} other {PnL líquido sobre o volume}} · {funding, select, yes {após taxas e financiamento} part {após taxas, com financiamento parcial} other {após taxas, antes do financiamento}}',
    // With dollars shown, the return beside them.
    second: '{pct} {kind, select, account {sobre o valor da conta} balance {sobre o saldo} other {sobre o orçamento em jogo}}',
    // The figures (drawn in capitals).
    volume: 'Volume',
    fees: 'Taxas',
    feeRate: 'Taxas / volume',
    funding: 'Financiamento',
    count: '{unit, select, trades {Trades} other {Fechamentos}}',
    winRate: '{unit, select, trades {Trades com lucro} other {Fechamentos com lucro}}',
    drawdown: 'Drawdown · fechado',
    open: '{n, plural, one {Posição aberta} many {# posições abertas} other {# posições abertas}}',
    fills: 'Execuções',
    closedOnly: 'Apenas posições fechadas',
    // The foot: where the figures come from, and the days.
    source: '{kind, select, practice {Conta simulada · preços ao vivo} agent {Extratos das suas execuções na Hyperliquid} algo {Execuções das suas ordens na Hyperliquid} other {Execuções e financiamento na Hyperliquid}} · {days}',
  },
  /** The words of the post on X: what the period did and what each number is of. */
  post: {
    practice: 'Conta simulada, sem dinheiro real.',
    who: '{scope, select, account {Minha conta na RXN} grid {Meu bot de grid na RXN} twap {Meus TWAPs na RXN} chase {Minhas ordens de perseguição na RXN} scale {Minhas ordens escalonadas na RXN} other {O agente {name} na RXN}}',
    period: '{period, select, 24h {nas últimas 24 horas} 7d {nos últimos 7 dias} 30d {nos últimos 30 dias} weeks {{weeks, plural, one {na última semana} many {nas últimas # semanas} other {nas últimas # semanas}}} other {em todo o histórico}}',
    head: '{who}, {period}: {result} {kind, select, usd {líquido} account {sobre o valor da conta} balance {sobre o saldo} budget {sobre o orçamento em jogo} other {líquido sobre o volume}}, {funding, select, yes {após taxas e financiamento} part {após taxas, com financiamento parcial} other {após taxas, antes do financiamento}}.',
    since: 'desde {day}',
    open: '{n, plural, one {# posição ainda aberta não está incluída.} many {# posições ainda abertas não estão incluídas.} other {# posições ainda abertas não estão incluídas.}}',
    past: 'Resultados passados não dizem nada sobre o que vem depois.',
    volume: '{usd} de volume',
    feesUsd: '{usd} em taxas',
    feeRate: 'taxas de {rate} do volume',
    count: '{count} {unit, select, trades {trades} other {fechamentos}}{has, select, yes {, {win} com lucro} other {}}',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters. `{period}` is «7 dias».
    title: '{practice, select, yes {Simulado · } other {}}{who} · {period} {figure} · RXN',
    who: '{scope, select, account {Conta} grid {Bot de grid} twap {TWAP} chase {Perseguição} scale {Escalonada} other {Agente {name}}}',
    periodShort: '{period, select, 24h {24h} 7d {7 dias} 30d {30 dias} weeks {{weeks, plural, one {última semana} many {últimas # semanas} other {últimas # semanas}}} other {todo o histórico}}',
    since: 'desde {day}',
    // `{caption}` is the card's caption with its first « · » as a comma.
    description: '{caption}. {where}, {days}. {tagline}',
    where: '{kind, select, practice {Conta simulada, preços ao vivo, sem dinheiro real} agent {Extratos semanais das suas execuções na Hyperliquid} algo {Execuções das próprias ordens na Hyperliquid} other {Execuções e financiamento na Hyperliquid}}',
    // For a reader who cannot see the picture.
    alt: 'Card de resultados da RXN: {practice, select, yes {simulado, } other {}}{who}, {period}, {figure} — {caption}.',
    trade: 'Abrir o terminal',
    agent: 'Ver {name} na RXN',
    notePractice: 'Uma conta simulada: preços ao vivo, sem dinheiro real.',
    noteLive: 'Um card que um trader gerou na RXN a partir das execuções e do financiamento da própria conta.',
    noteAgent: 'Gerado a partir dos extratos semanais do agente, lidos da Hyperliquid.',
    noteRest: 'A RXN mostra o card como ele foi compartilhado. Todas as taxas estão nele, como foram cobradas. Resultados passados não dizem nada sobre o que vem depois.',
    noteRestPractice: 'A RXN mostra o card como ele foi compartilhado. As taxas são contadas como a RXN as cobraria. Resultados passados não dizem nada sobre o que vem depois.',
    noteEarn: 'Quem compartilhou este link pode receber uma parte das taxas da RXN dos traders que chegarem por ele.',
  },
  /** «Results» and its window: in the terminal, on Portfolio, on an agent's page, in practice. */
  dialog: {
    open: 'Resultados',
    openLabel: 'Compartilhe seus resultados de um período',
    title: 'Compartilhar resultados',
    period: 'Período',
    // The dialog's switch.
    periodTab: '{period, select, 24h {24h} 7d {7D} 30d {30D} weeks {{weeks}S} other {Tudo}}',
    scope: 'Origem',
    scopeTab: '{scope, select, grid {Grid} twap {TWAP} chase {Perseguir} scale {Escala} agent {Agente} other {Conta}}',
    reading: 'Lendo as execuções e o financiamento na Hyperliquid…',
    failed: 'A Hyperliquid não respondeu. Tente de novo em um minuto.',
    retry: 'Tentar de novo',
    empty: 'Nenhuma execução neste período.',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Gerado no seu navegador a partir {kind, select, practice {do seu diário do simulado} agent {dos extratos semanais do agente} other {das execuções e do financiamento da sua conta na Hyperliquid}}. Postar no X coloca o card largo num link próprio, rxn.gg/s/…: só essa imagem e o que ela mostra vão para a RXN, nunca o seu endereço.',
    aboutFees: 'As taxas são todas as taxas das execuções, da Hyperliquid e da RXN juntas, como foram cobradas.',
    aboutNet: 'O PnL líquido é o PnL fechado das execuções do período, menos todas as taxas{funding, select, yes {, mais o financiamento recebido e menos o financiamento pago} other {}}. Posições abertas não entram.',
    aboutAlgo: 'O card de um algoritmo conta as execuções das próprias ordens. O financiamento é pago sobre a posição inteira, não sobre as ordens de um bot, então ele não é dividido.',
    aboutBase: '{kind, select, account {Sem dólares, o retorno é sobre o valor médio da sua conta no período, como a Hyperliquid informa.} balance {Sem dólares, o retorno é sobre o saldo simulado no início do período.} budget {Sem dólares, o retorno é sobre o orçamento médio do agente em jogo.} other {Sem dólares, o resultado é sobre o volume negociado.}}',
    aboutRound: 'Todo número é arredondado para o lado pior: ganhos e volume para baixo; perdas, taxas e drawdown para cima.',
    aboutTrades: 'Os trades contam posições que saíram do zero, voltaram ao zero e fecharam no período; uma que abriu antes das execuções lidas fica de fora. O drawdown máximo é a maior queda do PnL líquido acumulado, execução por execução.',
    aboutPartner: 'O link leva o seu código de parceiro, então os traders que chegarem por ele são seus.',
    aboutPublic: 'A Hyperliquid publica as execuções com as contas: dólares exatos podem ser ligados ao seu endereço. Poste só o que você não se importa de ver ligado a ele.',
    readFrom: 'A Hyperliquid fornece as últimas 10.000 execuções: este card começa em {day}.',
    fundingPart: 'O financiamento deste período foi lido só em parte.',
    tagsSince: 'Ordens de grid e TWAPs são identificados desde o início; ordens de perseguição e escalonadas, a partir de 5 de novembro de 2026.',
  },
};

export default results;
