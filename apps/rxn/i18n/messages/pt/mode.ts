import type { Messages } from '../index.ts';

/** O modo da conta na Hyperliquid, dito com clareza: um cartão em rxn.gg/portfolio e uma linha sob o ticket. Só fatos da documentação da Hyperliquid: sem conselho para trocar nem juízo sobre qual modo é melhor. */
const mode = {
  title: 'Modo da conta',
  name: {
    standard: 'Padrão',
    unified: 'Conta unificada',
    portfolio: 'Margem de portfólio',
  },
  means: {
    standard: 'Cada plataforma de perpétuos tem seu próprio saldo, separado do spot: uma posição usa margem só do saldo da sua plataforma.',
    unified: 'Um saldo por token, no spot: o USDC dele é a margem dos perpétuos da Hyperliquid e de cada plataforma que liquida em USDC.',
    portfolio: 'Spot e perpétuos compartilham margem como um só portfólio: tokens como HYPE e BTC contam como margem, por parte do seu valor.',
    other: 'A Hyperliquid chama este modo de “{name}”. A RXN conta a margem dele como a de uma conta padrão, plataforma por plataforma.',
  },
  fact: {
    venues: 'HIP-3 e previsões',
    venuesApart: 'Cada plataforma HIP-3 tem seu próprio saldo; previsões são compradas do spot.',
    venuesShared: 'Plataformas e previsões em USDC usam o mesmo saldo de USDC; as de outro token usam esse token.',
    liquidation: 'Liquidação',
    byVenue: 'Posições cruzadas numa plataforma dividem o saldo dela e são liquidadas juntas; uma posição isolada fica na própria margem.',
    byAccount: 'Em partes, acima de um índice de margem de {ratio}',
    actions: 'Ações por dia',
    upTo: 'Até {n}',
    noCap: 'Sem teto diário',
    limits: 'Limites',
    capped: 'Quando os tetos da Hyperliquid são atingidos, a conta volta a calcular a margem sem margem de portfólio.',
  },
  others: 'Como os modos diferem',
  this: 'esta conta',
  change: {
    money: {
      venue: 'Cada plataforma de perpétuos tem seu próprio saldo, separado do spot.',
      token: 'Um saldo por token, no spot, para cada plataforma nesse token.',
      portfolio: 'Spot e perpétuos compartilham margem como um só portfólio.',
    },
    collateral: {
      none: 'Só o token da própria plataforma conta como margem dela.',
      some: 'Tokens como HYPE e BTC contam como margem, por parte do seu valor.',
    },
    liquidation: {
      venue: 'Posições cruzadas numa plataforma dividem o saldo dela e são liquidadas juntas; uma posição isolada fica na própria margem.',
      account: 'Acima de um índice de margem de {ratio}, a conta pode ser liquidada em partes.',
    },
    actions: {
      none: 'Sem teto diário de ações.',
      limit: 'Até {n} ações por dia.',
    },
  },
  set: 'É uma configuração da conta na Hyperliquid; aqui ela só é mostrada. As chaves da RXN nunca a mudam.',
  docs: 'Documentação da Hyperliquid',
  about: 'O que este modo significa',
  more: 'Seu modo no Portfólio',
} satisfies Messages['mode'];

export default mode;
