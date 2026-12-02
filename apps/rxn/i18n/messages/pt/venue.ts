import type { Messages } from '../index.ts';

/**
 * Palavras da melhor plataforma: na aba Mercado do ticket, para um mercado em várias plataformas, uma linha diz
 * onde entrar a mercado com este tamanho custa menos no total, com o funding embaixo, e a comparação a um toque. Só a
 * entrada é comparada. Uma comparação, nunca um conselho nem uma promessa.
 */
const venue = {
  line: {
    cheaper: 'Entrar em {venue} custa {bps} a menos',
    here: 'Aqui a entrada mais barata para este tamanho',
    hereOf: 'Aqui a entrada mais barata: {n} de {m} plataformas comparadas',
    thinHere: 'Livro raso demais aqui; {venue} comporta este tamanho',
    thinAll: 'Livro raso demais em todas as plataformas para este tamanho',
    reading: 'Comparando plataformas…',
    noRate: 'Taxas daqui ainda não lidas: sem comparação',
    alone: 'Nenhuma outra plataforma nas mesmas condições',
    staleAll: 'Os livros das outras plataformas não estão atualizados: nada a comparar',
    funding: 'Funding agora: {there} lá, {here} aqui',
    fundingHere: 'Funding agora: {here}',
  },
  why: {
    price: 'preço melhor',
    book: 'livro mais profundo',
    fees: 'taxas menores',
    growth: 'modo de crescimento',
  },
  fund: {
    pays: 'você paga {bps}/h',
    gets: 'você recebe {bps}/h',
    zero: 'zero',
    unknown: 'ainda não lido',
  },
  compare: 'Comparar',
  hide: 'Ocultar',
  region: 'Plataformas comparadas para este tamanho',
  head: 'Para {usd} a mercado agora, em relação ao preço de referência',
  headSize: 'Para o seu tamanho',
  about: 'Como as plataformas são comparadas',
  aboutText: 'Cada plataforma é calculada para os mesmos dólares, entrando a mercado agora, a partir de um único preço: o oráculo da plataforma do seu ticket. Seu preço total é o spread e a profundidade do livro (o deslizamento a partir do preço médio), a taxa da Hyperliquid ali — com a parte da plataforma HIP-3 e o modo de crescimento — e a da RXN, mais a distância do seu preço até esse oráculo. Um preço a mais de {apart} é outro contrato, e uma plataforma cuja margem fica em outro token deixaria o seu parado: nenhuma das duas é chamada de mais barata. A forma que você escolheu aparece como referência; compara-se a ordem a mercado. O funding é a taxa desta hora em cada plataforma e muda a cada hora. A profundidade é o que está do lado que a sua ordem toma, dentro de {slip} do preço médio. Uma comparação, não um conselho: livros, taxas e funding mudam. A RXN nunca move a sua ordem: trocar de plataforma muda o mercado, e você revisa a ordem como sempre.',
  aboutSign: 'Cada número é a entrada em relação ao preço de referência: abaixo de zero, o preço da plataforma supera a referência em mais do que os seus custos. As taxas continuam sendo pagas, e a linha abaixo diz quanto.',
  tag: {
    here: 'Aqui',
    cheapest: 'Mais barato',
    margin: 'Margem em {token}',
    marginUnknown: 'Token de margem ainda não lido',
    apart: 'Outro contrato · {pct} de diferença',
  },
  anotherToken: 'outro token',
  fees: 'Taxas {price}',
  slip: 'Spread e profundidade {bps} · {gap}',
  slipOnly: 'Spread e profundidade {bps}',
  thin: 'Livro raso demais',
  reading: 'Lendo o livro…',
  stale: 'Livro sem atualização',
  noRate: 'Taxas ainda não lidas',
  gap: {
    same: 'preço igual à referência',
    dearer: 'preço {bps} mais caro',
    better: 'preço {bps} melhor',
  },
  wayRef: '{way}, como referência: {price}',
  funding: {
    pays: 'Funding agora: você paga {bps} · {usd} por hora',
    gets: 'Funding agora: você recebe {bps} · {usd} por hora',
    zero: 'Funding agora: zero',
    unknown: 'Funding ainda não lido',
  },
  depth: {
    usd: 'Profundidade {usd}',
    none: 'Profundidade —',
  },
  switch: 'Trocar',
  switchTo: 'Operar em {venue}',
} satisfies Messages['venue'];

export default venue;
