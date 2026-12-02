import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Portuguese: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Não enviada: as partes da taxa da RXN para {who} somam {total}%, acima do teto de {limit}% definido neste site. Enviada sem elas, essas partes se perderiam sem ninguém ver. Fechar a posição e vender o que você tem continua funcionando.',
    whole: 'Não enviada: as partes da taxa da RXN para {who} somam {total}%, mais que a taxa inteira. Enviada sem elas, essas partes se perderiam sem ninguém ver. Fechar a posição e vender o que você tem continua funcionando.',
    split: 'As ordens que fecham foram enviadas, sem as partes; as que abrem ficaram retidas. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'o autor',
    agent: 'o criador do agente',
    partner: 'o parceiro',
    order: 'esta ordem',
    two: '{a} e {b}',
    three: '{a}, {b} e {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
