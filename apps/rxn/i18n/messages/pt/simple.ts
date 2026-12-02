import type { Messages } from '../index.ts';

/** The simple ticket's words — the source is English, `../en/simple.ts`. */
const simple = {
  view: {
    label: 'Ordem',
    simple: 'Simples',
    pro: 'Avançado',
  },
  terms: '1× · isolada',
  guard: '{on, select, yes {Guard ligado} other {Guard desligado}}',
  noLiquidation: 'sem liquidação',
  guardTurnOn: 'Ligar',
  amount: 'Valor',
  free: 'Disponível {usd}',
  act: '{way, select, buy {Comprar {coin}} sell {Vender {coin}} long {Long {coin}} close {Fechar {coin}} other {Short {coin}}}',
  actFor: '{way, select, buy {Comprar {coin} por {usd}} sell {Vender {coin} por {usd}} long {Long {coin} · {usd}} other {Short {coin} · {usd}}}',
  close: 'Fechar {coin} · {usd}',
  lines: {
    lose: 'O máximo que você pode perder ≈ {usd}',
    loseAbout: 'Com 1× e margem isolada você perde no máximo o que colocou: {usd} com a taxa de abertura.',
    noLiquidation: '{way, select, buy {Uma compra} sell {Uma venda} long {Um Long} other {Um Short}} a 1× não tem preço de liquidação, então nenhum stop automático é colocado.',
    guardAbout: '{way, select, buy {Em uma compra} sell {Em uma venda} long {Em um Long} other {Em um Short}}, o Guard fecha a posição antes da liquidação, mas um preço que salta — na abertura, com uma notícia — pode passar dele.',
    pay: 'Você paga ≈ {usd}',
    payAbout: 'Para abrir agora, no livro ao vivo: a taxa da Hyperliquid, a da RXN e o que a profundidade do livro acrescenta para este tamanho. Fechar custa mais ou menos o mesmo; manter custa o financiamento.',
    counting: 'Calculando no livro ao vivo…',
    open: 'Bolsa aberta até {time}',
    closed: 'Bolsa fechada até {time}: o preço segue o livro, o spread fica maior',
    hoursAbout: 'A Hyperliquid negocia {coin} 24 horas por dia. Enquanto a bolsa dele nos EUA está fechada, o preço segue só o livro da Hyperliquid: o spread fica maior e a abertura pode pular um stop.',
  },
  held: 'Você tem {coin} a {leverage}× {mode, select, cross {cruzada} other {isolada}}: esta posição se negocia no Avançado.',
  passport: {
    about: 'Sobre {coin}',
    what: 'O que é',
    future: '{stock, select, yes {Um futuro perpétuo, não uma ação: sem propriedade nem dividendos} other {Um futuro perpétuo: você não tem a moeda em si}}',
    listed: 'Listado por',
    price: 'Preço de',
    oracleDeployer: 'O oráculo do deployer',
    oracleHyperliquid: 'O oráculo da Hyperliquid: uma mediana das grandes corretoras',
    growth: 'Modo de crescimento',
    growthYes: 'Ligado: taxas menores neste mercado',
    holding: 'Um dia mantendo {usd}',
    holdingPays: '{stock, select, yes {a compra paga ≈ {fee}, a venda recebe} other {o long paga ≈ {fee}, o short recebe}}',
    holdingGets: '{stock, select, yes {a compra recebe ≈ {fee}, a venda paga} other {o long recebe ≈ {fee}, o short paga}}',
  },
} satisfies Messages['simple'];

export default simple;
