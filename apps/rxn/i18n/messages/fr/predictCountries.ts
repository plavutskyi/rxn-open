import type { Messages } from '../index.ts';

/** Où une prédiction ne peut pas être achetée, comme le `predictCountries.ts` anglais. */
const predictCountries = {
  ticket: 'Indisponible dans certains pays',
  head: {
    venue: 'Plateforme',
    where: 'Indisponible en',
    source: 'Source',
  },
  rows: {
    rxn: 'Toutes les prédictions sur RXN',
    hyperliquid: 'Hyperliquid (perps, spot, HIP-3, marchés de résultats HIP-4)',
    agg: 'AGG et chaque plateforme ci-dessous',
  },
  places: {
    usTerritories: 'territoires des États-Unis',
    ontario: 'province de l’Ontario (Canada)',
    crimea: 'Crimée',
    donetsk: 'région de Donetsk',
    luhansk: 'région de Louhansk',
    occupied: 'les régions de l’Ukraine occupées par la Russie',
    russiaBelarus: 'Russie et Biélorussie (dans la mesure où des sanctions s’appliquent)',
    sanctioned: 'toute personne sous sanctions',
    exportControls: 'lieux sous sanctions ou contrôles à l’exportation',
  },
  placeNote: '{places} : {note}',
  factJoin: '. ',
  notes: {
    uaRegulator: 'accès restreint par décision du régulateur national des communications électroniques (NKEK) du {date}',
    hlCitizens: 'Aussi les citoyens des lieux sous sanctions ou contrôles à l’exportation, où qu’ils vivent',
    hip4More: 'Les marchés de résultats (HIP-4) peuvent aussi être fermés dans d’autres lieux désignés par Hyperliquid',
    venueList: 'Les lieux de la liste propre à {venue}',
    venueTerms: 'Les lieux des conditions propres à {venue}',
    eachTerms: 'Les lieux des conditions propres à chaque plateforme',
  },
  source: {
    rxn: 'Juridictions restreintes',
    sanctioned: 'Juridictions sanctionnées',
    terms: 'Conditions de {venue}',
    list: 'Liste de {venue}',
    site: 'Site de {venue}',
    decision: {
      nkek: 'Résolution de la NKEK nº {number} du {date}',
    },
    others: 'Conditions de chaque plateforme',
    checked: 'Vérifié le {date}',
  },
  prevail: 'Les conditions en vigueur de chaque plateforme priment sur ce tableau.',
  yours: 'Vous seul êtes responsable de vérifier que les prédictions sont permises là où vous êtes.',
} satisfies Messages['predictCountries'];

export default predictCountries;
