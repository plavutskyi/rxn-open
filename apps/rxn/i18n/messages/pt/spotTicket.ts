import type { Messages } from '../index.ts';

/**
 * Palavras do spot no ticket: comprar e vender o par spot de um perpétuo na Hyperliquid (UBTC/USDC ao lado de BTC) com a mesma chave da RXN. O spot compra o próprio token: sem alavancagem nem liquidação, dito com clareza, sem promessas. A taxa da RXN só se aplica às vendas.
 */
const spotTicket = {
  market: { label: 'Perpétuo ou spot', perp: 'Perpétuo', spot: 'Spot' },
  head: { about: 'Sobre {pair}' },
  about: 'Spot: você compra o próprio {base} e paga por inteiro com seus {quote} de spot. Sem alavancagem, sem liquidação, sem financiamento. Para vender, você precisa do {base} que tem. A Hyperliquid cobra a taxa de spot do que você recebe; a taxa da RXN só se aplica às vendas.',
  side: { label: 'Comprar ou vender', buy: 'Comprar', sell: 'Vender' },
  unit: { label: 'Valor em', coins: '{base}', usd: 'USD' },
  amount: 'Valor',
  held: 'No spot: {coins} {base} · {usd} {quote}',
  reading: 'Lendo seu saldo de spot…',
  lines: { pay: 'Você paga', get: 'Você recebe', hyperliquid: 'Taxa da Hyperliquid', hyperliquidUpTo: 'Taxa da Hyperliquid, até', rxn: 'Taxa da RXN', rxnNone: 'nenhuma na compra', slippage: 'Derrapagem', total: 'Preço total', feeAt: '{rate} · {usd}', inCoins: '{rate} · {usd} em {base}', worst: 'Executa a não pior que {price}' },
  linesAbout: 'Quanto custa esta ordem',
  linesAboutText: 'A Hyperliquid cobra a taxa de spot do que a ordem recebe: {base} na compra, {quote} na venda. A taxa da RXN é {rate} numa venda que pode tomar liquidez, 0 em Somente maker e nenhuma na compra. A derrapagem é o percurso pelo livro na tela em relação ao seu preço médio. Uma ordem a mercado é executada agora a não pior que o preço mostrado, ou não é executada.',
  act: { buy: 'Comprar {base}', sell: 'Vender {base}', buyFor: 'Comprar {base} por {usd}', sellFor: 'Vender {usd} de {base}' },
  simple: { cost: 'Taxas e derrapagem até {usd}', none: 'Você não tem {base} para vender' },
  problem: { NO_AMOUNT: 'Digite um valor', NO_PRICE: 'Ainda não há preço de {pair}', NO_TOKEN: 'Você não tem {base} para vender', NOT_ENOUGH_TOKEN: 'Você tem menos {base} do que esta venda', NOT_ENOUGH: 'Não há {quote} suficiente no spot para esta compra', BELOW_MINIMUM: 'A Hyperliquid aceita ordens a partir de $10', POST_ONLY_CROSSES: 'A este preço, Somente maker tomaria liquidez: a ordem seria cancelada', DEPTH: 'O livro tem agora menos que este tamanho', NOT_ENABLED: 'A negociação de spot não está ativada nesta versão', NO_BOOK: 'Agora não há livro ao vivo de {pair}: nada foi enviado', STALE: 'O livro de {pair} não atualiza há alguns segundos: nada foi enviado' },
  move: { needed: 'Seu spot tem menos {quote} do que esta compra. Mova antes {usd} dos perpétuos.', act: 'Mover {usd} para o spot', confirm: 'Confirme na sua carteira', after: 'Movido. O saldo se atualiza em instantes.' },
  done: { bought: 'Comprou {size} {base} a {price}', sold: 'Vendeu {size} {base} a {price}', boughtSize: 'Comprou {size} {base}', soldSize: 'Vendeu {size} {base}', resting: 'Sua ordem aguarda a {price}', unmatched: 'Nada foi executado: o livro não tinha contrapartida dentro do preço', silent: 'A Hyperliquid ainda não respondeu. Confira seu saldo de spot antes de tentar de novo', expired: 'A Hyperliquid recusou por chegar tarde. Nada foi negociado', cancelled: 'Ordem cancelada' },
  orders: { title: 'Ordens de spot abertas', cancel: 'Cancelar', cancelLabel: 'Cancelar a ordem: {side} {size} a {price}', side: { buy: 'Compra', sell: 'Venda' } },
  confirm: { title: '{act}?', send: 'Enviar' },
  // rxn.gg/spot: the spot's own page — a pair, its book, and the ticket. {amount} — a balance already written.
  page: {
    title: 'Spot',
    sub: 'Compre e mantenha tokens na Hyperliquid. Sem alavancagem, sem liquidação.',
    metaTitle: 'Spot: compre e venda tokens na Hyperliquid | RXN',
    metaDescription: 'Compre e venda tokens no spot da Hyperliquid pela sua própria carteira. Sem alavancagem, sem liquidação, e você vê a taxa antes de confirmar.',
    pairs: 'Pares',
    noLeverage: 'Sem alavancagem',
    available: 'Disponível {amount}',
    shares: 'Parte do que você tem',
    unit: 'Valor em {unit}. Trocar',
    youGet: 'Você recebe',
    fee: 'Taxa',
    details: 'Detalhes',
    hide: 'Ocultar',
    go: '{side, select, buy {Comprar} other {Vender}} {base} · {amount}',
    reading: 'Lendo os pares spot da Hyperliquid…',
    none: 'Nenhum par spot para mostrar agora. Tente de novo em um minuto.',
    perp: 'Operar {coin} com alavancagem →',
  },
} satisfies Messages['spotTicket'];

export default spotTicket;
