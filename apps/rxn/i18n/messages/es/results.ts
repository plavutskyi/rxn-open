/**
 * Words of a results card, in Spanish («tú»): what an account — or one of RXN's algorithms in it, or an agent —
 * did over a period, from Hyperliquid's fills and funding, drawn in the browser, posted on X and kept on its own page
 * rxn.gg/s/<id>. `{pct}`, `{usd}`, `{rate}` and `{days}` are figures already written. Honest words only: every fee as
 * charged, no promise of money. Past results say nothing of the next.
 */
const results = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: written so. */
  card: {
    practice: 'Modo demo · sin dinero real',
    tagline: 'Todos los mercados. Un terminal.',
    // Across a practice card. Capitals.
    stamp: 'DEMO',
    // Whose results. Capitals.
    scope: '{scope, select, grid {BOT DE GRID} twap {TWAP} chase {CHASE} scale {ÓRDENES ESCALONADAS} agent {AGENTE} other {CUENTA}}',
    // The span. Capitals.
    since: 'DESDE EL {day}',
    period: '{period, select, 24h {24 HORAS} 7d {7 DÍAS} 30d {30 DÍAS} weeks {{weeks, plural, one {ÚLTIMA SEMANA} many {ÚLTIMAS # SEMANAS} other {ÚLTIMAS # SEMANAS}}} other {TODO EL HISTORIAL}}',
    // Under the large figure: what it is. « · » between the parts.
    caption: '{practice, select, yes {Demo · } other {}}{kind, select, usd {PnL neto} account {Rendimiento sobre el valor de la cuenta} balance {Rendimiento sobre el saldo} budget {Rendimiento sobre el presupuesto en juego} other {PnL neto sobre el volumen}} · {funding, select, yes {tras comisiones y financiación} part {tras comisiones, con financiación parcial} other {tras comisiones, antes de financiación}}',
    // With dollars shown, the return beside them.
    second: '{pct} {kind, select, account {sobre el valor de la cuenta} balance {sobre el saldo} other {sobre el presupuesto en juego}}',
    // The figures (drawn in capitals).
    volume: 'Volumen',
    fees: 'Comisiones',
    feeRate: 'Comisiones / volumen',
    funding: 'Financiación',
    count: '{unit, select, trades {Operaciones} other {Cierres}}',
    winRate: '{unit, select, trades {Operaciones ganadoras} other {Cierres ganadores}}',
    drawdown: 'Drawdown · cerrado',
    open: '{n, plural, one {Posición abierta} many {# posiciones abiertas} other {# posiciones abiertas}}',
    fills: 'Ejecuciones',
    closedOnly: 'Solo posiciones cerradas',
    // The foot: where the figures come from, and the days.
    source: '{kind, select, practice {Cuenta demo · precios en vivo} agent {Estados de cuenta de sus ejecuciones en Hyperliquid} algo {Ejecuciones de sus órdenes en Hyperliquid} other {Ejecuciones y financiación de Hyperliquid}} · {days}',
  },
  /** The words of the post on X: what the period did and what each number is of. */
  post: {
    practice: 'Cuenta demo, sin dinero real.',
    who: '{scope, select, account {Mi cuenta de RXN} grid {Mi bot de grid en RXN} twap {Mis TWAP en RXN} chase {Mis órdenes chase en RXN} scale {Mis órdenes escalonadas en RXN} other {El agente {name} en RXN}}',
    period: '{period, select, 24h {en las últimas 24 horas} 7d {en los últimos 7 días} 30d {en los últimos 30 días} weeks {{weeks, plural, one {en la última semana} many {en las últimas # semanas} other {en las últimas # semanas}}} other {en todo el historial}}',
    head: '{who}, {period}: {result} {kind, select, usd {neto} account {sobre el valor de la cuenta} balance {sobre el saldo} budget {sobre el presupuesto en juego} other {neto sobre el volumen}}, {funding, select, yes {tras comisiones y financiación} part {tras comisiones, con financiación parcial} other {tras comisiones, antes de financiación}}.',
    since: 'desde el {day}',
    open: '{n, plural, one {Una posición aún abierta no está incluida.} many {# posiciones aún abiertas no están incluidas.} other {# posiciones aún abiertas no están incluidas.}}',
    past: 'Los resultados pasados no dicen nada de lo que vendrá.',
    volume: '{usd} de volumen',
    feesUsd: '{usd} en comisiones',
    feeRate: 'comisiones del {rate} del volumen',
    count: '{count} {unit, select, trades {operaciones} other {cierres}}{has, select, yes {, {win} {unit, select, trades {ganadoras} other {ganadores}}} other {}}',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters. `{period}` is «7 días».
    title: '{practice, select, yes {Demo · } other {}}{who} · {period} {figure} · RXN',
    who: '{scope, select, account {Cuenta} grid {Bot de grid} twap {TWAP} chase {Chase} scale {Escalonada} other {Agente {name}}}',
    periodShort: '{period, select, 24h {24 h} 7d {7 días} 30d {30 días} weeks {{weeks, plural, one {última semana} many {últimas # semanas} other {últimas # semanas}}} other {todo el historial}}',
    since: 'desde el {day}',
    // `{caption}` is the card's caption with its first « · » as a comma.
    description: '{caption}. {where}, {days}. {tagline}',
    where: '{kind, select, practice {Cuenta demo, precios en vivo, sin dinero real} agent {Estados de cuenta semanales de sus ejecuciones en Hyperliquid} algo {Ejecuciones de sus propias órdenes en Hyperliquid} other {Ejecuciones y financiación de Hyperliquid}}',
    // For a reader who cannot see the picture.
    alt: 'Tarjeta de resultados de RXN: {practice, select, yes {demo, } other {}}{who}, {period}, {figure} — {caption}.',
    trade: 'Abrir el terminal',
    agent: 'Ver a {name} en RXN',
    notePractice: 'Una cuenta demo: precios en vivo, sin dinero real.',
    noteLive: 'Una tarjeta que un trader generó en RXN a partir de las ejecuciones y la financiación de su propia cuenta.',
    noteAgent: 'Generada a partir de los estados de cuenta semanales del agente, leídos de Hyperliquid.',
    noteRest: 'RXN la muestra tal como se compartió. Incluye cada comisión tal como se cobró. Los resultados pasados no dicen nada de lo que vendrá.',
    noteRestPractice: 'RXN la muestra tal como se compartió. Las comisiones se cuentan como las cobraría RXN. Los resultados pasados no dicen nada de lo que vendrá.',
    noteEarn: 'Quien compartió este enlace puede recibir una parte de las comisiones de RXN de los traders que lleguen por él.',
  },
  /** «Results» and its window: in the terminal, on Portfolio, on an agent's page, in practice. */
  dialog: {
    open: 'Resultados',
    openLabel: 'Comparte tus resultados de un período',
    title: 'Compartir resultados',
    period: 'Período',
    // The dialog's switch.
    periodTab: '{period, select, 24h {24h} 7d {7D} 30d {30D} weeks {{weeks}S} other {Todo}}',
    scope: 'Origen',
    scopeTab: '{scope, select, grid {Grid} twap {TWAP} chase {Chase} scale {Escalonada} agent {Agente} other {Cuenta}}',
    reading: 'Leyendo las ejecuciones y la financiación de Hyperliquid…',
    failed: 'Hyperliquid no respondió. Inténtalo de nuevo en un minuto.',
    retry: 'Reintentar',
    empty: 'No hay ejecuciones en este período.',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Se genera en tu navegador a partir de {kind, select, practice {tu diario de práctica} agent {los estados de cuenta semanales del agente} other {las ejecuciones y la financiación de tu cuenta en Hyperliquid}}. Publicar en X pone la tarjeta ancha en un enlace propio, rxn.gg/s/…: a RXN solo llegan esa imagen y lo que muestra, nunca tu dirección.',
    aboutFees: 'Las comisiones son todas las de las ejecuciones, las de Hyperliquid y las de RXN juntas, tal como se cobraron.',
    aboutNet: 'El PnL neto es el PnL cerrado de las ejecuciones del período, menos todas las comisiones{funding, select, yes {, más la financiación recibida y menos la pagada} other {}}. Las posiciones abiertas no están incluidas.',
    aboutAlgo: 'La tarjeta de un algoritmo cuenta las ejecuciones de sus propias órdenes. La financiación se paga sobre toda la posición, no sobre las órdenes de un solo bot, así que no se reparte.',
    aboutBase: '{kind, select, account {Sin dólares, el rendimiento es sobre el valor medio de tu cuenta en el período, según lo informa Hyperliquid.} balance {Sin dólares, el rendimiento es sobre el saldo demo al inicio del período.} budget {Sin dólares, el rendimiento es sobre el presupuesto medio en juego del agente.} other {Sin dólares, el resultado es sobre el volumen operado.}}',
    aboutRound: 'Cada cifra se redondea hacia el lado desfavorable: ganancias y volumen hacia abajo; pérdidas, comisiones y drawdown hacia arriba.',
    aboutTrades: 'Las operaciones cuentan las posiciones abiertas desde cero, devueltas a cero y cerradas en el período; si una se abrió antes de las ejecuciones leídas, queda fuera. El drawdown máximo es la mayor caída del PnL neto acumulado, ejecución por ejecución.',
    aboutPartner: 'El enlace lleva tu código de socio, así que los traders que lleguen por él son tuyos.',
    aboutPublic: 'Hyperliquid publica las ejecuciones con sus cuentas: los dólares exactos pueden asociarse a tu dirección. Publica solo lo que no te importe vincular a ella.',
    readFrom: 'Hyperliquid entrega las últimas 10.000 ejecuciones: esta tarjeta empieza el {day}.',
    fundingPart: 'La financiación de este período solo se leyó en parte.',
    tagsSince: 'Las órdenes de grid y los TWAP se distinguen desde el principio; las órdenes chase y las escalonadas, desde el 5 de noviembre de 2026.',
  },
};

export default results;
