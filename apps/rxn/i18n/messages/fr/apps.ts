import type { Messages } from '../index.ts';

const apps = {
  title: 'Obtenir RXN',
  sub: 'Le même terminal et le même compte sur chaque écran où vous tradez.',
  ready: 'Disponible',
  web: {
    title: 'Raccourci sur mobile ou Mac',
    line: 'Sans téléchargement : ajoute une icône rxn.gg sur l’écran d’accueil iPhone, iPad, Android ou le Dock Mac pour l’ouvrir dans sa propre fenêtre.',
  },
  ships: {
    desktop: {
      line: 'Le terminal dans sa propre fenêtre, sur tous vos écrans. Votre wallet signe toujours dans votre navigateur. Pas encore signée : Windows peut vous demander de confirmer.',
      action: 'Télécharger pour Windows',
    },
    android: {
      line: "Disponible sur la boutique Solana Seeker — application native RXN plein écran pour Solana Seeker et Android.",
      action: 'Télécharger pour Android',
    },
    bot: {
      line: 'Alertes de prix, de funding et de liquidation, vos positions avec la commande /status, et des liens de trade qui s’ouvrent dans RXN.',
      action: 'Ouvrir dans Telegram',
      actionNamed: 'Ouvrir {bot}',
    },
  },
  more: 'Vous tradez avec un agent IA ? <docs>Les agents dans la documentation</docs> · ou simplement <terminal>ouvrez le terminal</terminal>',
  install: {
    go: 'Ajouter le raccourci',
    installed: 'Installée sur cet appareil. Ouvrez RXN depuis votre écran d’accueil ou votre liste d’apps.',
    share: 'Touchez <icon></icon> <b>Partager</b>, puis <b>Sur l’écran d’accueil</b>.',
    elsewhere: 'Chrome et Edge : Installer, dans la barre d’adresse ou le menu. Safari sur Mac : Fichier → Ajouter au Dock.',
    apple: 'Sur iPhone ou iPad : « Partager », puis « Sur l’écran d’accueil ».',
  },
} satisfies Messages['apps'];

export default apps;
