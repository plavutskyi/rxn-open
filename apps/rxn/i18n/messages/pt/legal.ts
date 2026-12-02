import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: 'Legal',
  titles: { legal: 'Legal', terms: 'Termos de Uso', privacy: 'Política de Privacidade', risk: 'Divulgação de Riscos', cookies: 'Política de Cookies', restricted: 'Jurisdições Restritas', disclaimer: 'Aviso Legal', contact: 'Contato' },
  desc: {
    legal: 'Os termos do rxn.gg, como ele trata seus dados, os riscos de operar por ele e como falar com a equipe.',
    terms: 'Os termos de uso do rxn.gg, uma interface sem custódia para a Hyperliquid e outros mercados. Seus fundos ficam na sua própria conta.',
    privacy: 'O que o rxn.gg coleta e o que não coleta: nenhuma análise de terceiros, contagem de visitas sem cookies, endereços de carteira públicos.',
    risk: 'Os riscos de perpétuos, alavancagem, liquidação, funding, mercados HIP-3, previsões, pontes, agentes e contratos inteligentes.',
    cookies: 'Os poucos cookies e o armazenamento do navegador que o rxn.gg usa, para que serve cada um e como apagá-los.',
    restricted: 'Onde o rxn.gg não pode ser usado: regiões sancionadas e jurisdições restritas pela Hyperliquid e outros mercados.',
    disclaimer: 'Nada no rxn.gg é recomendação financeira, de investimento, jurídica ou tributária. Leia antes de confiar no que ele mostra.',
    contact: 'Fale com a equipe RXN: e-mail, Telegram e X — suporte, parceiros, imprensa, segurança e pedidos de privacidade.',
  },
  hubLead: 'Os termos do rxn.gg, como ele trata seus dados, os riscos do que ele permite fazer e como falar com a gente.',
  contents: 'Conteúdo',
  points: 'Pontos principais',
  updated: 'Atualizado em {date}',
  translated: 'Tradução para conveniência. A versão em inglês é a que vale: <en>ler em inglês</en>.',
  englishOnly: 'Este documento está em inglês, sua versão vinculante. <en>Abrir a página em inglês</en>.',
  others: 'Outros documentos',
  email: 'E-mail',
} satisfies Messages['legal'];

export default legal;
