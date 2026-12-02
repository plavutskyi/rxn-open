import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: 'Mentions légales',
  titles: { legal: 'Mentions légales', terms: 'Conditions d’utilisation', privacy: 'Politique de confidentialité', risk: 'Divulgation des risques', cookies: 'Politique relative aux cookies', restricted: 'Juridictions restreintes', disclaimer: 'Avertissement', contact: 'Contact' },
  desc: {
    legal: 'Les conditions de rxn.gg, le traitement de vos données, les risques du trading et comment joindre l’équipe.',
    terms: 'Les conditions d’utilisation de rxn.gg, interface non dépositaire pour Hyperliquid et d’autres plateformes. Vos fonds sur Hyperliquid restent sur votre compte.',
    privacy: 'Ce que rxn.gg collecte et ne collecte pas : aucune analyse tierce, un comptage des visites sans cookie, des adresses de portefeuille publiques.',
    risk: 'Les risques des contrats perpétuels, de l’effet de levier, de la liquidation, du financement, des marchés HIP-3, des prédictions, des ponts et des agents.',
    cookies: 'Les quelques cookies et le stockage du navigateur utilisés par rxn.gg, leur rôle et comment les effacer.',
    restricted: 'Où rxn.gg ne peut pas être utilisé : régions sanctionnées et juridictions restreintes par Hyperliquid et d’autres plateformes.',
    disclaimer: 'Rien sur rxn.gg ne constitue un conseil financier, d’investissement, juridique ou fiscal. À lire avant de vous fier à ce qu’il affiche.',
    contact: 'Joindre l’équipe RXN : e-mail, Telegram et X — assistance, partenaires, presse, sécurité et demandes relatives aux données.',
  },
  hubLead: 'Les conditions de rxn.gg, le traitement de vos données, les risques du trading et comment nous joindre.',
  contents: 'Sommaire',
  points: 'Points clés',
  updated: 'Mis à jour le {date}',
  translated: 'Traduction pour information. La version anglaise fait foi : <en>la lire en anglais</en>.',
  englishOnly: 'Ce document est en anglais, sa version qui fait foi. <en>Ouvrir la page en anglais</en>.',
  others: 'Autres documents',
  email: 'E-mail',
} satisfies Messages['legal'];

export default legal;
