import type { Messages } from '../index.ts';

/** rxn.gg/creators: o programa de criadores — pago por traders, não por posts; a inscrição é no painel de parceiro. «Paid Partnership» é o nome do selo do próprio X, como está. */
const creatorProgram = {
  kicker: 'Programa de criadores',
  title: 'Pago por traders, não por posts',
  description: 'O programa de criadores da RXN: faça seus próprios vídeos e posts sobre trading e receba por cada trader que entrar pelo seu link e operar em 2 dias diferentes. Nunca por post, visualização ou curtida.',
  lead: 'Faça seus próprios vídeos, transmissões ao vivo e posts sobre trading. A RXN paga por cada trader que entra pelo seu link e opera em 2 dias diferentes.',
  apply: 'Inscreva-se no seu painel de parceiro',
  applyLine: 'Abra Indicações, entre com a carteira do seu link de parceiro e abra «Programa de criadores».',
  who: {
    title: 'Quem pode ser criador',
    own: 'Você faz seus próprios vídeos, transmissões ao vivo, posts ou boletins sobre trading, pelo menos uma vez por mês.',
    age: 'Você tem 18 anos ou mais e mora onde a RXN é oferecida.',
    honest: 'A honestidade com que você mostra o trading conta mais que seguidores: perdas tão às claras quanto ganhos.',
  },
  get: {
    title: 'O que você recebe',
    perTrader: 'Por cada trader que entrar pelo seu link e operar em 2 dias diferentes: {amount} em USDC.',
    perTraderSoon: 'Por cada trader que entrar pelo seu link e operar em 2 dias diferentes: um valor fixo em USDC, escrito no seu contrato.',
    share: 'Seu link continua sendo um link de parceiro: a parte de parceiro da taxa da RXN paga pelos seus traders, {share} por {months} meses, como para todo parceiro.',
    never: 'Nunca por post, visualização ou curtida. Pago em USDC a partir da taxa da RXN, manualmente, uma vez por mês, após uma verificação.',
  },
  steps: {
    title: 'Como funciona',
    link: 'Pegue seu link de parceiro',
    linkLine: 'Na página Indicações, com sua carteira.',
    apply: 'Inscreva-se no seu painel',
    applyLine: 'Seu canal principal, seu país e como falar com você, assinados pela sua carteira. Sem transação.',
    agree: 'Assine o contrato',
    agreeLine: 'A RXN responde no seu painel. Depois de aceito, o painel conta os traders que contam.',
  },
  rules: {
    title: 'Regras para criadores',
    label: 'No X, todo post com seu link leva o selo Paid Partnership do próprio X.',
    euAu: 'No X, o programa não está aberto a criadores da União Europeia ou da Austrália. Os outros canais estão.',
    own: 'TikTok e YouTube Shorts: só vídeos seus, nunca clipes de outras pessoas.',
    honest: 'Nenhuma promessa de lucro, nada «garantido», nada «sem risco». Mostre as perdas tão às claras quanto os ganhos.',
    fake: 'Nada de seguidores, visualizações ou engajamento comprados, e nenhum sorteio próprio em nome da RXN.',
    self: 'Seus próprios trades, pelo seu link ou de carteiras suas, nunca contam.',
  },
  closed: {
    title: 'Onde não vale',
    line: 'O programa não está aberto a criadores que moram ou são residentes em:',
    ukraine: 'as regiões da Ucrânia ocupadas pela Rússia',
    law: 'A lista segue a nossa página',
    link: 'Jurisdições Restritas',
  },
  fine: 'A RXN pode encerrar um contrato cujas regras forem descumpridas. As regras do programa de parceiros valem para o seu link como para o de todo parceiro.',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
