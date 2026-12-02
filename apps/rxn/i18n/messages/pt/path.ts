import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Trilha no simulado',
  of: '{n} de {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Passo {n} de {total}: {title}',
  close: 'Fechar a trilha no simulado de vez',
  fold: 'Recolher a trilha no simulado',
  folded: 'Trilha no simulado',
  skip: 'Pular',
  done: 'feito',
  skipped: 'pulado',
  steps: {
    trade: 'Operação',
    stop: 'Stop',
    exit: 'Saída',
    plan: 'Plano',
    bot: 'Bot',
  },
  trade: {
    title: 'Sua primeira operação',
    do: 'Escolha um valor e depois Long ou Short.',
    why: 'Antes do toque, o ticket mostra o máximo que você pode perder e quanto paga.',
    go: 'Abrir o ticket',
    glow: 'Leia antes de tocar',
  },
  stop: {
    title: 'Não deixe a perda crescer',
    do: 'Coloque um stop na sua posição.',
    why: 'Limita a perda perto do seu preço; num mercado rápido pode executar um pouco pior.',
    at: 'Sua posição fecha em {price}.',
    none: 'Abra uma operação primeiro: passo 1.',
    go: 'Colocar o stop',
    change: 'Mudar o stop',
    glow: 'Seu stop',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Sua posição',
  },
  exit: {
    title: 'Como sair',
    do: 'Feche metade e depois o resto, na sua posição.',
    why: 'Fechar metade fixa parte do resultado; o resto continua aberto.',
    go: 'Abrir minha posição',
    glow: 'Fechar metade ou tudo',
  },
  plan: {
    title: 'Seu próprio plano',
    do: 'Três linhas antes da próxima operação.',
    why: 'Decida onde você está errado antes que o mercado teste.',
    lights: 'Movimento do preço',
    lightsAbout: 'Para onde o preço foi em 1 hora, 4 horas e um dia. O que ele fez, não uma previsão.',
    frame: '{frame, select, 1h {1 h} 4h {4 h} other {1 d}}',
    way: '{way, select, up {de alta} down {de baixa} flat {lateral} other {não lida}}',
    side: 'Lado',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Por que entro',
    whys: {
      trend: 'Tendência',
      level: 'Nível',
      news: 'Notícia',
      other: 'Outro',
    },
    wrong: 'Onde estou errado',
    take: 'Onde realizo',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Aqui o Guard fecha a mercado; um salto pode passá-lo.',
    keep: 'Salvar o plano',
    kept: 'Plano salvo. O stop e o take estão na sua posição.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Plano salvo. O stop está na sua posição.',
    keptNoPosition: 'Plano salvo. Sua próxima operação pode usá-lo.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Este navegador não salvou o plano: ele vale só para esta visita.',
    notKeptOnPosition: 'O stop e o take estão na sua posição, mas este navegador não salvou o plano.',
    notKeptOnPositionStop: 'O stop está na sua posição, mas este navegador não salvou o plano.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Os preços foram ajustados ao passo do mercado. Confira e toque de novo.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Próximo',
    change: 'Alterar',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Se o stop for atingido, a posição perde cerca de {usd}, com as taxas.',
    lossShare: 'Se o stop for atingido, uma operação perde cerca de {pct} do tamanho, com as taxas.',
    problems: {
      price: 'Aguardando o preço…',
      wrong: 'Num long, o stop fica abaixo do preço; num short, acima.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'O Guard fecha a posição antes deste stop. Ponha o stop mais perto do preço.',
      take: 'Num long, o take fica acima do preço; num short, abaixo.',
    },
  },
  bot: {
    title: 'Entregue a um bot',
    do: 'Inicie um bot no simulado.',
    doPlanTake: 'Uma frase passa seu plano, com stop e take, para um bot no simulado.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Uma frase passa seu plano, com stop, para um bot no simulado.',
    why: 'Os bots rodam com o RXN aberto, primeiro no papel.',
    sentence: 'Bot de uma frase',
    grid: 'Grid no ticket',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Abrir Bots',
    say: '{side} {coin}, stop em {wrong}',
    sayTake: '{side} {coin}, stop em {wrong}, take em {take}',
    sayTrend: '{side} {coin} quando a tendência concordar, stop em {wrong}',
    sayTrendTake: '{side} {coin} quando a tendência concordar, stop em {wrong}, take em {take}',
    glow: 'Bots no simulado',
  },
  end: {
    title: 'Cinco de cinco',
    line: 'Pronto para dinheiro real? Conecte uma carteira. Sua conta simulada continua.',
    wallet: 'Conectar carteira',
    learn: 'Como funciona uma carteira',
    finish: 'Concluir',
  },
  offer: {
    title: 'Novo em futuros?',
    line: 'Cinco passos curtos no simulado, com {amount} de dinheiro de teste.',
    go: 'Começar no simulado',
    close: 'Agora não',
  },
} satisfies Messages['path'];

export default path;
