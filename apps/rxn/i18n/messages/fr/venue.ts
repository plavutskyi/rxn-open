import type { Messages } from '../index.ts';

/**
 * Mots de la meilleure plateforme : dans l’onglet Marché du ticket, pour un marché sur plusieurs plateformes, une
 * ligne dit où entrer au marché avec cette taille coûte le moins au total, le funding dessous, la comparaison à un geste.
 * Seule l’entrée est comparée. Une comparaison, jamais un conseil ni une promesse.
 */
const venue = {
  line: {
    cheaper: 'Entrer sur {venue} coûte {bps} de moins',
    here: 'L’entrée la moins chère est ici pour cette taille',
    hereOf: 'L’entrée la moins chère est ici : {n} plateformes comparées sur {m}',
    thinHere: 'Carnet trop mince ici ; {venue} tient cette taille',
    thinAll: 'Carnet trop mince sur chaque plateforme pour cette taille',
    reading: 'Comparaison des plateformes…',
    noRate: 'Frais d’ici pas encore lus : pas de comparaison',
    alone: 'Aucune autre plateforme aux mêmes conditions',
    staleAll: 'Les carnets des autres plateformes ne sont pas à jour : rien à comparer',
    funding: 'Funding actuel : {there} là-bas, {here} ici',
    fundingHere: 'Funding actuel : {here}',
  },
  why: {
    price: 'meilleur prix',
    book: 'carnet plus profond',
    fees: 'frais plus bas',
    growth: 'mode croissance',
  },
  fund: {
    pays: 'vous payez {bps}/h',
    gets: 'vous recevez {bps}/h',
    zero: 'nul',
    unknown: 'pas encore lu',
  },
  compare: 'Comparer',
  hide: 'Masquer',
  region: 'Plateformes comparées pour cette taille',
  head: 'Pour {usd} au marché maintenant, par rapport au prix de référence',
  headSize: 'Pour votre taille',
  about: 'Comment les plateformes sont comparées',
  aboutText: 'Chaque plateforme est calculée pour les mêmes dollars, en entrant au marché maintenant, depuis un seul prix : l’oracle de la plateforme de votre ticket. Son prix complet est l’écart et la profondeur de son carnet (le glissement depuis son prix médian), les frais de Hyperliquid là-bas — part de la plateforme HIP-3 et mode croissance compris — et ceux de RXN, plus l’écart de son prix à cet oracle. Un prix à plus de {apart} est un autre contrat, et une plateforme dont la marge est dans un autre jeton laisserait le vôtre inutilisé : aucune des deux n’est dite moins chère. La méthode choisie est montrée à titre indicatif ; on compare l’ordre au marché. Le funding est le taux de cette heure sur chaque plateforme et change chaque heure. La profondeur est ce qui repose du côté que prend votre ordre, à moins de {slip} du prix médian. Une comparaison, pas un conseil : carnets, frais et funding bougent. RXN ne déplace jamais votre ordre : changer de plateforme change le marché, et vous vérifiez l’ordre comme d’habitude.',
  aboutSign: 'Chaque chiffre est l’entrée par rapport au prix de référence : sous zéro, le prix de la plateforme bat la référence de plus que ses coûts. Ses frais restent payés, et la ligne en dessous dit combien.',
  tag: {
    here: 'Ici',
    cheapest: 'Le moins cher',
    margin: 'Marge en {token}',
    marginUnknown: 'Jeton de marge pas encore lu',
    apart: 'Autre contrat · écart de {pct}',
  },
  anotherToken: 'un autre jeton',
  fees: 'Frais {price}',
  slip: 'Écart et profondeur {bps} · {gap}',
  slipOnly: 'Écart et profondeur {bps}',
  thin: 'Carnet trop mince',
  reading: 'Lecture du carnet…',
  stale: 'Carnet pas à jour',
  noRate: 'Frais pas encore lus',
  gap: {
    same: 'prix au niveau de la référence',
    dearer: 'prix plus cher de {bps}',
    better: 'prix meilleur de {bps}',
  },
  wayRef: '{way}, à titre indicatif : {price}',
  funding: {
    pays: 'Funding actuel : vous payez {bps} · {usd} par heure',
    gets: 'Funding actuel : vous recevez {bps} · {usd} par heure',
    zero: 'Funding actuel : nul',
    unknown: 'Funding pas encore lu',
  },
  depth: {
    usd: 'Profondeur {usd}',
    none: 'Profondeur —',
  },
  switch: 'Changer',
  switchTo: 'Trader sur {venue}',
} satisfies Messages['venue'];

export default venue;
