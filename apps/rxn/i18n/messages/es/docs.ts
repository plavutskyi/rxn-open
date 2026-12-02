import type { Messages } from '../index.ts';

/** El marco de rxn.gg/docs. Los capítulos — en `lib/docs/content/es.ts`. */
const docs = {
  name: "Documentación",
  groups: { basics: "Primeros pasos", use: "Usar RXN", auto: "Automatización y agentes", reference: "Referencia", company: "Empresa" },
  menu: "Capítulos",
  menuButton: "Capítulos",
  search: {
    label: "Buscar en la documentación",
    placeholder: "Buscar en la doc",
    empty: "Nada encontrado para «{query}»",
    keys: "Pulsa / para buscar",
    count: "{n, plural, one {# resultado} many {# resultados} other {# resultados}}",
  },
  onThisPage: "En esta página",
  prev: "Anterior",
  next: "Siguiente",
  updated: "Actualizado el {date}",
  readTime: "{n} min de lectura",
  fallback: "Este capítulo aún no está en {language}. Aquí lo tienes en inglés.",
  anchor: "Enlace a esta parte",
  notes: { info: "Bueno saber", warn: "Riesgo", off: "Aún no activado" },
  stateLabel: "Estado",
  states: { live: "Activo", early: "Acceso anticipado", practice: "En demo", building: "En desarrollo", planned: "Planeado" },
  stateHints: { live: "Funciona ya en rxn.gg", early: "Abierto a los primeros usuarios; aún puede cambiar", practice: "Funciona en el modo demo, con dinero ficticio", building: "Lo estamos construyendo; aún no está en rxn.gg", planned: "Descrito por completo; el trabajo aún no ha empezado" },
  mapEmpty: "Ahora mismo no hay nada en este estado en este sitio.",
  mapCount: "{n, plural, one {# función} many {# funciones} other {# funciones}}",
  mapFeature: "Función",
  mapWhere: "Capítulo",
  copy: "Copiar",
  copied: "Copiado",
  copyLabel: "Copiar la dirección",
  copyCommand: "Copiar el comando",
  copyPage: "Copiar página",
  copyPageLabel: "Copiar esta página como Markdown, para una IA o tus notas",
  markdown: "Markdown",
  markdownLabel: "Abrir esta página como Markdown",
  foot: "RXN es software, no asesoramiento. Nada aquí promete ganancias. Operar perpetuos puede hacerte perder más de lo que esperas.",
} satisfies Messages['docs'];

export default docs;
