import type { Messages } from '../index.ts';

/** Le cadre de rxn.gg/docs : menu, recherche, passage d’un chapitre à l’autre. Les chapitres — `lib/docs/content/fr.ts`. */
const docs = {
  name: "Documentation",
  groups: { basics: "Les bases", use: "Utiliser RXN", auto: "Automatisation et agents", reference: "Référence", company: "Entreprise" },
  menu: "Chapitres",
  menuButton: "Chapitres",
  search: {
    label: "Rechercher dans la documentation",
    placeholder: "Rechercher",
    empty: "Aucun résultat pour « {query} »",
    keys: "Appuyez sur / pour rechercher",
    count: "{n, plural, one {# résultat} many {# résultats} other {# résultats}}",
  },
  onThisPage: "Sur cette page",
  prev: "Précédent",
  next: "Suivant",
  updated: "Mis à jour le {date}",
  readTime: "{n} min de lecture",
  fallback: "Ce chapitre n’est pas encore disponible en {language}. Le voici en anglais.",
  anchor: "Lien vers cette partie",
  notes: { info: "Bon à savoir", warn: "Risque", off: "Pas encore activé" },
  stateLabel: "État",
  states: { live: "En ligne", early: "Accès anticipé", practice: "En démo", building: "En construction", planned: "Prévu" },
  stateHints: { live: "Fonctionne déjà sur rxn.gg", early: "Ouvert aux premiers utilisateurs ; peut encore changer", practice: "Fonctionne en mode démo, avec de l’argent fictif", building: "En construction ; pas encore sur rxn.gg", planned: "Décrit en entier ; le travail n’a pas commencé" },
  mapEmpty: "Rien n’est dans cet état sur ce site pour le moment.",
  mapCount: "{n, plural, one {# fonction} many {# fonctions} other {# fonctions}}",
  mapFeature: "Fonction",
  mapWhere: "Chapitre",
  copy: "Copier",
  copied: "Copié",
  copyLabel: "Copier l’adresse",
  copyCommand: "Copier la commande",
  copyPage: "Copier la page",
  copyPageLabel: "Copier cette page en Markdown, pour une IA ou vos notes",
  markdown: "Markdown",
  markdownLabel: "Ouvrir cette page en Markdown",
  foot: "RXN est un logiciel, pas un conseil. Rien ici ne promet un gain. Le trading de perpétuels peut vous faire perdre plus que prévu.",
} satisfies Messages['docs'];

export default docs;
