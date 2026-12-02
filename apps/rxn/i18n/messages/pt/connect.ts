import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect: conectar o seu próprio agente. Chave de agente, limites, aprovar, revogar — com as palavras do glossário. */
const connect = {
  metaTitle: 'Conecte o seu próprio agente à Hyperliquid | RXN',
  metaDescription: 'Conecte o seu próprio agente de IA à sua conta da Hyperliquid. A chave dele fica no seu computador e nunca pode sacar; você define o máximo que ele pode perder, os mercados, a alavancagem e os dias, e o programa do agente respeita isso. Remova a chave dele na Hyperliquid quando quiser.',
  eyebrow: 'Agentes',
  title: 'Conecte o seu agente',
  sub: 'O seu agente opera na sua conta da Hyperliquid; o programa dele respeita os limites que você assina. A chave fica no seu computador e nunca pode sacar.',

  agent: {
    title: 'O seu agente',
    lead: 'O seu agente cria a chave no próprio computador e imprime um link para esta página. Só o endereço da chave chega aqui.',
    label: 'Endereço da chave do agente',
    placeholder: '0x… impresso pelo seu agente',
    use: 'Usar este endereço',
    change: 'Trocar',
    empty: 'Cole o endereço que o seu agente imprimiu.',
    key: 'Isso é uma chave privada: nunca a cole em lugar nenhum. Aqui vai só o endereço: 0x e 40 caracteres. Crie uma chave nova para o seu agente.',
    keyInLink: 'Este link trazia uma chave privada. Considere essa chave exposta: crie uma nova para o seu agente.',
    bad: 'Isso não é um endereço: 0x e 40 caracteres.',
    self: 'Esse é o endereço da sua própria carteira. O seu agente precisa de uma chave própria.',
    check: 'Confira os últimos {n} caracteres com o que o seu terminal imprimiu:',
    mine: 'Esta chave foi criada por mim, no meu próprio computador',
    warn: 'Quem respeita os limites é o programa do seu agente, não a Hyperliquid. Quem tiver uma chave que você aprovar pode operar esta conta sem eles: nunca aprove um endereço que alguém te enviou.',
    network: 'Este link é para {network}; este site opera na {here}. Crie o link de novo para {here}.',
  },

  wallet: {
    title: 'A sua carteira',
    lead: 'A carteira da conta da Hyperliquid em que o seu agente vai operar.',
  },

  approve: {
    title: 'Aprove a chave',
    lead: 'Na página API da Hyperliquid: cole o endereço, dê a ela qualquer nome menos RXN (por exemplo, Claude) e autorize. A sua carteira assina uma vez.',
    open: 'Abrir a Hyperliquid',
    copy: 'Copiar endereço',
    copied: 'Copiado',
    waiting: 'Aguardando a Hyperliquid mostrá-la…',
    check: 'Verificar de novo',
    done: 'Aprovada como “{name}” até {until}.',
    doneUnnamed: 'Aprovada sem nome até {until}.',
    doneNoEnd: 'Aprovada como “{name}”.',
    slots: 'Chaves com nome na sua conta: {n} de {max}.',
    full: 'As {max} chaves com nome estão ocupadas. Na Hyperliquid, dê a esta chave o nome da que ela substitui, ou remova uma abaixo primeiro.',
    rxnName: 'Esta chave está aprovada com o nome RXN, o da chave do próprio terminal. Ela já substituiu a chave do terminal, e ativar o trading lá a substituiria. Na Hyperliquid, aprove-a de novo com outro nome.',
  },

  limits: {
    title: 'Os limites dele',
    loss: 'Perda máxima',
    other: 'Outro',
    lossBad: 'De {min} a {max}.',
    markets: 'Mercados',
    marketsHint: 'Até {max}. Os perpétuos da própria Hyperliquid.',
    leverage: 'Alavancagem máxima',
    days: 'Por',
    daysN: '{n, plural, one {# dia} many {# dias} other {# dias}}',
    summary: 'No máximo {loss} de perda — mais num gap ou numa queda. Até {held} em posição, alavancagem até {lev}×, em {markets}, até {until}.',
    sign: 'Assinar os limites',
    busy: 'Aguardando a sua carteira…',
    fine: 'A sua carteira assina palavras: nada se move, nada custa.',
    needsApproval: 'Aprove a chave primeiro: os limites terminam com a aprovação dela.',
    fromLink: 'Limites preenchidos pelo link — confira cada um antes de assinar.',
    refused: 'Não veio do link, porque essa opção não existe aqui: {what, select, loss {perda máxima} leverage {alavancagem máxima} markets {mercados} other {duração}}. No lugar: {value}.',
  },

  errors: {
    DECLINED: 'Você recusou na sua carteira.',
    ACCOUNT: 'Outra conta está aberta na sua carteira. Troque para {account}.',
    CONTRACT_SIGNER: 'Esta carteira assina como um contrato, e um agente não aceitaria. Assine com a carteira da própria conta.',
    WALLET: 'A sua carteira não respondeu. Tente de novo.',
    RULES: 'Estes limites não podem ser assinados. Confira e tente de novo.',
    READ: 'A Hyperliquid não respondeu. Tentando de novo…',
  },

  done: {
    title: 'Entregue ao seu agente',
    lead: 'Assinado. Cole isto onde o seu agente roda: ele confere a assinatura e salva.',
    command: 'Com o servidor MCP da RXN',
    code: 'O código',
    copy: 'Copiar',
    copied: 'Copiado',
    download: 'Baixar {file}',
    file: 'Ou coloque o arquivo em ~/.rxn/mandate.json no computador do seu agente.',
    again: 'Assinar outros limites',
  },

  list: {
    title: 'Chaves da sua conta',
    lead: 'Todas as chaves que podem operar para esta conta. Nenhuma pode sacar.',
    empty: 'Ainda não há chaves.',
    connectFirst: 'Conecte a sua carteira para vê-las.',
    unnamed: 'Sem nome',
    mine: 'Este agente',
    rxn: 'RXN num navegador',
    until: 'até {date}',
    noEnd: 'sem data de fim',
    revoke: 'Remover na Hyperliquid',
    revokeHow: 'Remova-a na página API da Hyperliquid: o endereço já foi copiado. A sua carteira assina uma vez; esta lista se atualiza sozinha.',
    rxnOff: 'Desative-a no terminal.',
  },
} satisfies Messages['connect'];

export default connect;
