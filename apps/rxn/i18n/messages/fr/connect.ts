import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect : connecter votre propre agent. Clé d'agent, limites, approuver, révoquer — avec les mots du glossaire. */
const connect = {
  metaTitle: 'Connectez votre propre agent à Hyperliquid | RXN',
  metaDescription: 'Connectez votre propre agent IA à votre compte Hyperliquid. Sa clé reste sur votre ordinateur et ne peut jamais retirer ; vous fixez sa perte maximale, les marchés, l’effet de levier et la durée, et le programme de votre agent s’y tient. Supprimez sa clé sur Hyperliquid à tout moment.',
  eyebrow: 'Agents',
  title: 'Connecter votre agent',
  sub: 'Votre agent trade sur votre compte Hyperliquid ; son programme s’en tient aux limites que vous signez. Sa clé reste sur votre ordinateur et ne peut jamais retirer.',

  agent: {
    title: 'Votre agent',
    lead: 'Votre agent crée sa clé sur son propre ordinateur et affiche un lien vers cette page. Seule l’adresse de la clé arrive ici.',
    label: 'Adresse de la clé de l’agent',
    placeholder: '0x… affichée par votre agent',
    use: 'Utiliser cette adresse',
    change: 'Modifier',
    empty: 'Collez l’adresse affichée par votre agent.',
    key: 'C’est une clé privée : ne la collez jamais nulle part. Ici, seulement l’adresse : 0x et 40 caractères. Créez une nouvelle clé pour votre agent.',
    keyInLink: 'Ce lien contenait une clé privée. Considérez-la comme exposée : créez une nouvelle clé pour votre agent.',
    bad: 'Ce n’est pas une adresse : 0x et 40 caractères.',
    self: 'C’est l’adresse de votre propre wallet. Votre agent a besoin de sa propre clé.',
    check: 'Comparez ses {n} derniers caractères avec ce que votre terminal a affiché :',
    mine: 'J’ai créé cette clé moi-même, sur mon propre ordinateur',
    warn: 'C’est le programme de votre agent qui s’en tient aux limites, pas Hyperliquid. Quiconque détient une clé que vous approuvez peut trader ce compte sans elles : n’approuvez jamais une adresse qu’on vous a envoyée.',
    network: 'Ce lien est pour {network} ; ce site trade sur {here}. Recréez le lien pour {here}.',
  },

  wallet: {
    title: 'Votre wallet',
    lead: 'Le wallet du compte Hyperliquid sur lequel votre agent tradera.',
  },

  approve: {
    title: 'Approuver la clé',
    lead: 'Sur la page API de Hyperliquid : collez l’adresse, donnez-lui n’importe quel nom sauf RXN — Claude, par exemple — et autorisez. Votre wallet signe une fois.',
    open: 'Ouvrir Hyperliquid',
    copy: 'Copier l’adresse',
    copied: 'Copiée',
    waiting: 'En attente de Hyperliquid…',
    check: 'Vérifier à nouveau',
    done: 'Approuvée sous le nom « {name} » jusqu’au {until}.',
    doneUnnamed: 'Approuvée, sans nom, jusqu’au {until}.',
    doneNoEnd: 'Approuvée sous le nom « {name} ».',
    slots: 'Clés nommées sur votre compte : {n} sur {max}.',
    full: 'Les {max} clés nommées sont prises. Sur Hyperliquid, donnez à cette clé le nom de celle qu’elle remplace — ou supprimez-en une ci-dessous d’abord.',
    rxnName: 'Cette clé est approuvée sous le nom RXN, celui de la clé du terminal lui-même. Elle a déjà remplacé la clé du terminal, et activer le trading là-bas la remplacerait à son tour. Sur Hyperliquid, approuvez-la à nouveau sous un autre nom.',
  },

  limits: {
    title: 'Ses limites',
    loss: 'Perte maximale',
    other: 'Autre',
    lossBad: 'De {min} à {max}.',
    markets: 'Marchés',
    marketsHint: 'Jusqu’à {max}. Les perpétuels de Hyperliquid même.',
    leverage: 'Levier maximal',
    days: 'Durée',
    daysN: '{n, plural, one {# jour} many {# jours} other {# jours}}',
    summary: 'Au plus {loss} de perte — davantage en cas de gap ou de panne. Jusqu’à {held} en position, levier jusqu’à {lev}×, sur {markets}, jusqu’au {until}.',
    sign: 'Signer les limites',
    busy: 'En attente de votre wallet…',
    fine: 'Votre wallet signe des mots : rien ne bouge, rien ne coûte.',
    needsApproval: 'Approuvez d’abord la clé : ses limites s’arrêtent avec son approbation.',
    fromLink: 'Limites reprises du lien — vérifiez chacune avant de signer.',
    refused: 'Non repris du lien, car ce choix n’existe pas ici : {what, select, loss {perte maximale} leverage {levier maximal} markets {marchés} other {durée}}. À la place : {value}.',
  },

  errors: {
    DECLINED: 'Vous avez refusé dans votre wallet.',
    ACCOUNT: 'Un autre compte est ouvert dans votre wallet. Passez à {account}.',
    CONTRACT_SIGNER: 'Ce wallet signe comme un contrat, et un agent ne l’accepterait pas. Signez avec le wallet du compte lui-même.',
    WALLET: 'Votre wallet n’a pas répondu. Réessayez.',
    RULES: 'Ces limites ne peuvent pas être signées. Vérifiez-les et réessayez.',
    READ: 'Hyperliquid n’a pas répondu. Nouvel essai…',
  },

  done: {
    title: 'Donnez-le à votre agent',
    lead: 'Signé. Collez ceci là où tourne votre agent : il vérifie la signature et l’enregistre.',
    command: 'Avec le serveur MCP de RXN',
    code: 'Le code',
    copy: 'Copier',
    copied: 'Copié',
    download: 'Télécharger {file}',
    file: 'Ou placez le fichier dans ~/.rxn/mandate.json sur l’ordinateur de votre agent.',
    again: 'Signer d’autres limites',
  },

  list: {
    title: 'Clés de votre compte',
    lead: 'Toutes les clés qui peuvent trader pour ce compte. Aucune ne peut retirer.',
    empty: 'Aucune clé pour l’instant.',
    connectFirst: 'Connectez votre wallet pour les voir.',
    unnamed: 'Sans nom',
    mine: 'Cet agent',
    rxn: 'RXN dans un navigateur',
    until: 'jusqu’au {date}',
    noEnd: 'sans date de fin',
    revoke: 'Supprimer sur Hyperliquid',
    revokeHow: 'Supprimez-la sur la page API de Hyperliquid — son adresse est copiée. Votre wallet signe une fois ; cette liste se met à jour toute seule.',
    rxnOff: 'Désactivez-la dans le terminal.',
  },
} satisfies Messages['connect'];

export default connect;
