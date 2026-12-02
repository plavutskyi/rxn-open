import type { Messages } from '../index.ts';

/** Français : la page d’un créateur — ses agents, les versions de leur code, leurs activations et ses revenus, en gain comme en perte — et la marque « code ouvert ». */
const creators = {
  metaTitle: 'Créateur {who} : agents IA sur RXN',
  metaDescription: '{n, plural, one {# agent} many {# agents} other {# agents}} de {who} sur RXN : les versions de leur code, leurs activations et les revenus du créateur sur les frais RXN, en gain comme en perte.',
  missing: 'Aucun créateur ici',
  eyebrow: 'Créateur',
  sub: 'Les agents publiés par ce wallet, le code signé pour eux, leurs activations et sa part des frais RXN, en gain comme en perte.',
  go: 'Voir les agents',
  build: 'Créer un agent',
  figures: {
    agents: 'Agents',
    runs: 'Activations',
    running: 'En cours',
    earned: 'Revenus, en gain comme en perte',
  },

  agents: {
    title: 'Agents',
    count: '{n, plural, one {# agent} many {# agents} other {# agents}}',
    runs: '{n, plural, =0 {Aucune activation pour l’instant} one {# activation} many {# activations} other {# activations}}',
    running: '{n} en cours',
    lastRun: 'dernière signée le {day}',
    earned: 'Revenus : {usd}, en gain comme en perte',
    withdrawn: 'Retiré le {day}',
    removed: 'Retiré par RXN',
    partial: 'Une partie de cette page n’a pas pu être lue pour l’instant : elle peut en montrer moins qu’il n’y en a.',
  },

  code: {
    title: 'Code',
    open: 'Code ouvert',
    none: 'Aucun code signé',
    noneLine: 'Son créateur n’a pas indiqué où se trouve son code.',
    commit: 'Commit {commit}',
    checkedOn: 'Vérifié le {day}',
    asOf: 'Au {day}',
    cannot: 'RXN ne peut pas vérifier qu’une activation a utilisé ce code : un ordre sur Hyperliquid porte l’étiquette de l’agent, jamais le programme qui l’a placé.',
    versions: '{n, plural, one {# version} many {# versions} other {# versions}}',
    signed: 'Signée le {day}',
    runs: '{n, plural, =0 {aucune activation signée quand elle était la plus récente} one {# activation signée quand elle était la plus récente} many {# activations signées quand elle était la plus récente} other {# activations signées quand elle était la plus récente}}',
    before: '{n, plural, one {# activation signée} many {# activations signées} other {# activations signées}} avant tout code',
    how: 'Comment fonctionne la vérification',
  },
  checks: {
    matches: 'Vérifié',
    mismatch: 'Ne correspond pas',
    missing: 'Introuvable',
    outside: 'Hors branche principale',
    dropped: 'Fichier retiré de la branche',
    limited: 'Limite GitHub atteinte',
    unread: 'Non vérifié',
  },
  checkLines: {
    matches: 'Ce commit était public et dans l’historique de la branche principale du dépôt, et son rxn-agent.json, comme celui de cette branche lors de la vérification, désignait cet agent et ce wallet.',
    mismatch: 'Le rxn-agent.json de ce commit désignait un autre agent ou un autre wallet.',
    missing: 'Rien à cette adresse : le dépôt est privé, déplacé ou supprimé, GitHub n’y connaît pas ce commit, ou rxn-agent.json n’est pas à sa racine.',
    outside: 'Son rxn-agent.json désigne cet agent et ce wallet, mais le commit n’est pas dans l’historique de la branche principale du dépôt : il peut être sur une autre branche, ou seulement dans un fork.',
    dropped: 'Ce commit est dans l’historique de la branche principale du dépôt et son rxn-agent.json désigne cet agent et ce wallet, mais le fichier de cette branche ne le fait plus : il a été retiré, modifié, ou poussé il y a quelques minutes seulement. Le commit seul ne prouve rien.',
    limited: 'La limite de GitHub pour le serveur de RXN est atteinte : ce commit n’a pas été vérifié. Signez-le de nouveau plus tard.',
    unread: 'La source n’a pas répondu : rien n’a été vérifié.',
  },

  earned: {
    title: 'Revenus',
    line: '{share} des frais RXN payés par leurs activations, en gain comme en perte : une part des frais, jamais des bénéfices — ceux qui activent ces agents peuvent perdre.',
    week: 'Semaine',
    fee: 'Frais RXN',
    share: 'Part du créateur',
    total: 'Toutes les semaines conservées',
    none: 'Aucun revenu pour l’instant : une semaine est comptée le lundi suivant, à partir des exécutions des activations.',
    paid: 'Versé le lundi en USDC sur ce wallet dès que {min} ou plus est dû, depuis le même registre que le parrainage ; en dessous, le montant attend la semaine suivante. Les versements ne s’affichent que pour le propriétaire du wallet, sur rxn.gg/agents.',
  },

  form: {
    open: 'Code',
    title: 'Signez l’emplacement de son code',
    repo: 'Dépôt GitHub public',
    commit: 'Hash du commit',
    commitHint: 'Le hash complet, 40 caractères',
    file: 'À ce commit, sur la branche principale du dépôt, le fichier rxn-agent.json à la racine désigne cet agent et votre wallet, et reste sur cette branche :',
    sign: 'Signer',
    badRepo: 'Un dépôt GitHub : github.com/compte/dépôt.',
    badCommit: 'Le hash complet du commit : 40 caractères, 0–9 et a–f.',
    fine: 'Vous signez un message. Aucune transaction, aucun gas. RXN lit ce fichier une fois, au commit et sur la branche principale, et demande à GitHub si le commit est sur cette branche ; il ne peut pas vérifier quel code une activation a utilisé.',
    done: 'Signé : {check}.',
    page: 'Votre page de créateur',
    latest: 'Dernière version : {repo}, commit {commit} · {check}',
  },

  errors: {
    versions: 'Cet agent a {n} versions signées : le maximum qu’un agent conserve.',
    notYours: 'Seul le wallet qui a publié cet agent peut signer l’emplacement de son code.',
  },
} satisfies Messages['creators'];

export default creators;
