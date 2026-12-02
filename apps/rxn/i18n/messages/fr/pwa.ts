import type { Messages } from '../index.ts';

const pwa = {
  install: {
    go: 'Installer RXN',
    share: 'Touchez <icon></icon> « Partager », puis « Sur l’écran d’accueil ».',
  },
  alerts: {
    on: 'Alertes',
    blocked: 'Alertes bloquées',
    allow: 'Autorisez les notifications de ce site dans les réglages du navigateur.',
    full: 'Plus de place pour les alertes avec RXN fermé pour le moment. Tant que RXN est ouvert, elles arrivent.',
    account: 'Ce compte a déjà le maximum d’appareils depuis ce réseau pour les alertes avec RXN fermé. Tant que RXN est ouvert ici, elles arrivent.',
    busy: 'Trop de nouveaux appareils depuis ce réseau aujourd’hui. Tant que RXN est ouvert, les alertes arrivent.',
  },
  bell: {
    title: 'Alertes de prix · {coin}',
    field: 'Prix d’alerte pour {coin}',
    add: 'Ajouter',
    none: 'Aucune alerte sur {coin} pour l’instant. Saisissez un prix : une alerte sonnera dès que le marché le franchira.',
    side: '{op, select, above {Au-dessus} other {En dessous}}',
    remove: 'Supprimer l’alerte {op, select, above {au-dessus de} other {en dessous de}} {price}',
  },
  window: {
    full: 'Plein écran',
    exitFull: 'Quitter le plein écran',
    close: 'Fermer',
    openWindows: 'Blocs ouverts',
    goOut: 'Ouvrir sur un autre écran',
    backToDesk: 'Retour à l’espace de travail',
    confirmInWallet: 'Confirmez dans votre wallet',
    outTray: 'Blocs sur un autre écran',
    bringBack: 'Ramener {title}',
    loading: 'Chargement',
    snap: 'Ancrer ici',
  },
  offline: {
    title: 'Pas de connexion',
    retry: 'Réessayer',
  },
  desktop: {
    title: 'RXN pour ordinateur',
    soon: 'Le trading arrive bientôt',
  },
  wayBack: {
    label: 'Quitter cette page',
    terminal: 'Ouvrir le terminal',
    download: 'Télécharger RXN pour Windows',
    home: 'Accueil',
  },
  aggCheck: {
    wait: 'Un instant : AGG demande une vérification rapide pendant que beaucoup de monde se connecte.',
    wrongWay: 'Ouvrez ceci depuis le ticket des prédictions sur RXN.',
    done: 'C’est fait. Retour au ticket.',
    failed: 'La vérification n’a pas chargé. Fermez cette fenêtre et réessayez.',
  },
} satisfies Messages['pwa'];

export default pwa;
