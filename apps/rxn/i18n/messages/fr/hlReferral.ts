import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Remise de parrainage Hyperliquid',
    title: 'La remise de parrainage propre à Hyperliquid',
    line: 'Attribuez le code {code} pour rejoindre le programme de parrainage d’Hyperliquid : selon ses conditions, {discount} de moins sur les frais de trading propres de la plateforme sur vos premiers {upTo} de volume. Les frais de RXN restent les mêmes.',
    sees: 'Votre portefeuille ne s’ouvrira pas : c’est la clé de trading approuvée dans ce navigateur qui signe, comme elle signe vos ordres. Elle ne peut attribuer que ce code, aucun autre.',
    whatLabel: 'Ce que fait l’attribution du code',
    what: 'C’est le programme de parrainage d’Hyperliquid, pas celui de RXN. Une action Hyperliquid attribue le code {code} à votre compte. La plupart des portefeuilles ne peuvent pas signer ce type d’action Hyperliquid, c’est donc la clé de trading approuvée dans ce navigateur qui la signe : uniquement avec le code {code}, et uniquement quand vous appuyez sur le bouton. Elle ne déplace aucun fonds et ne peut pas être modifiée ensuite. Les ordres couverts par la remise relèvent des règles d’Hyperliquid, pas de RXN ; selon ses conditions, Hyperliquid reverse une partie de ses propres frais au propriétaire du code, RXN. Les frais de RXN sur chaque ordre ne changent pas.',
    set: 'Attribuer le code',
    later: 'Pas maintenant',
    busy: 'Attribution du code…',
    done: 'Code {code} attribué à votre compte Hyperliquid.',
    errors: {
      KEY: 'La clé de trading de ce navigateur n’a pas signé. Rien n’a changé : activez le trading, puis réessayez.',
      REFUSED: 'Hyperliquid a refusé : {detail}',
      SILENT: 'Hyperliquid n’a pas répondu. Réessayez dans une minute.',
    },
  },
  fund: {
    title: 'Fonds de prix',
    line: 'Une partie des frais propres d’Hyperliquid sur les trades de {traders, plural, one {# trader} many {# traders} other {# traders}} ayant attribué le code {code}, issue du programme de parrainage d’Hyperliquid. Les frais de RXN n’en font pas partie.',
    in: 'Entré',
    paid: 'Versé',
    left: 'Restant',
    atLeast: 'au moins {amount}',
    fine: 'Lu depuis Hyperliquid toutes les quelques minutes. Chaque versement est un transfert effectué par RXN, et chacun figure dans la liste.',
    pageFine: 'Les récompenses ci-dessus viennent des propres frais de RXN ; le fonds de prix vient d’une partie des frais propres d’Hyperliquid, par son programme de parrainage. Rien ici n’est une promesse de gain.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
