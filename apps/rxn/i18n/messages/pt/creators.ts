import type { Messages } from '../index.ts';

/** Português: a página de um criador — os agentes, as versões do código, as rodadas e o que recebeu, com ganho ou com perda — e o selo de código aberto. */
const creators = {
  metaTitle: 'Criador {who}: agentes de IA na RXN',
  metaDescription: '{n, plural, one {# agente} many {# agentes} other {# agentes}} de {who} na RXN: as versões do código, as rodadas e o que o criador recebeu da taxa da RXN, com ganho ou com perda.',
  missing: 'Nenhum criador aqui',
  eyebrow: 'Criador',
  sub: 'Os agentes que esta carteira publicou, o código que ela assinou para eles, as rodadas e a parte dela na taxa da RXN, com ganho ou com perda.',
  go: 'Ver os agentes',
  build: 'Criar um agente',
  figures: {
    agents: 'Agentes',
    runs: 'Rodadas',
    running: 'Rodando agora',
    earned: 'Acumulado, com ganho ou com perda',
  },

  agents: {
    title: 'Agentes',
    count: '{n, plural, one {# agente} many {# agentes} other {# agentes}}',
    runs: '{n, plural, =0 {Nenhuma rodada ainda} one {# rodada} many {# rodadas} other {# rodadas}}',
    running: '{n} rodando agora',
    lastRun: 'última assinada em {day}',
    earned: 'Acumulado: {usd}, com ganho ou com perda',
    withdrawn: 'Retirado em {day}',
    removed: 'Retirado pela RXN',
    partial: 'Parte desta página não pôde ser lida agora: ela pode mostrar menos do que há.',
  },

  code: {
    title: 'Código',
    open: 'Código aberto',
    none: 'Nenhum código assinado',
    noneLine: 'O criador não disse onde está o código.',
    commit: 'Commit {commit}',
    checkedOn: 'Conferido em {day}',
    asOf: 'Situação em {day}',
    cannot: 'A RXN não consegue conferir se uma rodada usou este código: uma ordem na Hyperliquid leva a tag do agente, nunca o programa que a enviou.',
    versions: '{n, plural, one {# versão} many {# versões} other {# versões}}',
    signed: 'Assinado em {day}',
    runs: '{n, plural, =0 {nenhuma rodada assinada enquanto era o mais recente} one {# rodada assinada enquanto era o mais recente} many {# rodadas assinadas enquanto era o mais recente} other {# rodadas assinadas enquanto era o mais recente}}',
    before: '{n, plural, one {# rodada assinada} many {# rodadas assinadas} other {# rodadas assinadas}} antes de haver código assinado',
    how: 'Como a RXN confere o código',
  },
  checks: {
    matches: 'Conferido',
    mismatch: 'Não corresponde',
    missing: 'Não encontrado',
    outside: 'Fora do branch principal',
    dropped: 'Arquivo saiu do branch',
    limited: 'Limite do GitHub atingido',
    unread: 'Não conferido',
  },
  checkLines: {
    matches: 'Este commit era público e estava no histórico do branch principal do repositório, e o rxn-agent.json dele, assim como o desse branch na conferência, indicava este agente e esta carteira.',
    mismatch: 'O rxn-agent.json deste commit indicava outro agente ou outra carteira.',
    missing: 'Não havia nada neste endereço: o repositório é privado, mudou de lugar ou não existe mais, o GitHub não conhece esse commit nele, ou o rxn-agent.json não está na raiz.',
    outside: 'O rxn-agent.json dele indica este agente e esta carteira, mas o commit não está no histórico do branch principal do repositório: pode estar em outro branch ou só em um fork.',
    dropped: 'Este commit está no histórico do branch principal do repositório e o rxn-agent.json dele indica este agente e esta carteira, mas o arquivo desse branch agora não: foi removido, mudou ou foi enviado há poucos minutos. O commit sozinho não prova nada.',
    limited: 'O limite do GitHub para o servidor da RXN foi atingido, então este commit não foi conferido. Assine de novo mais tarde.',
    unread: 'A fonte não respondeu, então nada foi conferido.',
  },

  earned: {
    title: 'Acumulado',
    line: '{share} da taxa da RXN que as rodadas pagaram, com ganho ou com perda: uma parte da taxa, nunca do lucro. Quem roda estes agentes pode perder.',
    week: 'Semana',
    fee: 'Taxa da RXN',
    share: 'Parte do criador',
    total: 'Todas as semanas registradas',
    none: 'Nada acumulado ainda: cada semana é contada na segunda-feira seguinte, a partir das execuções das rodadas.',
    paid: 'Pago às segundas-feiras em USDC a esta carteira quando o devido chega a {min} ou mais, pelo mesmo registro das indicações; um valor menor espera a semana seguinte. O que foi pago aparece para o dono em rxn.gg/agents.',
  },

  form: {
    open: 'Código',
    title: 'Assine onde está o código',
    repo: 'Repositório público no GitHub',
    commit: 'Hash do commit',
    commitHint: 'Os 40 caracteres completos',
    file: 'Nesse commit, no branch principal do repositório, o rxn-agent.json na raiz indica este agente e a sua carteira — e continua nesse branch:',
    sign: 'Assinar',
    badRepo: 'Um repositório do GitHub: github.com/dono/nome.',
    badCommit: 'O hash completo do commit: 40 caracteres, 0–9 e a–f.',
    fine: 'Você assina uma mensagem. Sem transação, sem gas. A RXN lê esse arquivo uma vez no commit e no branch principal e pergunta ao GitHub se o commit está nesse branch; não consegue conferir que código uma rodada usou.',
    done: 'Assinado: {check}.',
    page: 'Sua página de criador',
    latest: 'Mais recente: {repo} em {commit} · {check}',
  },

  errors: {
    versions: 'Este agente tem {n} versões assinadas: o máximo que um agente guarda.',
    notYours: 'Só a carteira que publicou este agente pode assinar onde está o código dele.',
  },
} satisfies Messages['creators'];

export default creators;
