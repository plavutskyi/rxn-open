import type { Messages } from '../index.ts';

/**
 * Textos da trava em português; o original é `en/safety.ts`. Um limite contém, não promete.
 */
const safety = {
  group: 'Trava de segurança',
  strict: {
    label: 'Modo rígido',
    hint: 'Um limite rompido barra uma nova operação',
  },
  trades: {
    label: 'Operações por dia',
    hint: 'Máximo de novas operações desde a meia-noite',
    empty: 'Sem limite',
  },
  streak: {
    label: 'Perdas seguidas',
    hint: 'Depois uma pausa sem novas operações',
    off: 'Não',
    pause: 'Pausa',
    hours: '{h} h',
  },
  honest: 'Um limite não limita a perda em si: o slippage e uma liquidação podem levar mais que o stop. Ele só segura ordens enviadas pela RXN.',
  warns: 'Sempre avisa: uma operação maior após uma perda e aumentar uma posição no prejuízo.',
  glance: {
    strict: 'rígido',
    trades: '{n, plural, one {# operação} many {# operações} other {# operações}} por dia',
    streak: 'pausa após {n, plural, one {# perda} many {# perdas} other {# perdas}}',
  },
  find: {
    RISK_OVER: 'Risco {risk}: acima dos seus {limit} por operação',
    RISK_OVER_MARGIN: 'Sem stop: {risk} de margem em risco, acima dos seus {limit} por operação',
    RISK_OVER_ACCOUNT: 'Sem stop: a conta inteira em risco; seu limite é {limit} por operação',
    TRADES_DAY: 'Operações hoje: {n} de {limit}; novas a partir de {when}',
    LOSS_STREAK: '{n, plural, one {# perda} many {# perdas} other {# perdas}} seguidas: pausa até {when}',
    SIZE_UP: 'Maior que a operação que acabou de perder: {usd} contra {last}',
    ADD_TO_LOSER: 'Aumentando um {side, select, long {long} other {short}} no prejuízo: {usd} agora',
    UNREAD: 'Lendo as operações de hoje…',
    UNREAD_POSITION: 'Lendo a posição…',
    UNREAD_PRICE: 'Calculando o preço da ordem…',
  },
  held: 'Modo rígido: {say}. Fechar continua funcionando.',
  open: 'Minhas regras',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Maior sequência de perdas: {n, plural, one {# operação} many {# operações} other {# operações}} seguidas, {usd}',
    make: 'Tornar regra',
  },
} satisfies Messages['safety'];

export default safety;
