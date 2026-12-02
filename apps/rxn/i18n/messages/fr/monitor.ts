import type { Messages } from '../index.ts';

/** «Connect Telegram» du Monitor sur rxn.gg/portfolio : le wallet signe un message une fois, le bot lie le chat. */
const monitor = {
  title: 'Alertes dans Telegram',
  line: 'Guard, risque de liquidation et financement contre vos positions, dans un chat, même RXN fermé.',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'À propos des alertes Telegram',
  connect: 'Connecter Telegram',
  with: 'Signer avec {name}',
  signs: 'Votre wallet signe un message une seule fois : sans transaction ni frais.',
  quiet: 'Silence de 23:00 à 07:00 ({zone}) ; Guard et la liquidation sonnent toujours.',
  busy: 'Confirmez dans votre wallet…',
  open: 'Ouvrir Telegram',
  linked: 'Prêt pour {address}. Ouvrez le bot et démarrez-le pour terminer.',
  plain: 'Connecter sans signature',
  plainNote: 'Aucun wallet dans ce navigateur : le chat reçoit seulement les alertes et ne peut pas mettre vos bots en pause.',
  revoke: 'Révoquer les chats signés',
  revoked: 'Chats signés révoqués : {count}. Ils gardent les alertes et ne peuvent plus mettre vos bots en pause.',
  revokedNone: 'Aucun chat n’est lié à cette adresse par une signature.',
  errors: {
    declined: 'Vous avez refusé dans votre wallet.',
    silent: 'Votre wallet n’a pas répondu. Réessayez.',
    noAnswer: 'Le bot n’a pas répondu. Réessayez dans une minute.',
    busy: 'Trop de tentatives. Réessayez dans quelques minutes.',
    stale: 'La signature a expiré. Réessayez.',
    signature: 'Cette signature ne vient pas de cette adresse.',
    off: 'Les alertes Telegram ne sont pas encore actives ici.',
  },
} satisfies Messages['monitor'];

export default monitor;
