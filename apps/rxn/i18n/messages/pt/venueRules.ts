import type { Messages } from '../index.ts';

/** Words of Hyperliquid's own rules on a market, as English's `venueRules.ts` says them. */
const venueRules = {
  // The marks beside a market's name: short, one or two words.
  mark: {
    hyperp: 'Hyperp',
    isolated: 'Só isolada',
    reduceOnly: 'Somente reduzir',
    notPermitted: 'Sem permissão',
  },
  // One sentence behind each mark.
  about: {
    hyperp: 'Não segue um preço externo: o oráculo é a média de 8 horas do próprio preço de marcação, então o financiamento pode pesar forte contra o lado mais cheio.',
    hyperpTerms: 'Só margem isolada, alavancagem de até {lev}.',
    isolated: 'Neste mercado a Hyperliquid só aceita margem isolada.',
    strict: 'Só margem isolada, e ela não pode ser retirada até a posição ser fechada.',
    reduceOnly: 'Em {dex} esta conta só pode reduzir posições: as outras ordens não passam.',
    removed: '{dex} só aceita ordens de contas aprovadas pelo implantador, e a aprovação desta conta foi removida.',
    notApproved: '{dex} só aceita ordens de contas aprovadas pelo implantador, e esta conta não está na lista.',
  },
  // Why an order is not sent: what Hyperliquid itself would refuse.
  refusal: {
    cross: 'A margem cruzada não está disponível neste mercado: aqui a Hyperliquid só aceita isolada.',
    marginStays: 'Não é possível retirar margem desta posição: ela volta conforme a posição é fechada.',
  },
  send: {
    reduceOnly: 'Vai como «Somente reduzir»: em {dex} esta conta só pode reduzir, então a ordem não abre além da posição.',
    rest: 'Vai como «Somente reduzir»: fecha o que está aberto, e a parte além da posição não abre.',
    unread: 'Vai como «Somente reduzir»: a posição não foi lida, então a ordem só fecha o que está aberto.',
  },
  // An action that went without one of its orders: which order did not go, and why — one sentence.
  dropped: {
    reduceOnly: 'A ordem que abre {coin} não foi enviada porque em {dex} esta conta só pode reduzir; o resto da ação foi enviado.',
    notApproved: 'A ordem que abre {coin} não foi enviada porque {dex} não aprovou esta conta; o resto da ação foi enviado.',
    removed: 'A ordem que abre {coin} não foi enviada porque {dex} removeu a aprovação desta conta; o resto da ação foi enviado.',
    cross: 'A ordem que abre {coin} não foi enviada porque a Hyperliquid só aceita margem isolada neste mercado; o resto da ação foi enviado.',
    other: 'A ordem que abre {coin} não foi enviada porque as regras da Hyperliquid não a aceitam ali; o resto da ação foi enviado.',
  },
  // A HIP-3 venue's page: where cross margin is open.
  dex: {
    label: 'Margem',
    cross: 'Cruzada em todos os mercados',
    isolated: 'Só isolada',
    mixed: 'Cruzada em {cross} de {n} mercados',
    rest: 'só isolada no restante',
    about: 'Em uma plataforma HIP-3, o implantador libera a margem cruzada mercado a mercado.',
  },
  // Hyperliquid's TWAP while it is not sending.
  twap: {
    held: 'Parado no limite de preço',
    heldNote: 'Além do limite as ordens não são executadas; ele continua quando o preço volta.',
    waiting: 'Aguardando o gatilho',
  },
} satisfies Messages['venueRules'];

export default venueRules;
