import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: 'Legal',
  titles: { legal: 'Legal', terms: 'Términos de uso', privacy: 'Política de privacidad', risk: 'Divulgación de riesgos', cookies: 'Política de cookies', restricted: 'Jurisdicciones restringidas', disclaimer: 'Aviso legal', contact: 'Contacto' },
  desc: {
    legal: 'Los términos de rxn.gg, cómo trata tus datos, los riesgos de operar con él y cómo contactar al equipo.',
    terms: 'Los términos para usar rxn.gg, una interfaz sin custodia para Hyperliquid y otros mercados. Tus fondos siguen en tu propia cuenta.',
    privacy: 'Qué recopila rxn.gg y qué no: sin analítica de terceros, un conteo de visitas sin cookies, direcciones de billetera públicas.',
    risk: 'Los riesgos de los perpetuos, el apalancamiento, la liquidación, el funding, los mercados HIP-3, las predicciones, los puentes y los agentes.',
    cookies: 'Las pocas cookies y el almacenamiento del navegador que usa rxn.gg, para qué sirve cada uno y cómo borrarlos.',
    restricted: 'Dónde no se puede usar rxn.gg: regiones sancionadas y jurisdicciones restringidas por Hyperliquid y otros mercados.',
    disclaimer: 'Nada en rxn.gg es asesoramiento financiero, de inversión, legal ni fiscal. Léelo antes de confiar en algo que muestre.',
    contact: 'Contacta al equipo de RXN: correo, Telegram y X — soporte, socios, prensa, seguridad y solicitudes de privacidad.',
  },
  hubLead: 'Los términos de rxn.gg, cómo trata tus datos, los riesgos de lo que te permite hacer y cómo contactarnos.',
  contents: 'Contenido',
  points: 'Puntos clave',
  updated: 'Actualizado el {date}',
  translated: 'Traducción por conveniencia. La versión en inglés es la vinculante: <en>leerla en inglés</en>.',
  englishOnly: 'Este documento está en inglés, su versión vinculante. <en>Abrir la página en inglés</en>.',
  others: 'Otros documentos',
  email: 'Correo',
} satisfies Messages['legal'];

export default legal;
