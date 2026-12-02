import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Brazilian Portuguese: the card of a HIP-3 position before an event that can jump past
 * a stop, its numbers, three actions that only lower the risk, and the fact after it. Said plainly: neither a stop nor
 * the Guard protects from a gap. No promise.
 */
const playbook = {
  name: 'Plano',
  about: 'Sobre este plano',
  head: '{event}',
  liquidates: 'Com {leverage}×, um movimento de {move} contra você liquida a posição',
  noLiquidation: 'Sem preço de liquidação com esta margem',
  guard: 'Guard {price} · a {move}',
  guardOff: 'Guard desligado',
  stop: 'Stop {price} · a {move}',
  gap: 'Nem o stop nem o Guard protegem de um gap: se o preço saltar além deles, podem executar longe de onde estavam ou nem executar.',
  internal: '{from} – {until}: o preço da própria ação fica congelado, então na XYZ {coin} se move só com negociações na Hyperliquid — e pode saltar quando ele voltar.',
  within: 'O valor é {leverage}× a margem: dentro do ≤{cap}× que a RXN recomenda para isto.',
  reduced: 'Já reduzida para isto. Continua em {leverage}×: a margem caiu junto com o valor, então fechar mais não vai baixar.',
  reduce: 'Reduzir para {cap}×',
  moveStop: 'Aproximar o stop',
  addStop: 'Colocar um stop',
  keep: 'Deixar como está',
  kept: 'Mantido como está.',
  change: 'Mudar',
  advice: 'Recomendação da RXN, não uma previsão: no máximo {cap}× durante isto. O cartão nunca age sozinho: cada ação é uma ordem que você revisa antes, e nenhuma aumenta a posição.',
  sources: 'Fonte: <sources></sources>. Horários no seu fuso.',
  reduceReview: {
    title: 'Reduzir {coin} para {cap}×?',
    what: 'Fecha {size} {coin} a mercado. Somente reduzir: só pode deixar a posição menor.',
    left: 'Ficam {size} {coin}, valendo {value} — {leverage}× a margem atual de {margin}. Taxa de cerca de {fee}.',
    whole: 'É a posição inteira: ficaria menos de um lote. Taxa de cerca de {fee}.',
    act: 'Reduzir',
  },
  stopReview: {
    title: 'Mover o stop de {coin}',
    field: 'Preço do stop',
    fires: 'Dispara num movimento de {move}. Executado ali: {result} com a taxa.',
    problem: {
      NO_PRICE: 'Digite um preço.',
      SIDE: 'Está do outro lado do preço: dispararia na hora.',
      LOOSER: 'Mais longe que o seu stop atual ({at}): aqui um stop só se aproxima.',
      PAST_LIQUIDATION: 'Além do preço de liquidação ({at}).',
    },
    note: 'Num gap, ele pode executar longe do stop ou nem executar.',
    act: 'Mover o stop',
  },
  after: '{kind, select, earnings {Depois do resultado} closed {Depois da reabertura} other {Depois de {title}}}',
  afterOf: '{coin} · {kind, select, earnings {depois do resultado} closed {depois da reabertura} other {depois de {title}}}',
  jump: '{gap, select, yes {Gap} other {Sem gap}}: {move} {span, select, report {ao longo do resultado} other {em 5 minutos}} ({from} → {to}).',
  jumpUnknown: 'Não dá para ler o preço em torno desse momento agora.',
  fired: {
    guard: 'O Guard fechou {size} {coin} a {price}{trigger, select, yes { — estava em {at}} other {}}.',
    stop: 'Seu stop fechou {size} {coin} a {price}{trigger, select, yes { — estava em {at}} other {}}.',
    liquidation: 'Liquidada: {size} {coin} a {price}.',
    close: 'Fechado: {size} {coin} a {price}.',
    none: 'Nada fechou a posição.',
  },
  dismiss: 'Fechar',
  dismissOf: 'Fechar o plano de {coin}',
} satisfies Messages['playbook'];

export default playbook;
