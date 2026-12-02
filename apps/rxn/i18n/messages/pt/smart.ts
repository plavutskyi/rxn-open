import type { Messages } from '../index.ts';

/** The smart order's words — the same keys as English's (`../en/smart.ts`). */
const smart = {
  label: 'Como executa',
  passive: 'Passiva',
  balanced: 'Equilibrada',
  urgent: 'Urgente',
  risk: { mayNot: 'Pode não executar', after: 'Mercado após {s} s', now: 'Executa já' },
  line: '{risk} · taxa da RXN {usd}',
  sum: { thin: 'Livro raso', pastCap: 'Spread largo' },
  thin: 'Livro raso demais',
  pastCap: 'Spread maior que {cap}',
  noExits: 'Equilibrada não leva TP/SL nem tamanho por risco',
  about: 'Sobre as três formas',
  aboutText: 'A mesma ordem, três formas de executá-la, cada uma calculada para o seu tamanho no livro de agora: o preço de execução, a taxa da Hyperliquid e a da RXN, tudo desde o preço médio. Passiva: uma ordem somente maker no melhor bid (melhor ask para vender) — taxa maker da Hyperliquid; ela espera e pode nunca executar se o preço se afastar. Equilibrada: o algoritmo Perseguir — somente maker no melhor preço, seguindo-o até {cap} de distância, enquanto esta página estiver aberta; após {s} segundos o que sobrar vai a mercado, nunca além desse preço. Urgente: uma ordem a mercado agora, dentro de {slip} do preço médio. Uma comparação, não um conselho: o livro se move. Sua escolha fica neste dispositivo.',
  button: {
    way: '{way, select, reduce {Reduzir} long {Long} other {Short}} {coin} · {fill}',
    noExits: 'Equilibrada: sem TP/SL',
  },
  allIn: 'Custo total {price}',
  press: {
    STALE: 'O livro não está atualizando: não há preço para deixar a ordem. Clique de novo quando ele atualizar.',
    MOVED: 'O melhor preço mudou desde que a linha foi desenhada. Confira e clique de novo.',
    NO_PRICE: 'Ainda não há melhor preço para deixar a ordem. Clique de novo em um instante.',
  },
} satisfies Messages['smart'];

export default smart;
