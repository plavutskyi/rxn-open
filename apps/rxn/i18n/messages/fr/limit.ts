import type { Messages } from '../index.ts';

/**
 * Mots de la limite quotidienne du compte : une seule limite par jour pour tout le compte — la perte maximale, le
 * volume maximal et le levier maximal —, gardée sur cet appareil et vérifiée avant chaque ordre qui ouvre, depuis le
 * ticket, un algorithme, le grid ou un agent. Une limite qui retient, jamais une promesse : aucun mot ici ne dit qu’elle
 * protège de toute perte (un gap peut coûter plus) ni qu’elle s’applique hors de RXN.
 */
const limit = {
  title: 'Limite quotidienne',
  off: 'Désactivée',
  set: 'Fixer',
  edit: 'Modifier',
  reading: 'Lecture des trades du jour…',
  unread: 'Trades du jour pas encore lus : les ordres d’ouverture attendent',
  left: {
    loss: 'Encore {usd} de perte possible aujourd’hui',
    volume: 'Encore {usd} de volume possible aujourd’hui',
    leverage: 'jusqu’à {x}',
  },
  part: {
    loss: 'perdre au plus {usd} par jour',
    volume: 'trader au plus {usd} par jour',
  },
  reached: {
    title: 'Limite quotidienne atteinte',
    loss: 'Le résultat du jour est de {result}. Votre limite est une perte de {limit}.',
    volume: 'Votre volume du jour est de {volume}. Votre limite est de {limit}.',
    tomorrow: 'À minuit, à votre heure locale, une nouvelle journée commence et les ordres s’ouvrent de nouveau. D’ici là, clôturer, annuler et Panique fonctionnent toujours.',
    resting: 'Les ordres déjà placés et les TWAP en cours ne sont pas annulés : annulez-les vous-même si vous le souhaitez.',
  },
  refused: {
    DAY_LOSS: 'Limite quotidienne atteinte : la perte du jour a atteint votre limite. Rien de nouveau ne s’ouvre avant minuit ; vous pouvez toujours clôturer.',
    DAY_VOLUME: 'Limite quotidienne atteinte : le volume du jour a atteint votre limite. Rien de nouveau ne s’ouvre avant minuit ; vous pouvez toujours clôturer.',
    DAY_VOLUME_ORDER: 'Avec cet ordre, le volume du jour dépasserait votre limite quotidienne. Un ordre plus petit peut encore passer.',
    DAY_LEVERAGE: 'Votre limite quotidienne n’autorise pas un levier aussi élevé. Baissez le levier pour ouvrir.',
    DAY_UNREAD: 'Impossible de lire les trades du jour : votre limite quotidienne ne peut pas être vérifiée. Réessayez dans un instant.',
  },
  form: {
    title: 'Limite quotidienne de ce compte',
    lead: 'Une seule limite pour tout ce que RXN envoie depuis cet appareil : le ticket, les algorithmes, le grid et votre agent.',
    loss: 'Perte maximale par jour, $',
    volume: 'Volume maximal par jour, $',
    leverage: 'Levier maximal, ×',
    empty: 'Aucune limite',
    counts: 'Compte les trades clôturés, les frais et le funding depuis minuit sur cet appareil. Une position ouverte compte une fois clôturée.',
    only: 'Elle s’applique aux ordres envoyés via RXN, pas à l’app d’Hyperliquid elle-même.',
    later: 'Une limite plus stricte s’applique tout de suite ; une plus souple, ou aucune, dès demain.',
    waiting: 'Dès demain : {parts}',
    none: 'aucune limite',
    agent: 'Pour votre agent (MCP), ajoutez à sa configuration :',
    copy: 'Copier',
    copied: 'Copié',
    save: 'Enregistrer',
    cancel: 'Annuler',
    turnOff: 'Désactiver',
  },
} satisfies Messages['limit'];

export default limit;
