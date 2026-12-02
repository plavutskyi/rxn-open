/**
 * Words of rxn.gg/news in Spanish (es-419, «tú»): the list, the sections, an article's frame, the author, how
 * the desk works and its method, written whole by the server (lib/news/pages.ts). An article's own words are in its
 * translation (content/news/es/). The titles and descriptions for search are `meta`.
 */
const news = {
  skip: 'Saltar al contenido',
  blog: 'Blog',
  sub: 'Lecciones, mercados y lo que construimos. Cada número, leído de los datos.',
  howWeWork: 'Cómo trabajamos',
  methodology: 'Metodología',
  rss: 'Feed RSS',
  sections: 'Secciones',
  all: 'Todo',
  empty: {
    title: 'Pronto llegan las primeras notas.',
    text: 'Datos de mercado, verificados y aprobados antes de publicarse.',
  },
  // The blog's sections (lib/news/article.ts CATEGORIES): a name, and a line under it on its page.
  category: {
    news: { name: 'Noticias', line: 'Lo que acaba de pasar en los mercados de Hyperliquid, en cifras.' },
    learn: { name: 'Aprende', line: 'Cómo funcionan RXN y los perpetuos: comisiones, órdenes, riesgo y el terminal, explicados con claridad.' },
    'stocks-indices': { name: 'Acciones e índices', line: 'Perpetuos de acciones e índices en Hyperliquid: resultados, reportes regulatorios y trading con las bolsas cerradas.' },
    crypto: { name: 'Cripto', line: 'Bitcoin, Ether y el resto del mundo cripto en Hyperliquid, en cifras.' },
    'commodities-fx': { name: 'Oro, petróleo y divisas', line: 'Oro, plata, petróleo y divisas como perpetuos en Hyperliquid, en cifras.' },
    predictions: { name: 'Predicciones', line: 'Mercados de predicción en RXN y Hyperliquid: qué son, cómo se liquidan y qué se operó.' },
    'rxn-updates': { name: 'Novedades de RXN', line: 'Lo nuevo en el terminal de RXN y cómo funciona.' },
  },
  categoryEmpty: {
    title: 'Todavía no hay artículos en esta sección.',
    text: 'Cada uno lo aprueba una persona antes de publicarse.',
  },
  chip: {
    draft: 'Borrador · sin aprobar',
    sample: 'Muestra · no está en rxn.gg',
    corrected: 'Corregido',
    english: 'En inglés',
  },
  // {when}: a day and a time, «2 nov 2026, 10:00 UTC».
  published: 'Publicado el {when}',
  notPublished: 'Sin publicar',
  updated: 'Actualizado el {when}',
  seeCorrections: 'Ver correcciones',
  corrections: 'Correcciones',
  // {ticker}: the market's ticker without the «$», «NVDA».
  trade: 'Operar {ticker} en RXN',
  tradeAny: 'Operar en RXN',
  made: {
    guide: 'Cada cifra sale de rxn.gg/docs y está verificada por código.',
    data: 'Redactado a partir de los datos. Cada número, verificado por código.',
    approved: 'Aprobado por una persona antes de su publicación.',
    notApproved: 'Todavía sin la aprobación de una persona.',
  },
  sources: 'Fuentes',
  // {n}: whole minutes. The contents of a long article; the lessons at the top of the blog.
  minRead: '{n} min de lectura',
  onThisPage: 'En esta página',
  keepLearning: 'Sigue aprendiendo',
  startHere: 'Empieza aquí',
  startHereLine: 'Paso a paso, con pantallas reales del terminal.',
  latest: 'Lo último',
  // An article read in another language: one translated, and one not yet translated (shown in English).
  // {language}: the language's own name, «Español».
  translated: 'Traducido del inglés. Cada número es el del original, verificado por código.',
  readEnglish: 'Leer en inglés',
  untranslated: 'Este artículo todavía no tiene traducción ({language}). Aquí lo tienes en inglés.',
  breadcrumb: 'Ruta de navegación',
  author: {
    line: 'Los mercados de Hyperliquid en cifras. Textos redactados por un modelo, cada número verificado por código y cada artículo aprobado por una persona.',
    articles: 'Artículos',
    none: 'Todavía no hay artículos.',
    noneText: 'Cada uno lo aprueba una persona antes de publicarse.',
  },
  steps: {
    title: 'Cómo funciona',
    read: 'Leer',
    readText: 'El código lee los datos públicos de Hyperliquid. Ningún modelo adivina un número.',
    draft: 'Redactar',
    draftText: 'Un modelo escribe el texto a partir de esos números, en inglés, y lo traduce a los idiomas del sitio.',
    check: 'Verificar',
    checkText: 'El código contrasta cada número del texto y de cada traducción con los datos, y las palabras con nuestras reglas.',
    approve: 'Aprobar',
    approveText: 'Una persona lee el artículo en inglés y lo aprueba. Sin eso, nada se publica.',
  },
  how: {
    sub: 'Un modelo redacta. El código verifica cada número. Una persona aprueba cada artículo.',
    rules: 'Nuestras reglas',
    rule1: 'Hechos y cifras, con su fuente y su hora en UTC.',
    rule2: 'Sin pronósticos, sin asesoría, sin promesas de rendimientos.',
    rule3: 'No reproducimos notas de otros medios: un hecho, una cifra y un enlace a la fuente original.',
    rule4: 'Las correcciones quedan en el artículo, con fecha, al principio y al final.',
    model: 'Lo que hace y no hace el modelo',
    model1: 'El modelo escribe frases en torno a números que el código ya leyó. No decide qué es un número: si el texto contiene un número que no está en los datos del artículo, el artículo se detiene antes de que lo vea una persona.',
    model2: 'Una persona lee cada artículo antes de que se publique y puede cambiarlo o descartarlo. Nada se publica automáticamente.',
    languages: 'Otros idiomas',
    languages1: 'Cada artículo se escribe en inglés y se traduce a los demás idiomas del sitio después de que una persona lo aprueba. El código verifica que cada número, ticker y enlace de una traducción sea el del original; una traducción que no pasa no se muestra, y la página ofrece el texto en inglés.',
    mistakes: 'Errores',
    mistakes1: 'Si nos equivocamos, lo corregimos y lo decimos en el artículo: qué cambió y cuándo. La fecha del cambio aparece junto a la fecha de publicación.',
  },
  method: {
    sub: 'De dónde salen nuestros números y cómo los redondeamos.',
    data: 'Los datos',
    source: 'Fuente.',
    sourceText: 'La API pública de Hyperliquid: mercados, precios, velas, financiación e interés abierto.',
    time: 'Hora.',
    timeText: 'UTC. Un día va de 00:00 a 24:00 UTC; un fin de semana son el sábado y el domingo, en UTC.',
    volume: 'Volumen.',
    volumeText: 'Nocional, en dólares estadounidenses. Cuando lo estimamos a partir de velas, el artículo lo dice.',
    rounding: 'Redondeo.',
    roundingText: 'Dos o tres cifras significativas. Cada número de un artículo se guarda en sus datos junto a su fuente, y el código verifica el texto contra ellos.',
    weekend: 'Precios en fines de semana y feriados',
    weekendText: 'Los mercados HIP-3 operan 24/7, también cuando están cerradas las bolsas que listan sus activos subyacentes. Los precios del fin de semana salen del libro de órdenes hasta la apertura, así que pueden alejarse del precio al que abre el subyacente.',
    dont: 'Lo que no hacemos',
    dontText: 'No pronosticamos precios ni le decimos a nadie qué operar. Un número en rxn.gg/news describe lo que pasó en Hyperliquid, a la hora que indica.',
  },
  lost: {
    title: 'No está aquí',
    text: 'Esta nota no está en rxn.gg.',
    all: 'Todas las notas',
  },
  unavailable: {
    title: 'Volvemos pronto',
    text: 'El blog no está disponible en este momento.',
    open: 'Abrir el terminal',
  },
  // A search result's words for each page; {name}: a section's name.
  meta: {
    list: { title: 'Blog de RXN | Los mercados de Hyperliquid en cifras', description: 'Datos de los mercados de Hyperliquid: acciones, índices y materias primas HIP-3, financiación, listados y fines de semana. Cada número, leído de los datos.' },
    howWeWork: { title: 'Cómo trabajamos | Blog de RXN', description: 'Así se hace el Blog de RXN: un modelo redacta con datos de Hyperliquid, el código verifica cada número y una persona aprueba cada artículo.' },
    methodology: { title: 'Metodología | Blog de RXN', description: 'De dónde salen los números del Blog de RXN: la API pública de Hyperliquid, días UTC, volumen nocional, redondeo y precios de fin de semana.' },
    author: { title: 'RXN Data Desk | Blog de RXN', description: 'RXN Data Desk cuenta los mercados de Hyperliquid en cifras: redacta un modelo, el código verifica cada número y una persona aprueba cada artículo.' },
    category: '{name} | Blog de RXN',
    article: '{title} | Blog de RXN',
    lost: 'No encontrado | Blog de RXN',
    lostText: 'Esta página no está en rxn.gg.',
    unavailable: 'No disponible | Blog de RXN',
    previewAlt: 'RXN — Todos los mercados. Un terminal. Cripto, acciones, índices, pre-IPO, oro, petróleo y divisas. Perpetuos 24/7, construido sobre Hyperliquid.',
  },
};

export default news;
