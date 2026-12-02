import type { Messages } from '../index.ts';

const meta = {
  home: {
    title: 'RXN — Terminal pro Hyperliquid : contrats perpétuels 24/7',
    description: 'Contrats perpétuels sur actions, or, pétrole, forex et crypto, 24 h/24 sur tout Hyperliquid. Voyez le coût total avant de cliquer. Vos fonds restent à vous.',
    alt: 'RXN — Tous les marchés. Un seul terminal. NVDA un dimanche. BTC à 3 h du matin. Le terminal RXN sur NVDA pendant que le NYSE est fermé : graphique, carnet d’ordres et ticket.',
  },
  trade: {
    title: 'Terminal RXN | Contrats perpétuels sur Hyperliquid',
    description: 'Graphique en direct, carnet d’ordres, ticket et positions sur tout Hyperliquid : crypto, actions, indices, or, pétrole et forex. Ouvrez-le sans wallet.',
    alt: 'Terminal RXN — contrats perpétuels sur tous les marchés Hyperliquid : crypto, actions, indices, pré-IPO, or, pétrole et forex. Ouvrez-le sans wallet.',
    heading: 'Terminal RXN : contrats perpétuels sur tous les marchés Hyperliquid',
  },
  docs: {
    title: 'Documentation RXN | Clé, frais, Guard et dépôts',
    description: 'Comment fonctionne RXN : la clé qui trade sans pouvoir retirer, les frais, l’adresse de builder, Guard, les dépôts, les agents et les risques des perpétuels.',
    alt: 'Documentation RXN — comment fonctionne RXN : la clé, les frais, Guard, les dépôts et les risques des contrats perpétuels.',
  },
  points: {
    title: 'Points RXN | Saison 1 : vos points et votre rang',
    description: 'Saison 1 de RXN : vos points, votre rang et les meilleurs wallets, selon les frais de builder payés sur RXN. Les points n’ont aucune valeur monétaire.',
    alt: 'Points RXN — Saison 1 : des points selon les frais de builder payés sur RXN, votre rang et les meilleurs wallets, 12 semaines. Les points n’ont aucune valeur monétaire.',
  },
  leaderboard: {
    title: 'Classement RXN | Meilleurs traders par volume et PnL',
    description: 'Les meilleurs traders RXN de la Saison 1 par volume et PnL — cette semaine, sur quatre semaines et sur la saison — d’après les données publiques d’Hyperliquid.',
    alt: 'Classement RXN — les meilleurs traders RXN de la Saison 1 par volume et PnL : cette semaine, les quatre dernières semaines et la saison.',
  },
  referrals: {
    title: 'Parrainage RXN | 25% des frais RXN, versés chaque lundi',
    description: 'Partagez votre lien de parrainage et touchez 25% des frais RXN payés par vos filleuls, pendant 12 mois après leur premier trade, versés chaque lundi en USDC.',
    alt: 'Parrainage RXN — partagez votre lien et gagnez 25% des frais RXN payés par vos filleuls, pendant 12 mois après leur premier trade, versés chaque lundi en USDC.',
  },
  portfolio: {
    title: 'Portefeuille RXN | Votre compte Hyperliquid en une page',
    description: 'Valeur du compte et PnL dans le temps, soldes, positions, ordres ouverts, historique des trades, funding et dépôts de votre compte Hyperliquid. Lecture seule.',
    alt: 'Portefeuille RXN — votre compte Hyperliquid en une page : valeur et PnL dans le temps, soldes, positions, ordres et historique. Lecture seule.',
  },
  markets: {
    title: 'Marchés RXN | Tous les perpétuels Hyperliquid en direct',
    description: 'Prix en direct, variation 24 h, volume, intérêt ouvert et funding de chaque perpétuel Hyperliquid : crypto, actions, indices, matières premières et forex.',
  },
  agents: {
    title: 'Agents RXN | Choisissez un agent. Il trade pour vous.',
    description: 'Des agents de trading IA créés par des traders, classés selon leurs exécutions réelles sur Hyperliquid. Lancez-en un sur votre compte, avec votre budget.',
    alt: 'Agents RXN — choisissez un agent et il trade pour vous sur votre propre compte Hyperliquid. Classés selon les exécutions réelles ; les créateurs touchent 30% des frais RXN, en gain comme en perte.',
  },
  apps: {
    title: 'Obtenir RXN | App web, Windows, Android et Telegram',
    description: 'Installez RXN comme app web sur n’importe quel téléphone ou ordinateur. Les apps Windows et Android et le bot Telegram auront ici leur bouton dès leur sortie.',
    alt: 'Obtenir RXN — l’app web s’installe dès aujourd’hui depuis votre navigateur ; les apps Windows et Android et le bot Telegram arrivent ensuite.',
  },
} satisfies Messages['meta'];

export default meta;
