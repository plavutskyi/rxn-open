import type { Messages } from '../index.ts';

/**
 * Textes du garde-fou en français ; l’original est `en/safety.ts`. Une limite retient, elle ne promet rien.
 */
const safety = {
  group: 'Garde-fou',
  strict: {
    label: 'Mode strict',
    hint: 'Une limite franchie bloque un nouveau trade',
  },
  trades: {
    label: 'Trades par jour',
    hint: 'Nouveaux trades au plus depuis minuit',
    empty: 'Sans limite',
  },
  streak: {
    label: 'Pertes d’affilée',
    hint: 'Puis une pause sans nouveau trade',
    off: 'Non',
    pause: 'Mise en pause',
    hours: '{h} h',
  },
  honest: 'Une limite ne plafonne pas la perte elle-même : le glissement et une liquidation peuvent prendre plus que le stop. Elle ne retient que les ordres envoyés via RXN.',
  warns: 'Toujours signalé : un trade plus gros après une perte, et renforcer une position perdante.',
  glance: {
    strict: 'strict',
    trades: '{n, plural, one {# trade} many {# trades} other {# trades}} par jour',
    streak: 'pause après {n, plural, one {# perte} many {# pertes} other {# pertes}}',
  },
  find: {
    RISK_OVER: 'Risque {risk} : plus que vos {limit} par trade',
    RISK_OVER_MARGIN: 'Sans stop : {risk} de marge en jeu, plus que vos {limit} par trade',
    RISK_OVER_ACCOUNT: 'Sans stop : tout le compte en jeu ; votre limite est de {limit} par trade',
    TRADES_DAY: 'Trades aujourd’hui : {n} sur {limit} ; nouveaux dès {when}',
    LOSS_STREAK: '{n, plural, one {# perte} many {# pertes} other {# pertes}} d’affilée : pause jusqu’à {when}',
    SIZE_UP: 'Plus gros que le trade qui vient de perdre : {usd} contre {last}',
    ADD_TO_LOSER: 'Vous renforcez un {side, select, long {long} other {short}} perdant : {usd} en ce moment',
    UNREAD: 'Lecture des trades du jour…',
    UNREAD_POSITION: 'Lecture de la position…',
    UNREAD_PRICE: 'Calcul du prix de l’ordre…',
  },
  held: 'Mode strict : {say}. Fermer reste possible.',
  open: 'Mes règles',
  // The journal's «Make it a rule»: the period's longest run of losing trades, and the press that makes a pause of it.
  journal: {
    say: 'Plus longue série de pertes : {n, plural, one {# trade} many {# trades} other {# trades}} d’affilée, {usd}',
    make: 'En faire une règle',
  },
} satisfies Messages['safety'];

export default safety;
