import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Desconto de indicação da Hyperliquid',
    title: 'O desconto de indicação próprio da Hyperliquid',
    line: 'Defina o código {code} para entrar no programa de indicação da Hyperliquid: pelas condições dela, {discount} a menos na taxa de negociação própria da exchange nos seus primeiros {upTo} de volume. A taxa da RXN continua igual.',
    sees: 'Sua carteira não vai abrir: quem assina é a chave de trading que você aprovou neste navegador, como assina as suas ordens. Ela só pode definir este código, nenhum outro.',
    whatLabel: 'O que definir o código faz',
    what: 'Este é o programa de indicação da Hyperliquid, não da RXN. Uma ação da Hyperliquid define o código {code} na sua conta. A maioria das carteiras não consegue assinar esse tipo de ação da Hyperliquid, então quem assina é a chave de trading que você aprovou neste navegador: só com o código {code} e só quando você aperta o botão. Não movimenta dinheiro e não pode ser alterada depois. Quais ordens o desconto cobre é regra da Hyperliquid, não da RXN; pelas condições dela, a Hyperliquid repassa uma parte da própria taxa ao dono do código, a RXN. A taxa da RXN em cada ordem não muda.',
    set: 'Definir código',
    later: 'Agora não',
    busy: 'Definindo o código…',
    done: 'Código {code} definido na sua conta da Hyperliquid.',
    errors: {
      KEY: 'A chave de trading deste navegador não assinou. Nada mudou: ative o trading e tente de novo.',
      REFUSED: 'A Hyperliquid recusou: {detail}',
      SILENT: 'A Hyperliquid não respondeu. Tente de novo em um minuto.',
    },
  },
  fund: {
    title: 'Fundo de prêmios',
    line: 'Uma parte da taxa própria da Hyperliquid nas operações de {traders, plural, one {# trader} many {# traders} other {# traders}} que definiram o código {code}, do programa de indicação da Hyperliquid. A taxa da RXN não está nele.',
    in: 'Entrou',
    paid: 'Pago',
    left: 'Restante',
    atLeast: 'pelo menos {amount}',
    fine: 'Lido da Hyperliquid a cada poucos minutos. Cada pagamento é uma transferência feita pela RXN, e cada um fica listado.',
    pageFine: 'As recompensas acima saem da própria taxa da RXN; o fundo de prêmios sai de uma parte da taxa própria da Hyperliquid, pelo programa de indicação dela. Nada aqui é promessa de lucro.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
