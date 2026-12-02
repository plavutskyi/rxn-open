import type { Messages } from '../index.ts';

/** rxn.gg/creators : le programme créateurs — payé pour des traders, pas pour des publications ; candidature dans l’espace partenaire. « Paid Partnership » est le nom de l’étiquette de X, tel quel. */
const creatorProgram = {
  kicker: 'Programme créateurs',
  title: 'Payé pour des traders, pas pour des publications',
  description: 'Le programme créateurs de RXN : réalisez vos propres vidéos et publications sur le trading, et soyez payé pour chaque trader qui s’inscrit avec votre lien et trade sur 2 jours différents. Jamais pour une publication, une vue ou un j’aime.',
  lead: 'Réalisez vos propres vidéos, directs et publications sur le trading. RXN paie pour chaque trader qui s’inscrit avec votre lien et trade sur 2 jours différents.',
  apply: 'Candidater dans votre espace partenaire',
  applyLine: 'Ouvrez Parrainage, connectez-vous avec le wallet de votre lien partenaire et ouvrez « Programme créateurs ».',
  who: {
    title: 'Qui peut être créateur',
    own: 'Vous réalisez vos propres vidéos, directs, publications ou lettres d’information sur le trading, au moins une fois par mois.',
    age: 'Vous avez 18 ans ou plus et vivez là où RXN est proposé.',
    honest: 'L’honnêteté avec laquelle vous montrez le trading compte plus que le nombre d’abonnés : les pertes aussi clairement que les gains.',
  },
  get: {
    title: 'Ce que vous recevez',
    perTrader: 'Pour chaque trader qui s’inscrit avec votre lien et trade sur 2 jours différents : {amount} en USDC.',
    perTraderSoon: 'Pour chaque trader qui s’inscrit avec votre lien et trade sur 2 jours différents : un montant fixe en USDC, inscrit dans votre accord.',
    share: 'Votre lien reste un lien partenaire : la part partenaire des frais RXN payés par vos traders, {share} pendant {months} mois, comme pour tout partenaire.',
    never: 'Jamais pour une publication, une vue ou un j’aime. Versé en USDC sur les frais RXN, manuellement, une fois par mois, après vérification.',
  },
  steps: {
    title: 'Comment ça marche',
    link: 'Prenez votre lien partenaire',
    linkLine: 'Sur la page Parrainage, avec votre wallet.',
    apply: 'Candidatez dans votre espace',
    applyLine: 'Votre canal principal, votre pays et comment vous joindre, signés avec votre wallet. Aucune transaction.',
    agree: 'Signez l’accord',
    agreeLine: 'RXN répond dans votre espace. Une fois accepté, l’espace compte les traders qui comptent.',
  },
  rules: {
    title: 'Règles pour les créateurs',
    label: 'Sur X, chaque publication avec votre lien porte l’étiquette Paid Partnership de X.',
    euAu: 'Sur X, le programme n’est pas ouvert aux créateurs de l’Union européenne ou d’Australie. Les autres canaux le sont.',
    own: 'TikTok et YouTube Shorts : uniquement vos propres vidéos, jamais les extraits des autres.',
    honest: 'Aucune promesse de gains, rien de « garanti », rien de « sans risque ». Montrez les pertes aussi clairement que les gains.',
    fake: 'Pas d’abonnés, de vues ni d’engagement achetés, et pas de tirage au sort à vous au nom de RXN.',
    self: 'Vos propres trades, par votre lien ou depuis vos propres wallets, ne comptent jamais.',
  },
  closed: {
    title: 'Où il ne s’applique pas',
    line: 'Le programme n’est pas ouvert aux créateurs qui vivent ou résident dans les lieux suivants :',
    ukraine: 'les régions de l’Ukraine occupées par la Russie',
    law: 'La liste suit notre page',
    link: 'Juridictions restreintes',
  },
  fine: 'RXN peut mettre fin à un accord dont les règles ne sont pas respectées. Les règles du programme partenaire s’appliquent à votre lien comme à celui de tout partenaire.',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
