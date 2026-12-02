import type { Messages } from '../index.ts';

/** What each public page says of itself to a search and a preview, in Brazilian Portuguese. */
const meta = {
  home: {
    title: 'RXN — Terminal de futuros perpétuos na Hyperliquid, 24/7',
    description: 'Futuros perpétuos de ações, ouro, petróleo, câmbio e cripto 24 horas por dia em todos os mercados da Hyperliquid. Veja o custo total antes de clicar.',
    alt: 'RXN — Todos os mercados. Um terminal. NVDA num domingo. BTC às 3 da manhã. O terminal RXN em NVDA com a NYSE fechada: gráfico, livro de ofertas e boleta.',
  },
  trade: {
    title: 'Terminal RXN | Futuros perpétuos na Hyperliquid',
    description: 'Gráfico ao vivo, livro de ofertas, boleta e posições em todos os mercados da Hyperliquid: cripto, ações, índices, ouro, petróleo e câmbio. Abra sem carteira.',
    alt: 'Terminal RXN — futuros perpétuos em todos os mercados da Hyperliquid: cripto, ações, índices, pré-IPO, ouro, petróleo e câmbio. Abra sem carteira.',
    heading: 'Terminal RXN: futuros perpétuos em todos os mercados da Hyperliquid',
  },
  docs: {
    title: 'Documentação RXN | Chave, taxas, Guard e depósitos',
    description: 'Como a RXN funciona: a chave que opera e não saca, as taxas, o endereço do builder, o Guard, depósitos, agentes e os riscos dos futuros perpétuos.',
    alt: 'Documentação RXN — como a RXN funciona: a chave, as taxas, o Guard, os depósitos e os riscos dos futuros perpétuos.',
  },
  points: {
    title: 'Pontos RXN | Ranking da Temporada 1',
    description: 'Pontos RXN da Temporada 1: seus pontos, sua posição e as carteiras do topo, pela taxa de builder paga na RXN. Pontos não têm valor em dinheiro.',
    alt: 'Pontos RXN — Temporada 1: pontos pela taxa de builder paga na RXN, sua posição e as carteiras do topo, 12 semanas. Pontos não têm valor em dinheiro.',
  },
  leaderboard: {
    title: 'Ranking RXN | Top traders por volume e PnL',
    description: 'Os melhores traders da RXN na Temporada 1 por volume e PnL — na semana, nas últimas quatro semanas e na temporada — com dados públicos da Hyperliquid.',
    alt: 'Ranking RXN — os melhores traders da RXN na Temporada 1 por volume e PnL: esta semana, as últimas quatro semanas e a temporada.',
  },
  referrals: {
    title: 'Indicações RXN | 25% da taxa da RXN, toda segunda-feira',
    description: 'Compartilhe seu link de indicação da RXN e receba 25% da taxa da RXN que seus traders pagam, por 12 meses desde o primeiro trade. Pago toda segunda em USDC.',
    alt: 'Indicações RXN — compartilhe seu link e receba 25% da taxa da RXN que seus traders pagam, por 12 meses desde o primeiro trade, toda segunda-feira em USDC.',
  },
  portfolio: {
    title: 'Portfólio RXN | Sua conta da Hyperliquid em uma página',
    description: 'Valor da conta e PnL no tempo, saldos, posições, ordens abertas, histórico de trades, financiamento e depósitos da sua conta na Hyperliquid. Só leitura.',
    alt: 'Portfólio RXN — sua conta da Hyperliquid em uma página: valor e PnL no tempo, saldos, posições, ordens e histórico. Só leitura.',
  },
  markets: {
    title: 'Mercados RXN | Todos os perpétuos da Hyperliquid, ao vivo',
    description: 'Preço ao vivo, variação 24h, volume, contratos em aberto e financiamento de todos os perpétuos da Hyperliquid: cripto, ações, índices, commodities e câmbio.',
  },
  agents: {
    title: 'Agentes RXN | Escolha um agente. Ele opera por você.',
    description: 'Agentes de IA criados por traders, ranqueados por execuções reais na Hyperliquid. Rode um com seu orçamento. Criadores recebem 30%, com ganho ou com perda.',
    alt: 'Agentes RXN — escolha um agente e ele opera por você na sua própria conta da Hyperliquid. Ranqueados por execuções reais; criadores recebem 30% da taxa da RXN, com ganho ou com perda.',
  },
  apps: {
    title: 'Baixe a RXN | App web, Windows, Android e Telegram',
    description: 'Instale a RXN como app web em qualquer celular ou computador. Os apps para Windows e Android e o bot do Telegram terão botão de download aqui ao serem lançados.',
    alt: 'Baixe a RXN — o app web já se instala pelo navegador; os apps para Windows e Android e o bot do Telegram vêm em seguida.',
  },
} satisfies Messages['meta'];

export default meta;
