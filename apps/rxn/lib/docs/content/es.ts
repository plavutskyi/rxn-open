import type { DocsTranslation } from '../model.ts';

/** rxn.gg/docs in Spanish (Latin America, es-419; tú): each chapter is the English one block for block. */
const docs: DocsTranslation = {
  intro: {
    title: 'Introducción',
    description: 'Qué es RXN: un terminal profesional para todos los mercados de Hyperliquid (cripto, acciones, índices, oro, petróleo y divisas) con tu dinero en tu cuenta.',
    lead: 'RXN es un terminal para todo Hyperliquid —cripto, acciones, oro, divisas— con tu dinero en tu propia cuenta.',
    blocks: [
      {
        steps: [
          { title: 'Mira sin billetera', text: 'Todos los mercados, gráficos y libros están en vivo en [rxn.gg/trade](/trade).' },
          { title: 'Practica gratis', text: '{practiceBalance} de dinero de práctica con precios en vivo, en el mismo ticket.' },
          { title: 'Opera desde tu cuenta', text: 'Conecta una billetera, deposita USDC y RXN envía tus órdenes.' },
        ],
      },
      {
        flow: [
          { title: 'Tu billetera', text: 'Firma depósitos y retiros. Solo ella puede mover dinero.' },
          { title: 'RXN', text: 'Envía tus órdenes con una clave que puede operar y nunca puede retirar.' },
          { title: 'Tu cuenta de Hyperliquid', text: 'Guarda tu dinero y tus posiciones, en la blockchain.' },
        ],
        caption: 'RXN nunca recibe tu dinero: está en tu propia cuenta de Hyperliquid.',
      },
      { h2: 'Qué es RXN', id: 'what' },
      { p: 'Una sola pantalla con el gráfico, el libro, el ticket y tus posiciones, más lo que RXN agrega sobre Hyperliquid.' },
      {
        shot: 'desk',
        caption: 'El terminal en una pantalla: el gráfico, el libro de órdenes, el ticket y tus posiciones; aquí cada cifra va en gris.',
        alt: 'El terminal de RXN a todo lo ancho: la barra de secciones, el gráfico con sus herramientas, el libro de órdenes, el ticket con Long, Short y el importe, y la tabla de posiciones bajo el gráfico; cada cifra es una barra gris.',
      },
      {
        more: 'Todo lo que hay en RXN',
        body: [
          { p: 'RXN es un sitio web y una app —un terminal— que envía tus órdenes a Hyperliquid, un exchange descentralizado con su propio libro de órdenes.' },
          { p: 'Ves el gráfico, el libro, el ticket y tus posiciones en una sola pantalla, con lo que RXN agrega sobre Hyperliquid: **Guard** (un stop automático antes de la liquidación), el costo total de una operación antes de hacer clic, Chase y un escritorio de scalping, modo demo con precios en vivo, predicciones de otras plataformas a través de AGG, agentes de IA, bots dentro de un presupuesto que firmas y un puente entre redes. Cada parte de esta documentación indica su estado. [Mapa del producto](/docs/map).' },
          {
            ul: [
              '**Terminal** — gráfico, libro de órdenes, ticket, posiciones y un screener de todos los mercados en [rxn.gg/trade](/trade).',
              '**Mercados** — cripto, acciones, índices, pre-IPO, materias primas como el oro y el petróleo, y divisas: todos los mercados que lista Hyperliquid, desde sus propios perpetuos hasta los mercados que otros equipos despliegan en ella (HIP-3).',
              '**Protección** — Guard activado por defecto en toda posición que pueda liquidarse, una revisión del costo antes de cada orden y una confirmación por encima de {consentAbove} de apalancamiento.',
              '**Herramientas** — TWAP, Chase, Scale, trailing stops, escaleras de TP/SL, atajos de teclado y un escritorio de scalping. [Herramientas](/docs/tools).',
              '**Automatización** — bots y un autopiloto que operan dentro de un presupuesto de pérdidas que firmas. [Automatización y bots](/docs/automation).',
              '**Predicciones** — los mercados de resultados de Hyperliquid (HIP-4) y, a través de AGG, Polymarket y más, con {aggViewOnly} solo para ver. [Predicciones](/docs/predictions).',
              '**Agentes** — agentes de IA que operan tu cuenta dentro de un presupuesto que firmas, y un servidor MCP para el tuyo (acceso anticipado). [Agentes](/docs/agents), [Para desarrolladores](/docs/developers).',
              '**Depósitos y retiros** — deposita desde cualquier red, retira a cualquier red y haz swaps y puentes en [rxn.gg/bridge](/bridge). [Cuenta y dinero](/docs/account).',
              '**Temporada** — puntos, clasificaciones y referidos. [Temporada y referidos](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'Para quién es', id: 'who' },
      { p: 'Para quien empieza con perpetuos, para traders activos y scalpers, y para quienes crean bots y agentes de IA.' },
      {
        more: 'Qué obtiene cada uno',
        body: [
          {
            ul: [
              '**Nuevos en perpetuos** — prueba todo con {practiceBalance} de dinero de práctica y precios en vivo, donde a 1× y en aislado puedes perder lo que pones y nada más; el ticket muestra tu costo antes de hacer clic; por defecto, Guard está activo desde la primera operación en toda posición que pueda liquidarse.',
              '**Traders activos y scalpers** — un escritorio de scalping con el libro al tick propio de Hyperliquid, atajos de teclado, Chase y trading con un clic.',
              '**Traders de acciones y materias primas** — las acciones y los índices de EE. UU., el oro y el petróleo siguen operando de noche y los fines de semana, cuando sus bolsas de origen están cerradas.',
              '**Desarrolladores** — un servidor MCP (acceso anticipado) y enlaces que abren un ticket ya completado, para tu propio bot o agente de IA. [Para desarrolladores](/docs/developers).',
              '**Socios** — un enlace de referido que paga el {partnerShare} de la comisión de RXN que pagan tus traders, y el {creatorShare} a los creadores de agentes, se gane o se pierda.',
              '**Comisiones** — cómo gana dinero RXN y qué está activo se explica en [Para socios](/docs/partners).',
            ],
          },
        ],
      },
      { h2: 'Construido sobre Hyperliquid', id: 'hyperliquid' },
      { p: 'Un exchange con su propia blockchain, donde cada orden y cada comisión es pública. RXN es la pantalla frente a él.' },
      {
        more: 'Otras plataformas, mercados de resultados y cómo gana RXN',
        body: [
          { p: 'Hyperliquid es un exchange descentralizado que opera su propia blockchain con un libro de órdenes completo: cada orden, ejecución, comisión y liquidación es pública en ella. RXN es una interfaz de ese exchange: no tiene un libro propio, no toma la contraparte de tus operaciones y no fija precios.' },
          { p: 'Hyperliquid permite que otros equipos desplieguen mercados en ella (**HIP-3**); por ejemplo, trade[XYZ] lista acciones, índices y materias primas de EE. UU. RXN lee cada una de esas plataformas en vivo, así que un mercado nuevo aparece en el terminal en cuanto Hyperliquid lo lista. Los mercados de resultados de Hyperliquid (**HIP-4**) están en la pestaña Predicciones.' },
          { p: 'RXN gana con la propia **comisión de builder** de Hyperliquid: una pequeña comisión sobre las órdenes enviadas a través de RXN, pagada a la dirección pública de RXN. Apruebas su tope una sola vez en tu billetera. En puentes, swaps y compras con AGG, la comisión de RXN es una comisión de app que se muestra en la cotización. [Comisiones](/docs/fees).' },
        ],
      },
      { h2: 'Dónde está tu dinero', id: 'money' },
      { p: 'En **tu propia cuenta de Hyperliquid**, vinculada a la dirección de tu billetera. RXN nunca lo recibe y no puede moverlo.' },
      { note: 'Si rxn.gg se cae, tus posiciones siguen en Hyperliquid: puedes verlas y cerrarlas en app.hyperliquid.xyz.', tone: 'info' },
      {
        more: 'La clave y la única excepción',
        body: [
          { p: 'Tu dinero está en tu propia cuenta de Hyperliquid, que pertenece a la dirección de tu billetera. La única excepción son las predicciones a través de AGG: ese dinero está en tu cuenta de AGG, abierta con la misma billetera. [Predicciones](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Tu dinero está en tu propia cuenta de Hyperliquid, que pertenece a la dirección de tu wallet. Las predicciones a través de AGG también se pagan desde esa cuenta o tu wallet. El dinero que ya esté en un saldo antiguo de AGG se gasta primero, mientras cubra la operación. [Predicciones](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'Para operar, le das a RXN una **clave** con la que Hyperliquid permite colocar, modificar y cancelar órdenes, y rechaza cualquier retiro o transferencia. La clave vive sellada en tu navegador durante {keyDays} días, y puedes desactivarla en cualquier momento. [Seguridad y riesgos](/docs/security#key).' },
        ],
      },
      { h2: 'Encuentra lo que buscas', id: 'map' },
      { p: 'Cada función de RXN, lo que ya funciona y lo que está en desarrollo, está en el [mapa del producto](/docs/map).' },
      {
        cards: [
          { title: 'Cómo empezar', text: 'Del primer vistazo a la primera operación.', href: '/docs/start' },
          { title: 'Cuenta y dinero', text: 'Depósitos, retiros, puente y swap.', href: '/docs/account' },
          { title: 'Trading', text: 'Órdenes, apalancamiento, liquidación y Guard.', href: '/docs/trading' },
          { title: 'Comisiones', text: 'Cada comisión, con ejemplos en dólares.', href: '/docs/fees' },
          { title: 'Seguridad y riesgos', text: 'Qué puede y qué nunca puede hacer RXN.', href: '/docs/security' },
          { title: 'Preguntas frecuentes y glosario', text: 'Respuestas breves y cada término.', href: '/docs/faq' },
        ],
      },
      { note: 'Con apalancamiento puedes perder tu margen rápido, y en cruzado, más. RXN es software, no asesoramiento.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Mapa del producto',
    description: 'Cada función de RXN con su estado (activa, acceso anticipado, en demo, en desarrollo o planeada) y un enlace a su descripción completa.',
    lead: 'Todo lo que RXN es y será: cada función con su estado y un enlace a su descripción completa.',
    blocks: [
      { note: 'Los planes pueden cambiar. Aquí no hay fechas; cada estado se lee del sitio donde se compila esta página.', tone: 'info' },
      { scheme: 'states', labels: ['Ya funciona', 'Acceso anticipado', 'En modo demo', 'En desarrollo', 'Planeado'], caption: 'Cuántas funciones hay en cada estado en este sitio, contadas de la misma lista que el mapa de abajo.' },
      { h2: 'Ya funciona', id: 'live' },
      { p: 'En rxn.gg hoy, para todos.' },
      { map: 'live' },
      { h2: 'Acceso anticipado', id: 'early' },
      { p: 'Abierto a los primeros usuarios; su funcionamiento aún puede cambiar.' },
      { map: 'early' },
      { h2: 'En modo demo', id: 'practice' },
      { p: 'Funciona en modo demo, con dinero de práctica y precios en vivo; el trading real llega después.' },
      { map: 'practice' },
      { h2: 'En desarrollo', id: 'building' },
      { p: 'Código escrito o en curso, aún no está en rxn.gg. Cada parte explica cómo funcionará.' },
      { map: 'building' },
      { h2: 'Planeado', id: 'planned' },
      { p: 'Descrito por completo para que veas hacia dónde va RXN; el trabajo aún no ha empezado.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Cómo empezar',
    description: 'Del primer vistazo a la primera operación en RXN: practica con {practiceBalance}, conecta una billetera, deposita y activa el trading con la clave de RXN.',
    lead: 'Mira cada mercado sin billetera y practica sin dinero; cuatro pasos te llevan a tu primera operación real.',
    blocks: [
      {
        steps: [
          { title: 'Practica', text: '{practiceBalance} de dinero de práctica con precios en vivo y las mismas reglas.' },
          { title: 'Conecta y deposita', text: 'Una billetera de navegador y USDC de cualquier red a tu cuenta de Hyperliquid.' },
          { title: 'Activa el trading', text: 'Firma la clave de RXN una vez. Por defecto, Guard queda puesto en toda posición que pueda liquidarse.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'El terminal en un teléfono, en modo demo: precios en vivo, sin billetera y sin dinero real.',
        alt: 'El terminal de RXN en un teléfono en modo demo: el mercado, su precio, el gráfico y el libro.',
      },
      { h2: 'Mira sin billetera', id: 'look' },
      { p: 'Abre [rxn.gg/trade](/trade): precios, gráficos, el libro y el screener de cada mercado, en vivo y sin billetera.' },
      {
        more: 'Mercados y vistas',
        body: [{ p: 'El terminal se abre en BTC. Elige cualquier mercado en el buscador o en la pestaña **Mercados**: allí están todos los mercados de cada plataforma de Hyperliquid, con su variación en una hora y en un día, el volumen, el interés abierto (el tamaño de todas las posiciones abiertas), la financiación y el apalancamiento máximo. Tres vistas —**Operar**, **Scalping** y **Análisis**— organizan los bloques según lo que haces; puedes mover, agregar y separar bloques en otra ventana.' }],
      },
      { h2: 'Modo demo', id: 'practice' },
      { p: 'Dinero de práctica con precios en vivo y las mismas reglas que el trading real. [Empieza a practicar](/trade?practice=1).' },
      { note: 'El modo demo abre con los perpetuos de Hyperliquid; las acciones, el oro y el petróleo aún no están.', tone: 'off' },
      {
        more: 'Cómo se ejecuta, la repetición y operar en real',
        body: [
          { p: 'Las ejecuciones siguen las reglas de Hyperliquid: el libro, el deslizamiento, las comisiones ({hlTaker} taker y {hlMaker} maker, más el {feeStd} de RXN), la financiación cada hora y la liquidación. Las posiciones y órdenes te esperan en este navegador cuando vuelves; lo que hizo el mercado mientras no estabas les afecta como lo habría hecho.' },
          {
            ul: [
              '**Ticket** — el propio del modo demo: el importe como margen, tamaño o riesgo, cómo se ejecuta y Solo reducir (en Demo, a mercado).',
              '**Repetición** — reproduce de nuevo el día de ayer, de ×1 a ×60, en una cuenta aparte, junto a tu demo en vivo.',
              '**Grid** — el bot de grid funciona en modo demo. [Grid](/docs/tools#grid).',
              '**Real / Demo** — el interruptor de la cabecera. El modo demo solo se activa si lo eliges: con el interruptor, un enlace de demo o **Empezar en modo demo** en los ajustes; al recargar se mantiene el modo en que estabas; una visita nueva abre en real, o en demo con **Empezar en modo demo**. Tu cuenta demo se conserva siempre.',
            ],
          },
        ],
      },
      { h2: 'Cinco pasos en modo demo', id: 'path' },
      { p: '¿Nuevo en futuros? Cinco pasos cortos en modo demo te llevan de dos botones a un plan que un bot puede seguir.' },
      { note: 'La ruta en demo aún no está activada en este sitio.', tone: 'off', when: '!path' },
      {
        more: 'Los cinco pasos',
        body: [
          {
            ol: [
              '**Primera operación** — elige un importe y luego **Long** o **Short**. Antes de tocar, el ticket muestra lo máximo que puedes perder y lo que pagas.',
              '**Stop** — pon un stop en tu posición y mira el precio al que se cierra. Guard ya está donde una posición puede liquidarse, antes de la liquidación.',
              '**Salida** — cierra la mitad y luego el resto. Cerrar la mitad fija parte del resultado; el resto sigue abierto.',
              '**Plan** — tres líneas: por qué entras, dónde te equivocas y, si quieres, dónde recoges.',
              '**Bot** — inicia un bot en demo: un bot desde una frase toma tu plan con su stop, y su take si lo tiene; un grid se inicia en el ticket; en el móvil, en Bots. Los bots en demo funcionan con RXN abierto. Después, cuando estés listo, conecta una billetera.',
            ],
          },
          { p: 'Cada paso ilumina la parte del terminal de la que trata y queda hecho cuando lo haces ahí. **Saltar** deja un paso para más tarde, la fila de cinco recupera cualquier paso y la cruz cierra la ruta para siempre. En un ordenador es una tarjeta sobre el ticket; en un teléfono, una hoja bajo el gráfico. No aparece en un dispositivo donde ya se conectó una billetera. Todo es dinero de práctica: sin billetera y sin ninguna orden en Hyperliquid.' },
          { h3: 'Plan' },
          { p: 'Junto a las tres líneas del plan, la tendencia de 1 hora, 4 horas y un día: lo que hizo el precio, no un pronóstico. Debajo, lo que cuesta el stop si salta, comisiones incluidas.' },
          {
            ul: [
              'Si la posición aún no tiene stop, «dónde me equivoco» empieza en el precio de Guard, justo antes de la liquidación, y lo sigue hasta que escribes el tuyo: un precio nuevo cuando Guard se mueve, el campo vacío cuando apagas Guard.',
              'La línea bajo el campo dice de quién es el precio. Ahí Guard cierra a mercado, antes de la liquidación, y un precio que salta puede ejecutarse más allá.',
              'Pon tu propio stop más cerca: un stop más allá del precio de Guard, más cerca de la liquidación, no se guarda, porque el precio llega antes a Guard.',
              'Al guardar el plan, el stop va a tu posición abierta, y el take solo si lo diste.',
            ],
          },
        ],
      },
      { h2: 'Conecta una billetera', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet o cualquier billetera de navegador. Tu cuenta de Hyperliquid es la de esa billetera.' },
      {
        more: 'En el teléfono',
        body: [
          { p: 'RXN funciona con las billeteras EVM de tu navegador que se anuncian a la página. Tu cuenta de Hyperliquid es la cuenta de esa dirección de billetera, la misma que ves en app.hyperliquid.xyz.' },
          {
            ul: [
              'En el teléfono, **Conectar billetera** ofrece abrir la página en la que estás dentro del navegador de tu app de billetera — MetaMask, Coinbase, Trust o Bitget con un toque —, donde tu billetera está y se conecta como en una computadora.',
              'Para otra billetera, copia allí el enlace y pégalo en el navegador de la billetera. Tu billetera solo firma; nunca le da su clave a RXN.',
            ],
          },
        ],
      },
      { h2: 'Depositar', id: 'deposit' },
      { p: 'Abre **Depositar** en el menú de la cuenta: cualquier token de cualquier red llega como USDC. RXN no cobra comisión.' },
      {
        more: 'Las vías de entrada, y de salida',
        body: [{ p: 'Abre **Depositar** en el menú de la cuenta o en el ticket: una cuenta sin dinero ve ahí cuatro pasos — **Conecta**, **Añade dinero**, **Activa el trading**, **Opera** — con **Depositar** en el paso en el que está. Envía cualquier token desde cualquier red y llega como USDC a tu cuenta de Hyperliquid, o pasa USDC desde Arbitrum por la vía oficial. [Depositar](/docs/account#deposit). Retira cuando quieras desde el mismo menú: lo firma tu billetera. [Retirar](/docs/account#withdraw).' }],
      },
      { h2: 'Activar trading', id: 'enable' },
      { p: 'Presiona **Activar trading** y firma la clave de RXN, que opera y nunca puede retirar, y el tope de la comisión.' },
      {
        more: 'Qué firmas',
        body: [{ p: 'Firmas la **clave de RXN**, válida por {keyDays} días ({keyDefault} si no eliges otro plazo) y, una sola vez, el tope de la comisión de RXN ({builderCeiling}). RXN cobra menos que ese tope: {feeStd} en la mayoría de las órdenes. [La clave de RXN](/docs/security#key).' }, { p: 'En una cuenta estándar, una línea discreta bajo el botón también ofrece **un solo saldo**: tu USDC funciona entonces en todos los mercados en USDC, y ningún mercado marca $0 mientras tu dinero está en otro sitio. Es opcional y se firma aparte: el trading se activa sin él. [Cuenta unificada](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'Tu primera operación', id: 'first' },
      { p: 'Ingresa el importe y presiona **Long** o **Short**. Un Long a 1× no tiene precio de liquidación, así que no se coloca ningún stop automático.', when: 'simpleOpens' },
      { p: 'Ingresa el importe y presiona **Long** o **Short**.', when: '!simpleOpens' },
      {
        more: 'Paso a paso, y cómo cerrar',
        body: [
          { p: 'En un dispositivo nuevo se abre primero [el ticket simple](/docs/trading#simple): un importe y dos botones, a 1× y en aislado. En un Short, Guard cierra la posición antes de la liquidación, pero un precio que salta —en una apertura, con una noticia— puede pasar de largo. **Avanzado** abre el ticket completo, paso a paso:', when: 'simpleOpens' },
          {
            ol: [
              'Elige un mercado y **Long** (ganas si el precio sube) o **Short** (ganas si baja).',
              'Ingresa **tu dinero** en USDC —el margen—; debajo, en el mismo recuadro, la posición que abre con tu apalancamiento y sus monedas. El menú al final del campo acepta en su lugar el **tamaño de la posición** o **monedas**.',
              'Fija el **apalancamiento** en la cabecera del ticket ({defaultLeverage} si no eliges otro; hasta el máximo del mercado en Hyperliquid, con una confirmación por encima de {consentAbove}), y **Aislado** o **Cruzado** a su lado.',
              'Lee la línea sobre el botón: el precio de liquidación y la comisión completa; el resto, en **Detalles**.',
              'Presiona el botón: dice tu dinero y la posición que abre. En una orden desde el gráfico, primero ves una **revisión**. Tu posición aparece abajo; si puede liquidarse, Guard queda puesto en ella por defecto.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Elige un mercado y **Long** (ganas si el precio sube) o **Short** (ganas si baja).',
              'Ingresa el **margen** en USDC —el dinero que pones— o cambia a tamaño en monedas, o a **Riesgo**: lo máximo que estás dispuesto a perder en tu stop.',
              'Fija el **apalancamiento** ({defaultLeverage} si no eliges otro; hasta el máximo del mercado en Hyperliquid, con una confirmación por encima de {consentAbove}).',
              'Lee la línea sobre el botón: precio de liquidación, costo y lo que pierdes en el stop.',
              'Presiona el botón. En una orden desde el gráfico, primero ves una **revisión**. Tu posición aparece abajo; si puede liquidarse, Guard queda puesto en ella por defecto.',
            ],
            when: '!ticket2',
          },
          { p: 'Para cerrar, presiona **Cerrar** en la posición (o la mitad, o una parte). **Pánico** cierra todas las posiciones y cancela todas las órdenes tras una confirmación. [Trading](/docs/trading).' },
        ],
      },
      { h2: 'Interruptores del ticket', id: 'switches' },
      { p: 'Long o Short y el monto; en **Más opciones**, el tipo de orden e interruptores apagados al inicio: TP, SL, breakeven, trailing, DCA.' },
      {
        more: 'Qué hace cada interruptor',
        body: [
          {
            ul: [
              '**Monto** — tu propio dinero, el margen; debajo, en el mismo recuadro, la posición que abre con tu apalancamiento y sus monedas. El menú de la unidad acepta en su lugar el tamaño de la posición o monedas —la operación sigue siendo la misma— y recuerda tu elección en este dispositivo. 25 · 50 · 75 · 100% son partes de tu dinero disponible.',
              '**La «i» junto al monto** — dice que el monto es tu propio dinero y la posición es el monto × tu apalancamiento.',
              '**Take profit** — un precio o un porcentaje desde tu entrada; hasta 5 objetivos, cada uno cierra una parte igual de lo que ejecute esta orden, junto a tus otras salidas cuando se ejecuta: no se quita ninguna tuya. Varios objetivos van con Mercado o Límite; una entrada Stop lleva un solo take profit.',
              '**Stop loss** — un precio o un porcentaje desde tu entrada; va con la orden. Activado sin precio, la orden espera a que lo escribas.',
              '**Mover el stop al breakeven** — cuando la ganancia de esta operación llega a tu porcentaje, su propio stop pasa a su entrada más ambas comisiones; necesita un stop loss. Lo mueve la página: funciona mientras la página esté abierta.',
              '**Trailing stop** — el propio de Hyperliquid, sobre lo que ejecutó esta orden cuando se ejecuta; sin comisión de RXN. En Más, **Trailing stop** pone uno en una posición que ya tienes.',
              '**Órdenes DCA** — de 2 a 10 órdenes post only, a un paso una de otra en contra de tu entrada, cada una la anterior por tu multiplicador, colocadas como una Escalonada. Cada una lleva tu take profit y tu stop de su propio tamaño, con el stop más allá de la última; la entrada y todas las órdenes DCA se comprueban con tus reglas y tu margen libre antes de enviar nada. Con DCA: un take profit y un stop. Sus ejecuciones pagan a RXN {feeAlgo}. La pérdida en el stop, lo máximo que puedes perder, el precio de liquidación y Guard cuentan la operación entera, con todas las órdenes DCA ejecutadas.',
              '**Solo reducir** — la orden solo puede hacer más pequeña tu posición; su monto es el tamaño de la posición, en dólares o monedas.',
            ],
          },
          { p: 'Antes del botón, una línea con el precio de liquidación y la comisión completa, la de Hyperliquid y la de RXN; el resto, en Detalles; el botón dice las dos cifras: tu dinero y la posición. Junto a Mercado y Límite, Más reúne Escalonada, TWAP, Chase y Stop. Lo que espera una ejecución se pone sobre la ejecución de esa misma orden: si la operación se cierra antes —por su stop, su take profit o tu mano—, no se pone nada en una posición que abras después.' },
        ],
      },
      { h2: 'TWAP y trailing stop de RXN', id: 'own-algos' },
      { p: 'TWAP y trailing pueden ejecutarse en RXN en lugar del exchange: cada parte es una orden normal con la comisión de RXN. Funciona mientras esta pestaña esté abierta.' },
      { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'Cómo los ejecuta RXN',
        body: [{ p: 'Elige RXN en TWAP o trailing en el ticket. Un TWAP se divide en partes a lo largo de su tiempo: cada parte se ejecuta al instante y no más lejos del precio medio del libro que tu límite de precio; lo que una parte no llenó pasa a las siguientes, y la ejecución se detiene en tu límite de pérdida.' }, { p: 'Un trailing stop es un stop normal que RXN sube tras el mejor precio (lo baja en un corto): el stop nuevo se coloca antes de quitar el anterior.' }, { p: 'Cada orden paga a RXN {feeStd} ({feeGrowth} en un mercado HIP-3 en modo crecimiento), igual que una orden manual, y tus límites la revisan como a cualquier orden. Si cierras la pestaña, el TWAP se detiene y el último stop se queda donde está. «Exchange» los ejecuta en la propia Hyperliquid, sin comisión de RXN.' }, { p: 'Un TWAP también se detiene cuando esta pestaña no puede llevarlo durante dos minutos (un ordenador en reposo), cuando RXN pausa el trading o con Panic en cualquier pestaña de este navegador. Una orden cuya respuesta se perdió se busca por su id antes de enviar nada más. Si en un minuto y medio no se puede saber qué hizo, la ejecución se detiene y lo dice: nunca envía una parte junto a otra que pudo haberse ejecutado.' }, { p: 'Cada orden lleva un vencimiento según el reloj de Hyperliquid: una atascada en el camino se rechaza, nunca se ejecuta tarde. Las partes mantienen sus tiempos también en una pestaña en segundo plano. Un trailing stop que termina quita primero su stop sobrante; si no puede, dice que el stop sigue ahí.' }],
      },
      { h2: 'Dónde funciona RXN', id: 'apps' },
      { p: 'Hoy, en cualquier navegador, como app web y en la versión para teléfono; Windows y el bot de Telegram están en acceso anticipado, Android en desarrollo.', when: 'monitor' },
      { p: 'Hoy, en cualquier navegador, como app web y en la versión para teléfono; Windows está en acceso anticipado, Android y el bot de Telegram en desarrollo.', when: '!monitor' },
      {
        more: 'Cada app y su estado',
        body: [{ p: 'rxn.gg funciona en cualquier navegador, en una computadora o un teléfono, y se instala como app web desde [rxn.gg/apps](/apps). La versión para teléfono, la app de Android para Seeker, la app de Windows y el bot de Telegram se describen, cada uno con su estado, en [Teléfono y apps](/docs/apps).' }],
      },
      { h2: 'Hoy', id: 'today' },
      { p: 'rxn.gg/today: qué mirar hoy y tu lista del día.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!today' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**El mercado en una línea** — BTC y su variación, la parte de los mercados que sube y la financiación más extrema con el lado que la paga. Cuando la mayoría de los mercados sube y BTC no baja (o al revés), el mercado tiene una dirección; si no, dice que no la hay — sé selectivo hoy.',
              '**Eventos** — los datos de inflación, empleo y la Fed en EE. UU., los informes de crudo y los resultados de empresas de hoy y de mañana, según tu propio calendario: con la hora cuando el calendario la tiene; si no, antes de la apertura en EE. UU., tras el cierre o solo el día.',
              '**Para mirar hoy** — de tres a cinco mercados entre cripto, acciones, índices y materias primas, ordenados por el índice de actividad del escáner (volumen, movimiento, financiación, interés abierto, niveles), con unos puntos más para un mercado con su propio evento hoy y hasta dos lugares reservados para una acción, un índice o una materia prima en juego.',
              '**Por qué, y dónde se rompe** — un motivo sencillo, las últimas 24 horas en una línea y dónde termina esa situación: pasado el borde lejano de un nivel, o el mínimo (máximo) de cuatro horas tras un gran movimiento — nunca más cerca que el ruido del mercado. Un motivo sin dirección muestra el rango de cuatro horas.',
              'No es una señal para comprar ni vender: **Detalles** muestra las cifras que hay detrás.',
              '**La lectura no cambia** — se toma una vez que llegan los mercados; los precios, los motivos y los gráficos siguen en vivo, y los mercados se quedan donde están hasta que pulsas **Volver a leer**.',
              '**Lista de hoy** — de uno a tres mercados, guardados en este dispositivo: fijados con una ★ en el terminal y en el escritorio de scalping, a un toque del gráfico.',
              '**Mis reglas de hoy** — tu riesgo por operación, tu límite de pérdida diaria y Solo con plan, tal como los fijaste en Mis reglas; **Editar** abre la misma pantalla. Aquí no se impone nada nuevo.',
              '**Gratis** — sin suscripción; los datos son los propios de Hyperliquid.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Cuenta y dinero',
    description: 'Deposita desde cualquier red o desde Arbitrum, retira a cualquier red, la cuenta unificada de Hyperliquid y los swaps y puentes de rxn.gg/bridge con sus comisiones.',
    lead: 'Tu cuenta es tu cuenta de Hyperliquid: RXN te ayuda a fondearla y vaciarla, y nunca retiene el dinero.',
    blocks: [
      {
        steps: [
          { title: 'Deposita', text: 'Cualquier token de cualquier red llega como USDC. RXN no cobra comisión.' },
          { title: 'Opera', text: 'Ese USDC es tu margen. El ticket muestra cuánto está disponible.' },
          { title: 'Retira', text: 'A cualquier red, cuando quieras. Lo firma tu billetera, nunca la clave de RXN.' },
        ],
      },
      {
        flow: [
          { title: 'Cualquier red, cualquier token', text: 'Solana, Ethereum, Base, Arbitrum y muchas más.' },
          { title: 'Relay o Arbitrum', text: 'Una ruta que ves completa antes de firmar.' },
          { title: 'Tu cuenta de Hyperliquid', text: 'USDC, listo como margen.' },
        ],
        caption: 'Un depósito, de punta a punta. Un retiro hace el mismo camino de vuelta, firmado por tu billetera.',
      },
      { h2: 'Tu cuenta de Hyperliquid', id: 'hl-account' },
      { p: 'Cada billetera tiene una cuenta en Hyperliquid, y su USDC es tu margen. [rxn.gg/portfolio](/portfolio) lo muestra todo.' },
      {
        more: 'Saldos en otras plataformas',
        body: [{ p: 'En una cuenta unificada (la mayoría de las nuevas), el mismo USDC también es el margen de las plataformas HIP-3 que liquidan en USDC, como trade[XYZ]. En una cuenta estándar, cada plataforma tiene su propio saldo de USDC: el ticket dice cuánto hay en cada sitio y lo mueve con una sola firma. Una plataforma que liquida en otro token necesita ese token. El terminal muestra tu saldo, lo que está libre y lo que está retenido como margen, en el menú de la cuenta y en [rxn.gg/portfolio](/portfolio): cada saldo, posición, orden, operación, pago de financiación, depósito y retiro, leído directamente de Hyperliquid.' }],
      },
      { h2: 'Cuenta unificada', id: 'unified' },
      { p: 'La mayoría de las cuentas nuevas son unificadas: un saldo por token y nada que mover entre “spot” y “perpetuos”.' },
      {
        more: 'Cómo se calcula el margen',
        body: [{ p: 'En una cuenta **unificada** hay un saldo spot por token, y el USDC de ese saldo es el margen para los perpetuos de Hyperliquid y para las plataformas HIP-3 que liquidan en USDC. Lo disponible es el saldo menos lo que retienen las posiciones y órdenes abiertas. RXN lee en qué modo está tu cuenta y calcula el margen como lo hace Hyperliquid.' }],
      },
      {
        more: 'En una cuenta estándar',
        when: 'trading',
        body: [
          { p: 'Cuando el saldo propio de un mercado está vacío y tu USDC está en otro sitio, el ticket dice cuánto hay en cada lugar y lo trae con una sola firma. Funciona en todos los mercados: acciones, índices, oro y los perpetuos de Hyperliquid.' },
          { ul: ['**Un solo saldo** pasa toda la cuenta a unificada, así que no habrá nada más que mover. Hyperliquid lo recomienda a la mayoría y lo limita a {unifiedActions} acciones al día, así que sigue en estándar si usas bots de alto volumen. RXN nunca lo ofrece a su dirección de builder: Hyperliquid solo paga comisiones de builder en estándar.', '**Mover** envía cualquier importe, o todo, desde tu cuenta principal, spot u otra plataforma a ese mercado. No cambia nada más y RXN no cobra comisión.'] },
          { p: 'Las dos cosas las firma tu billetera, y solo cuando tú lo pides. La clave de RXN no firma ninguna.' },
        ],
      },
      { h2: 'Depositar', id: 'deposit' },
      { p: 'Abre **Depositar** en el menú de la cuenta: cualquier token de cualquier red, o USDC desde Arbitrum por la vía oficial.' },
      { note: 'Si envías menos de {arbitrumMin} al puente de Hyperliquid en Arbitrum, se pierde: Hyperliquid no lo acredita.', tone: 'warn' },
      { note: 'El depósito desde cualquier red a través de Relay no está activado en este sitio.', tone: 'off', when: '!bridge' },
      {
        more: 'Las dos vías, su tiempo y sus comisiones',
        body: [
          { scheme: 'money', labels: ['Tu wallet en Arbitrum', 'Tu cuenta de Hyperliquid', 'Depósito · desde {arbitrumMin} · ~1 min', 'Retiro · comisión {hlWithdrawFee} · ~5 min'], caption: 'La vía oficial en ambos sentidos: tu wallet firma cada uno, la comisión de retiro es de Hyperliquid y RXN no cobra nada.' },
          { p: 'Con una billetera conectada, **Depositar** se abre en una sola tarjeta. Si ya tienes dinero en tu cuenta de Hyperliquid, **Operar aquí** activa el trading sin depositar. Si el dinero está en tu billetera, RXN lee Arbitrum, Base, Ethereum, Solana y las demás redes que admite, cotiza el saldo más barato (USDC primero) y ofrece **Mover $100 y operar**, con el coste, el mínimo que llega, el tiempo y el número de firmas a la vista antes de pulsar. El trading se activa en el mismo flujo y el ticket se abre con el dinero que llegó. Las demás formas están en **Otras formas**.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Vía', 'Desde', 'Qué llega', 'Tiempo', 'Comisiones'],
              rows: [
                ['**Cualquier red** (Relay)', 'Cualquier token en cualquier red que cubra Relay: Solana, Ethereum, Base, Arbitrum, Robinhood Chain y muchas más', 'USDC en tu cuenta de Hyperliquid', 'Normalmente de segundos a minutos', 'RXN 0. La comisión de Relay y la de red se muestran antes de firmar'],
                ['**Arbitrum · oficial**', 'USDC en Arbitrum', 'USDC en tu cuenta de Hyperliquid', 'Alrededor de un minuto', 'RXN 0. Gas de Arbitrum en ETH. Mínimo {arbitrumMin}'],
              ],
            },
          },
          { p: 'Con **Cualquier red** eliges la red y el token, ingresas el monto y firmas una vez (dos, cuando un token necesita primero una aprobación). Un solver paga el USDC en tu cuenta; si la orden no se ejecuta, se reembolsa en la red de origen. El primer depósito en una cuenta nueva de Hyperliquid incluye la activación única de $1 de la propia Hyperliquid.', when: 'bridge' },
          { p: 'La ventana no te deja enviar menos de {arbitrumMin} al puente de Hyperliquid en Arbitrum.' },
        ],
      },
      {
        more: 'Desde un exchange, y monedas como BTC',
        body: [
          { p: 'Desde un exchange, retira USDC a la dirección de tu billetera en Arbitrum (u otra red) y luego deposita como se indica arriba. Nunca envíes desde un exchange directamente al contrato del puente de Hyperliquid: Hyperliquid acredita al remitente, y el remitente sería el exchange.' },
          { p: 'BTC, ETH, SOL nativos y otras monedas también pueden entrar a través de **Unit**, la capa de activos de Hyperliquid, como UBTC, UETH y USOL en spot. RXN conserva esa vía en su código, pero muestra las dos de arriba, que te dan USDC —el margen— directamente.' },
        ],
      },
      { h2: 'Correo y tarjeta', id: 'email-card' },
      { p: '¿Sin billetera? **Continuar con correo** abre una que es tuya, y **Pagar con tarjeta** compra USDC en ella.' },
      { note: 'El acceso con correo y el pago con tarjeta no están activados en este sitio.', tone: 'off', when: '!privy' },
      {
        more: 'Cómo funciona y cuánto cuesta',
        body: [
          {
            ul: [
              '**Acceso** — escribe tu correo y los seis dígitos que recibes, o usa Google. La primera vez se crea una billetera para ti y sigue siendo la misma. En RXN para Android solo se ofrece el correo.',
              '**La billetera es tuya** — su clave la guarda sellada Privy, nunca RXN. No tiene ventana propia, así que solo se firma en silencio lo que acabas de pulsar: la clave de trading de RXN, la comisión de RXN y el movimiento de la tarjeta. Todo lo demás se muestra antes en la ventana de RXN, con el importe y el destinatario. **Exportar clave** en la cuenta muestra la clave, y con ella la billetera se abre en MetaMask o Rabby.',
              '**Un segundo paso** — tu correo abre la billetera, así que quien pueda leer tu bandeja también podría abrirla. Antes de que salga dinero de la cuenta, antes de activar el trading en un navegador y antes de mostrar la clave, RXN pide un código de una app de autenticación.',
              'RXN te pide añadirlo justo después de tu primer inicio de sesión; hasta entonces no entra dinero en la billetera ni sale de la cuenta, y la clave no se muestra. Los retiros van a una dirección que escribes.',
              '**Pago con tarjeta** — elige un importe y se abre la ventana de MoonPay: muestra su propia comisión y acepta la tarjeta. En el primer pago MoonPay verifica tu identidad. Los USDC llegan a tu billetera en Arbitrum en minutos. Donde también se ofrece Meld, elígelo encima del importe para pagar en dólares o euros: su ventana funciona igual.',
              '**A tu cuenta, sin gas** — cuando llegan los USDC, un botón con el importe los mueve: una firma, y en segundos están en tu cuenta de Hyperliquid. Nada se mueve solo. El coste se ve antes de pagar: alrededor de un centavo, o alrededor de $1.20 la primera vez, con el $1 que Hyperliquid cobra por una cuenta nueva incluido. RXN no cobra comisión. El pago con tarjeta se oculta donde RXN no se ofrece; MoonPay decide qué tarjetas y países atiende.',
            ],
          },
        ],
      },
      { h2: 'Retirar', id: 'withdraw' },
      { p: 'Abre **Retirar**, junto a Depositar. Lo firma tu billetera; RXN no puede detener ni retener un retiro.' },
      {
        more: 'Las dos vías, su tiempo y sus comisiones',
        body: [
          { p: 'La ventana muestra cuánto puedes retirar ahora: lo que las posiciones y órdenes abiertas retienen como margen se queda. Dos pestañas:', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Vía', 'Hacia', 'Tiempo', 'Comisiones'],
              rows: [
                ['**Cualquier red** (Relay)', 'Cualquier red y token que cubra Relay, a tu propia billetera o a otra dirección', 'Normalmente de segundos a minutos', 'RXN {bridgeBridge} cuando USDC pasa a USDC en otra red, {bridgeSwap} cuando cambia el token. Las comisiones de Relay y de red se muestran antes de firmar'],
                ['**Arbitrum · oficial**', 'USDC en Arbitrum, a la misma billetera', 'Unos 5 minutos', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Tu billetera firma el retiro: la clave de RXN no puede hacerlo. Si el monto supera lo disponible, la ventana indica cuánto está libre y que cerrar o reducir una posición libera más.', when: 'withdraw' },
          { note: 'En una cuenta unificada, Relay ve el USDC spot como un activo distinto, así que un retiro de USDC a USDC puede cotizarse con la tarifa de swap. La cotización indica la comisión de RXN antes de firmar.', tone: 'info', when: 'withdraw' },
          { p: 'También puedes retirar siempre en app.hyperliquid.xyz con la misma billetera.' },
        ],
      },
      { h2: 'Puente y swap', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) mueve tokens entre redes y hacia Hyperliquid, con cada comisión a la vista antes de firmar.', when: 'bridge' },
      { note: 'rxn.gg/bridge no está activado en este sitio.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'Las rutas y la comisión de RXN en cada una',
        body: [
          { p: 'Swap en una red, puente entre redes, depósito en tu cuenta de Hyperliquid o retiro desde ella, por las rutas de Relay, en la propia ventana de RXN.' },
          {
            table: {
              head: ['Ruta', 'Ejemplo', 'Comisión de RXN', 'Sobre {exBridgeSize}'],
              rows: [
                ['Depositar en Hyperliquid', 'Cualquier token → USDC en tu cuenta', '0', '$0'],
                ['Puente: el mismo token a otra red', 'USDC en Base → USDC en Arbitrum', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Swap: cambia el token', 'ETH → USDC en Base; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'La comisión propia de Relay, las comisiones de red, el gas en la otra red, el impacto en el precio, el costo total y el mínimo que recibirás se muestran línea por línea antes de firmar. Primero las redes principales —Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum— y cualquier otra red que cubra Relay, con el buscador. **Tus transferencias** lista cada orden que tu billetera hizo en Relay, aquí o en otro lugar: completada, en curso, fallida o reembolsada.' },
        ],
      },
      {
        more: 'Lo que RXN verifica antes de que firmes',
        body: [
          { p: 'RXN no da nada por hecho solo porque lo diga Relay. Antes de que tu billetera vea un paso, RXN lo decodifica y rechaza toda la ruta si algún paso hace algo que no puede leer:' },
          {
            ul: [
              'una aprobación solo por el monto y solo al siguiente contrato;',
              'un depósito en el contrato de depósito de Relay por exactamente el monto, contigo como depositante;',
              'un swap reconstruido byte a byte: la comisión de Relay dentro de su límite, el contrato de swap tomado del propio registro de 0x, el mínimo que recibes al menos igual al mostrado y la salida hacia ti;',
              'en Solana, solo el programa de Relay o Jupiter, tú como única autoridad, sin comisión de plataforma oculta, la salida a tu propia cuenta y una comisión de prioridad de hasta 0.005 SOL;',
              'desde Hyperliquid, exactamente el monto al contrato de depósito de Relay;',
              'una dirección de Bitcoin verificada por su checksum; los contratos de Relay fijados en el código de RXN, nunca tomados de la respuesta de Relay;',
              'un impacto en el precio superior al 30% o un mínimo inferior al 90% de lo que Relay dice que llega: rechazado.',
            ],
          },
          { p: 'Límites: no hay swaps en una red donde 0x no tiene ruta (HyperEVM tiene puentes y depósitos, pero no swaps); Bitcoin solo como destino; Tron, TON y XRP no están cubiertos.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'HYPE y USDC entre Elysium, tu cuenta de Hyperliquid y otras redes en [rxn.gg/bridge](/bridge), a través de Relay.', when: 'bridgeElysium' },
      { note: 'Elysium en rxn.gg/bridge está en construcción y no está activado en este sitio.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Para salir de Elysium ves dos precios antes de firmar: una ruta rápida por Relay y el puente propio de Elysium.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'Qué es Elysium, cómo salir y la comisión de RXN',
        body: [
          { p: 'Elysium es la L2 de Kinetiq sobre Hyperliquid, red 99901, con HYPE como gas. La red 1339 de Vulcan Forged también se llama Elysium: es otra red.' },
          { p: 'Para salir de Elysium hay dos caminos, y la cotización muestra ambos antes de firmar. El rápido es de Relay: un solver te paga al momento en la otra red y cobra su precio por ello —la cifra de la propia cotización, con una línea amarilla cuando supera el {elysiumExitWarn}—. Una ruta desde Elysium o hacia Elysium que te costaría más del {elysiumMaxLoss} no se ofrece. El puente propio de Elysium tarda unos {elysiumExitDays} días y no cobra por la rapidez; RXN no lo envía por ti.' },
          { p: 'La comisión de RXN es la del puente: 0 hacia tu cuenta de Hyperliquid, {bridgeBridge} cuando HYPE o USDC va al mismo token en otra red, {bridgeSwap} cuando el token cambia. Un swap en Elysium pasa solo por 0x, con su contrato leído del propio registro de 0x allí; cada paso se verifica antes de firmar, como en cualquier red.' },
        ],
      },
      { h2: 'Ganar', id: 'earn' },
      { p: '[rxn.gg/earn](/earn): los pools de Hyperliquid — HLP, staking de HYPE, vaults de traders — cada uno con su rendimiento, bloqueo y riesgo.', when: 'earn' },
      { note: 'rxn.gg/earn aún no está activado en este sitio.', tone: 'off', when: '!earn' },
      { note: 'Depósitos y staking se abrirán en RXN tras una prueba en testnet. Hasta entonces, el botón de cada pool lo abre en Hyperliquid.', tone: 'warn', when: 'earn' },
      {
        more: 'Los pools, sus bloqueos y cómo se cuentan las cifras',
        body: [
          {
            ul: [
              '**HLP** — el vault propio de Hyperliquid: crea mercado y asume las liquidaciones. Su cifra son sus últimos 30 días tal como fueron, con el mismo ritmo en un año al lado. Puedes retirar 4 días después de tu último depósito. Riesgo: medio.',
              '**Staking de HYPE** — respalda a un validador y recibe recompensas en HYPE, a la tasa que Hyperliquid fija según el total en staking, menos la comisión del validador. Tu stake sigue en HYPE, así que su valor en dólares se mueve con el precio de HYPE; salir lleva 1 día para retirarlo del validador y 7 días en la cola, con como máximo 5 retiros esperando a la vez. Riesgo: medio.',
              '**Vaults de traders** — todos los vaults abiertos entre los más grandes con al menos un mes, del mayor al menor; una pérdida se ve igual que una ganancia: los últimos 30 días de cada uno para un depositante, ya sin el 10% de ganancias del líder, nunca convertidos en un año. Puedes retirar 1 día después de tu último depósito. Riesgo: alto.',
              '**Un bloqueo por vault** — cada nuevo depósito vuelve a bloquear todo el monto en ese vault.',
            ],
          },
          { p: 'Tus depósitos, lo que ganaron y lo que puedes retirar ahora se leen de los datos públicos de Hyperliquid para la dirección conectada; no se firma nada. Resultados pasados, no una promesa: un pool puede perder dinero.' },
        ],
      },
    ],
  },

  trading: {
    title: 'Trading',
    description: 'Órdenes, el ticket simple, apalancamiento hasta el máximo de cada mercado, margen, liquidación, Guard, financiación, horarios y fines de semana en RXN.',
    lead: 'Un solo ticket para todo Hyperliquid: antes de enviar, ves el costo, la liquidación y lo que arriesgas.',
    blocks: [
      {
        steps: [
          { title: 'Elige un mercado y un lado', text: '**Long** gana si el precio sube; **Short**, si baja.' },
          { title: 'Escribe el monto', text: 'Tu propio dinero; debajo, la posición que abre. El apalancamiento empieza en {defaultLeverage}.' },
          { title: 'Lee la línea y envía', text: 'Sobre el botón: precio de liquidación y comisión; el resto, en **Detalles**.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'El ticket en BTC: Long o Short, tu dinero y la línea sobre el botón.',
        alt: 'El ticket de RXN en BTC: margen aislado a 5× y el interruptor de Guard, Long y Short, la tendencia de una hora, cuatro horas y un día, $250 de tu propio dinero y debajo, en el mismo recuadro, la posición que abre a 5× con sus monedas, partes rápidas del 25 al 100 %, Más opciones, la línea con el precio de liquidación y la comisión, con la parte de RXN, y el botón Long con tu dinero y la posición.',
      },
      { h2: 'Horarios y fines de semana', id: 'hours' },
      { p: 'Todo se opera las 24 horas, también las acciones de EE. UU.: su precio se mueve aunque cierre la bolsa de Nueva York.' },
      { note: 'En la apertura, una acción puede saltar más allá de tu stop. Entonces el stop se ejecuta al siguiente precio.', tone: 'warn' },
      {
        more: 'Horario de la bolsa y calendario de eventos',
        body: [
          { p: 'Los perpetuos en Hyperliquid se operan a toda hora, todos los días, incluidas las acciones y los índices de EE. UU., aun cuando la Bolsa de Nueva York está cerrada (abre de 09:30 a 16:00, hora de Nueva York, en días hábiles). El terminal muestra si la NYSE está abierta, sus feriados y sus cierres anticipados.' },
          { p: 'El **calendario** junto al ticket lista lo que mueve los mercados además de cripto: resultados de empresas, la inflación de EE. UU. (CPI) y los informes de empleo a las 08:30, hora de Nueva York, y las decisiones de la Reserva Federal a las 14:00. Antes de un evento, el ticket te avisa y sugiere un apalancamiento más bajo: {eventEarnings} durante resultados, {eventMacro} durante un informe macro, {eventClosed} durante una sesión cerrada. Es una sugerencia, no un pronóstico.' },
        ],
      },
      { h2: 'Órdenes', id: 'orders' },
      { p: '**Mercado** se ejecuta al instante, **Límite** espera a tu precio y **Stop** se activa cuando el precio alcanza tu disparador.' },
      {
        more: 'Cada tipo de orden y tres formas de fijar el tamaño',
        body: [
          {
            table: {
              head: ['Orden', 'Qué hace'],
              rows: [
                ['Mercado', 'Se ejecuta ahora a los mejores precios del libro, dentro de un {marketSlippage} del precio medio; lo que no puede ejecutarse ahí se cancela.'],
                ['Límite', 'Espera a tu precio. **GTC**: hasta que se ejecute o se cancele; **IOC**: ejecuta lo que puede ahora y cancela el resto; **Post only**: solo queda en el libro, nunca toma liquidez (si la colocas tú, no le paga nada a RXN).'],
                ['Stop', 'Se convierte en una orden de mercado (o límite) cuando el precio alcanza tu disparador.'],
                ['TP / SL', 'Take profit y stop loss adjuntos a la orden, para la parte que abre. Con una posición abierta en el mercado, el ticket también fija el TP/SL de la propia posición, entera o por partes, sin una orden nueva.'],
                ['Solo reducir', 'Solo puede reducir tu posición, nunca abrirla ni invertirla.'],
              ],
            },
          },
          { p: 'Junto a Mercado y Límite, **Más** reúne Escalonada, TWAP, Chase, Stop y un trailing stop sobre tu posición. [Herramientas](/docs/tools).', when: 'ticket2' },
          { p: '**Algos** reúne Chase, Scale, un trailing stop y TWAP. [Herramientas](/docs/tools).', when: '!ticket2' },
          { p: 'Puedes dimensionar una orden de tres formas: **Margen** (los USDC que pones, comisiones incluidas), **Tamaño** (en monedas) o **Riesgo** (lo que pierdes si tu stop loss se ejecuta a su precio: el ticket calcula el tamaño; un gap más allá del stop puede costar más). La orden mínima de Hyperliquid es de {minOrder}.', when: '!ticket2' },
          { p: 'Ingresas el importe de tres formas, desde el menú al final del campo: **Mi dinero** (el margen, los USDC que pones), **Tamaño de la posición** (tu dinero por el apalancamiento) o **Monedas**. 25 · 50 · 75 · 100% son partes de tu dinero disponible. Dimensionar por **Riesgo** sigue en el ticket del modo demo. La orden mínima de Hyperliquid es de {minOrder}.', when: 'ticket2' },
          { p: 'En un mercado que cotiza en varias plataformas, una línea bajo el importe dice dónde entrar con tu tamaño cuesta menos, con la comparación al lado. [La mejor plataforma](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'El ticket simple', id: 'simple' },
      { p: 'Un campo para el monto y dos botones: “Comprar NVDA por $50”, a 1× y en aislado.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'En este sitio el dinero real opera en el [nuevo ticket](/docs/start#switches), y el ticket simple se abre en modo demo.', when: 'simpleDemo' },
          { note: 'El ticket simple no está activado en este sitio.', tone: 'off', when: '!simple' },
          { p: 'Para una primera operación, el ticket completo pide demasiado. El ticket simple deja un solo campo —cuánto pones— y dos botones, **Comprar** y **Vender** (**Long** y **Short** en cripto), en la computadora y en el teléfono.' },
          {
            ul: [
              '**Bajo el botón, tres líneas** — cuánto puedes perder, cuánto pagarás en comisiones y si la bolsa de origen del mercado está cerrada.',
              '**Seguro por defecto** — apalancamiento 1×, margen aislado y una orden de mercado dentro del deslizamiento habitual: lo más que puedes perder es lo que pones, con la comisión de apertura.',
              '**Guard solo donde hay liquidación** — Una compra a 1× no tiene precio de liquidación, así que no se coloca ningún stop automático. Una venta sí lo tiene, cerca del doble del precio de entrada. En una venta, Guard cierra la posición antes de la liquidación, pero un precio que salta —en una apertura, con una noticia— puede pasar de largo. Si desactivaste Guard en ese mercado, **Activar** está a un toque.',
              '**Los campos pro, a un toque** — tipo de orden, apalancamiento, TP/SL y tamaño en monedas abren el ticket completo; las cifras son las mismas en ambos.',
              '**Para quién** — para quien empieza con perpetuos y para quien quiere una acción a 1×, como en la app de un bróker.',
              '**Un teléfono sin billetera** — en lugar de los dos botones, primero **Probar en Demo** y debajo **Conectar billetera**; el importe y sus líneas siguen arriba.',
            ],
          },
        ],
      },
      { h2: 'Orden inteligente', id: 'smart' },
      { p: 'En la pestaña Mercado, tres formas de ejecutar la misma orden — Pasiva, Balanceada, Urgente —, cada una con su precio total para tu tamaño antes de pulsar.' },
      {
        more: 'Las tres formas y lo que cuesta cada una',
        body: [
          {
            table: {
              head: ['Forma', 'Qué envía', 'Compromiso'],
              rows: [
                ['Pasiva', 'Una orden post only al mejor bid (al mejor ask si vendes)', 'Comisión maker de Hyperliquid; espera y puede no ejecutarse nunca si el precio se aleja'],
                ['Balanceada', 'Chase: post only al mejor precio, siguiéndolo hasta un {chaseCap}; tras {smartTake} segundos lo que quede va a mercado, nunca más allá de ese precio', 'Comisiones maker mientras espera, taker en lo que toma; funciona mientras la página está abierta'],
                ['Urgente', 'Una orden a mercado ahora, dentro del {marketSlippage} del precio medio', 'Se ejecuta ya; la comisión taker y el deslizamiento'],
              ],
            },
          },
          { p: 'Cada forma es un botón con su precio total en dólares para el tamaño que escribiste y el libro del momento; bajo la elegida, una línea dice cuán segura es la ejecución y la comisión de RXN.' },
          {
            ul: [
              'Tras la «i» junto a «Cómo se ejecuta»: el precio total en puntos básicos, el precio de ejecución y las comisiones de Hyperliquid y de RXN de cada forma.',
              'Equilibrada muestra un rango: desde todo esperando al mejor precio hasta todo tomado al final con el mismo libro.',
              'Si el libro es demasiado fino para el tamaño, el botón lo dice en lugar de un número. La tarifa de RXN de cada forma es la de [Comisiones](/docs/fees).',
            ],
          },
          { p: 'Hasta que elijas, el ticket envía una orden a mercado, como siempre; tu elección se guarda en este dispositivo. Balanceada es un chase, así que no lleva TP/SL ni tamaño por riesgo; para un chase con tu propio peor precio y tiempo, usa Chase en **Más opciones**. Es una comparación, no un consejo: el libro puede moverse antes de que la orden se ejecute.' },
        ],
      },
      { h2: 'Apalancamiento y margen', id: 'leverage' },
      { p: 'El apalancamiento multiplica tu margen: con {exMargin} a {exLeverage} abres una posición de {exSize}, y con ella crecen las ganancias y las pérdidas.' },
      { scheme: 'leverage', labels: ['Tu margen · {exMargin}', 'Tu posición · {exSize}', 'Apalancamiento {exLeverage}'], caption: 'Cada mercado tiene su propio máximo. Por encima de {consentAbove}, el ticket te pide confirmarlo una sola vez.' },
      {
        more: 'Margen aislado y cruzado',
        body: [
          { p: 'RXN ofrece el máximo propio de cada mercado en Hyperliquid; empieza en {defaultLeverage}, y por encima de {consentAbove} el ticket te pide marcar “Entiendo” una vez.' },
          { p: 'En el ticket escribes tu propio dinero, el margen; debajo aparecen la posición que abre y sus monedas. Por debajo de la posición mínima de Hyperliquid, {minOrder}, el ticket te dice cuánto de tu dinero abre una con tu apalancamiento.' },
          {
            ul: [
              '**Aislado** — la posición arriesga solo su propio margen. Puedes agregar o quitar margen con ±. Es el modo predeterminado.',
              '**Cruzado** — la posición usa toda tu cuenta; una posición perdedora puede llevarse el resto de la cuenta con ella.',
              'Algunos mercados HIP-3 solo admiten margen aislado. Una posición conserva el modo con el que se abrió.',
            ],
          },
        ],
      },
      { h2: 'Liquidación', id: 'liquidation' },
      { p: 'Si las pérdidas reducen tu margen hasta el nivel de mantenimiento, Hyperliquid cierra la posición y pierdes el margen.' },
      {
        more: 'Cómo se fija el precio de liquidación',
        body: [{ p: 'El margen de mantenimiento es la mitad del margen inicial al apalancamiento máximo del mercado. Cuando las pérdidas reducen el margen hasta ese nivel, Hyperliquid cierra la posición: eso es la **liquidación**. El ticket y la posición muestran el precio de liquidación; con margen cruzado es una estimación (≈), porque depende del resto de la cuenta. RXN te avisa cuando una posición ha recorrido el {riskWay} del camino hacia la liquidación.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: '**Guard** es un stop que RXN coloca por ti al {guardWay} del camino a la liquidación: si pierdes, conservas parte del margen.' },
      { scheme: 'guard', labels: ['Entrada', 'Guard · {guardWay} del camino', 'Liquidación'], caption: 'El precio cae, Guard cierra la posición en su línea y lo que queda del margen sigue siendo tuyo.' },
      { note: 'Guard es una orden stop, no una garantía: en un mercado rápido o al abrir tras un fin de semana, el precio puede saltarlo.', tone: 'warn' },
      {
        more: 'Dónde se coloca Guard y cómo sigue a tu posición',
        body: [
          { p: 'Cuando abres una posición que puede liquidarse, RXN coloca en Hyperliquid una orden stop market de solo reducir por toda la posición, al {guardWay} del camino entre tu entrada y tu precio de liquidación, nunca a menos de un {guardRoom} del precio de liquidación. Si el precio salta más allá de ella, la posición se cierra al siguiente precio, o se liquida.' },
          {
            ul: [
              'Activado por defecto, en todos los mercados. Desactívalo para un mercado con un toque; tu dispositivo lo recuerda.',
              'Sigue a tu posición: cuando agregas margen o cambias el apalancamiento o el tamaño, RXN lo mueve, mientras RXN esté abierto con el trading activado.',
              'Es una orden en Hyperliquid: se queda ahí aunque cierres RXN.',
              'Su ejecución paga la comisión de RXN de un cierre ({feeStd}; {feeGrowth} en un mercado en modo de crecimiento). El historial la marca como “Cerrada por Guard”.',
            ],
          },
        ],
      },
      { h2: 'Límite diario de la cuenta', id: 'day-limit' },
      { p: 'Un límite al día para toda la cuenta: pérdida, volumen, apalancamiento — para ti, tus algoritmos, bots y agentes.' },
      {
        more: 'Qué detiene y qué nunca detiene',
        body: [
          {
            ul: [
              '**Lo fijas una vez** — en el ticket, para esta cuenta en este dispositivo: lo máximo que puede perder en un día, lo máximo que puede operar y el apalancamiento máximo. Cada parte es opcional.',
              '**Un solo cómputo** — operaciones cerradas, comisiones y financiación de cada ejecución desde la medianoche en tu dispositivo, opere quien opere: tú, un algoritmo, el grid o tu agente. Una posición abierta cuenta al cerrarse.',
              '**Cuando se alcanza** — no se abre nada nuevo hasta la medianoche, ni desde el ticket ni desde un algoritmo, el grid o un agente. El ticket dice por qué y, antes de eso, cuánto queda.',
              '**Un Chase o un grid ya en marcha** — ven el límite alcanzado hasta {dayAlgoLag} segundos más tarde que una orden que envías tú.',
              '**Una salida nunca se bloquea** — cierres, cancelaciones, órdenes de solo reducir, stops, Guard y Pánico siempre pasan. RXN no cancela por ti las órdenes que ya están en el libro.',
              '**Más estricto al instante, más flexible mañana** — un límite más bajo rige de inmediato; uno más alto, o desactivarlo, desde la próxima medianoche.',
              '**Tu agente** — el ticket te da una línea para su configuración (`RXN_MCP_DAY_LIMIT`), y `get_mandate` muestra cuánto queda.',
              '**Sus límites** — es una regla de RXN, no de Hyperliquid: una orden colocada con tu billetera en la propia app de Hyperliquid no la ve, y un gap aún puede costar más que el límite.',
            ],
          },
        ],
      },
      { h2: 'Financiación', id: 'funding' },
      { p: 'Cada hora, los longs pagan a los shorts o los shorts a los longs. El ticket muestra cuánto pagaría o recibiría tu posición.' },
      {
        more: 'Para qué sirve la financiación y cuándo avisa RXN',
        body: [{ p: 'Los perpetuos no vencen; en su lugar, cada hora los longs pagan a los shorts, o los shorts a los longs, una **tasa de financiación** que mantiene el perpetuo cerca del precio del activo. El bloque Financiación compara mercados. RXN te avisa cuando la financiación en contra de tu posición llega a {fundingAlert} por hora (alrededor del 88% anual).' }],
      },
      { h2: 'Confirmaciones e interruptores de seguridad', id: 'confirm' },
      { p: 'El ticket rechaza una orden cuyo costo se llevaría más del {costShare} del margen. **Pánico** cierra todo tras una confirmación.' },
      {
        more: 'Todos los controles e interruptores',
        body: [
          {
            ul: [
              '**La línea honesta** — sobre el botón: el precio de liquidación, el costo, lo que pierdes en el stop y el costo total de la operación.',
              '**Revisión del costo** — si las comisiones de ida y vuelta, el impacto en el precio y un día de financiación se llevarían más del {costShare} del margen, el ticket rechaza la orden y pide un apalancamiento más bajo.',
              '**Revisión** — las órdenes creadas en el gráfico abren una revisión con “Comisión · Liq. · En riesgo” antes de enviarse.',
              '**Trading con un clic** — envía órdenes desde el gráfico, el libro o una tecla sin revisión, salvo la primera orden de un ticket rellenado desde un enlace. Se desactiva al recargar.',
              '**Configuración** (el engranaje) — pide confirmar cada apertura o cierre, y “Mantener para cerrar todo” para Pánico.',
              '**Pánico** — cierra todas las posiciones, cancela todas las órdenes y detiene todos los TWAP, tras una confirmación.',
              '**Un libro lejos del oráculo** — si Hyperliquid rechaza un cierre a mercado porque el precio está demasiado lejos de su oráculo, el mismo cierre vuelve a ir como límite reduce-only en el libro, para «Cerrar» en la fila, «Pánico» y «Detener todo y cerrar las posiciones de los bots».',
            ],
          },
          { h3: 'Un libro lejos del oráculo' },
          { p: 'La línea dice qué sigue abierto hasta que se ejecute.' },
          {
            ul: [
              'Solo a menos del 1 % del mark: si el libro está más lejos, no se deja ningún límite y la línea dice por qué. Un nuevo cierre sustituye el límite dejado antes: uno por posición, nunca más grande que ella.',
              'Una copia cierra igual, solo sus propias monedas. El nuevo límite es el mayor de los dos: un «Cerrar» del 25 % después de cerrar toda la posición mantiene el total, y la línea dice ambos tamaños.',
              'En una pestaña, dos cierres en el mismo mercado van por turnos. Entre pestañas y ventanas, cada uno vuelve a leer las órdenes justo antes de enviar su límite y no pone otro junto al que ya está: eso reduce el margen, pero no lo cierra del todo, y la marca reduce-only de Hyperliquid sigue sin ejecutar más que la posición.',
              'Mientras el límite de una copia espera en el libro, la copia no envía cierres a mercado allí: ese límite se retira primero, y el cierre va cuando Hyperliquid ha dicho cuánto se ejecutó.',
              'Cuando no se deja ningún límite, «Detener todo y cerrar las posiciones de los bots» dice por qué: el libro demasiado lejos del mark, el libro sin leer o el límite anterior sin retirar. La guardia nocturna del agente (MCP) sustituye su propio límite del mismo modo.',
              '**Detener todo y cerrar las posiciones de los bots** deja en el libro el límite de una copia: es el cierre de esa copia, y la línea dice que espera allí. Si ese límite cubre solo una parte de las monedas de la copia, el resto va a mercado; si también se rechaza allí, un único límite nuevo ocupa su lugar para todas las monedas de la copia, nunca más.',
              'Si las órdenes no se pueden leer, nada de una copia va a mercado, y la línea lo dice. **Detener todo** sin cerrar también deja en el libro el límite de una copia, y lo dice.',
              'Si el límite de una copia ya salió del libro y sus ejecuciones aún no se han leído, esas monedas no van a mercado, y la línea lo dice. Un límite que Hyperliquid dice no haber colocado no ejecutó nada.',
              'Uno que Hyperliquid dice ejecutado, cuyas ejecuciones no se leen en 10 minutos, cuenta como ejecutado a su propio precio, y su comisión llega cuando se lee la ejecución: sin la palabra de Hyperliquid no se inventa ninguna operación.',
              'Si las órdenes no se pueden volver a leer justo antes de enviar un límite nuevo, se envía igualmente y la línea lo dice. Un cierre que se cuelga retiene su mercado 30 segundos como máximo.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Mercados',
    description: 'Todos los mercados de RXN (cripto, acciones de EE. UU., índices, pre-IPO, oro, petróleo, divisas), spot y perpetuos, resultados, la mejor plataforma, canastas y pares.',
    lead: 'Todos los mercados de Hyperliquid en un solo lugar, con herramientas para operar acciones, oro y divisas a toda hora.',
    blocks: [
      {
        steps: [
          { title: 'Encuentra el mercado', text: 'Busca por nombre o explora una clase: acciones, oro, divisas, cripto.' },
          { title: 'Compara sus plataformas', text: 'La misma acción puede operarse en varias plataformas.' },
          { title: 'Revisa el calendario', text: 'Los resultados y las sesiones cerradas se marcan antes de operar.' },
        ],
      },
      {
        flow: [
          { title: 'Perpetuos de Hyperliquid', text: 'BTC, ETH, SOL, HYPE y cientos más.' },
          { title: 'Plataformas de otros equipos', text: 'Acciones, índices, oro, petróleo y divisas, de otros equipos.' },
          { title: 'Una sola lista en RXN', text: 'Cada mercado con su plataforma, su fuente de precios y su horario.' },
        ],
        caption: 'Un mercado nuevo aparece en RXN en cuanto Hyperliquid lo lista.',
      },
      { h2: 'Todos los mercados', id: 'classes' },
      { p: 'Cripto, acciones de EE. UU., índices, pre-IPO, oro, petróleo, divisas y tasas, de cada plataforma de Hyperliquid, en una sola lista.' },
      { note: 'Un mercado pre-IPO no tiene precio de bolsa: lo fija la fuente de precios propia de la plataforma.', tone: 'warn' },
      {
        more: 'Clases, plataformas y HIP-3',
        body: [
          {
            table: {
              head: ['Clase', 'Qué', 'Dónde'],
              rows: [
                ['Cripto', 'BTC, ETH, SOL, HYPE y cientos más', 'Perpetuos propios de Hyperliquid y plataformas HIP-3'],
                ['Acciones', 'Empresas de EE. UU. como NVDA, TSLA, AAPL', 'Plataformas HIP-3, p. ej. trade[XYZ]'],
                ['Índices', 'S&P 500, Nasdaq 100 y otros', 'Plataformas HIP-3'],
                ['Pre-IPO', 'Empresas que aún no cotizan en bolsa', 'Plataformas HIP-3'],
                ['Materias primas', 'Oro, plata, petróleo y más', 'Plataformas HIP-3'],
                ['Divisas', 'Pares de divisas como EUR/USD', 'Plataformas HIP-3'],
                ['Tasas', 'Mercados de tasas de interés', 'Plataformas HIP-3'],
              ],
            },
          },
          { p: 'Un mercado HIP-3 lo despliega un equipo distinto de Hyperliquid (una **plataforma**), con su propio colateral, su propia comisión además de la de Hyperliquid y su propia fuente de precios. Cuando lo mismo se opera en varias plataformas, RXN lo muestra una vez con el precio de cada una. Cada mercado activo tiene su página en [rxn.gg/markets](/markets) desde el minuto en que su plataforma lo lista. Horarios y fines de semana: [Trading](/docs/trading#hours).' },
        ],
      },
      { h2: 'Elegir un mercado', id: 'picker' },
      { p: 'El nombre del mercado sobre el gráfico abre todos los mercados en una tabla: ordena cualquier columna, ve la capitalización, marca favoritos.' },
      {
        more: 'Columnas, orden, tamaño y fuentes',
        body: [
          {
            shot: 'picker',
            caption: 'Todos los mercados en una lista sobre el gráfico: busca, elige una clase, ordena por cualquier columna, marca tus favoritos.',
            alt: 'La lista de mercados de RXN abierta sobre el gráfico: un campo de búsqueda, pestañas de cripto, memes, acciones, índices, pre-IPO, materias primas y divisas, y columnas de precio, cambio en 24 horas, capitalización, volumen, interés abierto y funding.',
          },
          {
            ul: [
              '**Columnas** — precio, variación del día, capitalización, volumen, interés abierto y financiación. Oculta las que no necesites; en una ventana estrecha se retiran primero las de la derecha.',
              '**Orden** — pulsa el encabezado de una columna: primero los mayores, otra vez los menores, una tercera el orden habitual por volumen. Un mercado sin esa cifra queda abajo en ambos sentidos.',
              '**Capitalización** — el precio en vivo por la oferta en circulación. Cripto: CoinGecko, o CoinPaprika donde CoinGecko no la tiene. Acciones de EE. UU.: acciones en circulación, todas las clases juntas, del último 10-Q o 10-K de la empresa en SEC EDGAR. HYPE y PURR, si ninguno de los dos los tiene: el registro propio de Hyperliquid. Índices, materias primas, FX, tipos y fondos muestran un guion: sin fuente, no hay cifra.',
              '**Tamaño** — arrastra el borde derecho de la ventana, el inferior o la esquina; un doble clic devuelve el tamaño habitual. RXN guarda el tamaño en este dispositivo. En el móvil la lista ocupa toda la pantalla.',
              '**Teclas** — escribe para buscar, ↑ ↓ para moverte, Enter para abrir, ← → para los grupos, Esc para cerrar.',
            ],
          },
        ],
      },
      { h2: 'Precios en vivo', id: 'feed' },
      { p: 'Los precios de todos los mercados en todas las plataformas de Hyperliquid, cerca de una vez por segundo, en un solo flujo.' },
      {
        more: 'Cómo los lee RXN',
        body: [
          { p: 'En este sitio, un solo flujo de Hyperliquid trae el precio de marca y el precio medio de cada mercado en cada plataforma y envía solo lo que cambió, cerca de una vez por segundo. El día de cada mercado — volumen, financiación, interés abierto — llega para todas las plataformas en un mensaje por minuto.', when: 'oneFeed' },
          { p: 'Aún no está activado en este sitio: RXN consulta cada plataforma por separado, así que los precios de los mercados fuera de tu gráfico llegan cada 12 segundos aproximadamente y la lista de cada plataforma se lee una vez por minuto.', when: '!oneFeed' },
          { p: 'El mercado de tu gráfico se actualiza cada segundo en ambos casos. Con una billetera conectada, la misma conexión trae tu saldo y tus posiciones en todas las plataformas. Si un flujo falla, RXN vuelve por sí solo a consultar cada plataforma.' },
        ],
      },
      { h2: 'Guías para resultados y fines de semana', id: 'playbooks' },
      { p: 'Antes de unos resultados o de un fin de semana, una tarjeta en tu posición en acciones dice qué puede pasar y cuánto costaría.' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Cuándo** — en una posición HIP-3, antes de los resultados de una empresa o de que el mercado de EE. UU. cierre por un fin de semana o un feriado; solo con una fecha reciente de una fuente identificada.',
              '**Qué dice** — qué pasa y cuándo; qué movimiento liquidaría esta posición con su apalancamiento; dónde está Guard.',
              '**Qué puedes hacer** — cada opción es un ticket normal con revisión: bajar el apalancamiento, mover el stop, cubrirte con un evento si existe, o dejarla como está. Ninguna aumenta la posición.',
              '**Después del evento** — la tarjeta muestra qué pasó: si hubo gap o no, si el stop se ejecutó y a qué precio.',
            ],
          },
          { note: 'Un stop y Guard no protegen contra un gap en la apertura: el precio puede saltar más allá de ambos.', tone: 'warn' },
        ],
      },
      { h2: 'Noticias y eventos junto al gráfico', id: 'wire' },
      { p: 'Una línea sobre el gráfico: qué hay de nuevo en el mercado; un toque abre la lista.' },
      {
        more: 'Qué muestra',
        body: [
          {
            ul: [
              '**Del calendario** — resultados de empresas (Nasdaq), IPC, empleo y decisiones de la Fed en EE. UU. (BLS, la Fed), fechas de la EIA y la OPEP+ para el petróleo y feriados de la bolsa de EE. UU. (NYSE). Las cripto no tienen, como en el calendario.',
              '**De Hyperliquid** — un mercado en sus primeros {wireListing} días, la financiación por encima del máximo o por debajo del mínimo de la semana liquidada, y el movimiento de una acción o un índice de más de {wireMove} en un día con {wireVolume} negociados.',
              '**De RXN** — un artículo de [rxn.gg/news](/news) sobre el mercado y una presentación ante la SEC que leyó el editor de RXN.',
              '**Cuándo** — la lista abarca {wireBack} días atrás y {wireAhead} días adelante; la línea muestra primero lo que vence o pasó en el día.',
              '**La línea, sin nada reciente** — la línea muestra con calma el próximo evento; si no hay ninguno, es la entrada a la lista: **Noticias y eventos** con cuántos datos tiene. La línea no desaparece, así que el gráfico no se mueve; una fuente que no respondió se marca a su lado.',
              '**Dos formas de leerla** — frases sencillas o una lista densa con la hora exacta y el tipo. **Todas mis posiciones** junta en una lista cada mercado donde tienes posición. Cada hecho abre su fuente.',
              '**Para agentes** — los mismos hechos por el servidor MCP de RXN (`get_market_wire`) y la ruta REST `/v1/markets/BTC/wire`.',
            ],
          },
          { note: 'Hechos con su hora y su fuente: no es asesoramiento ni pronóstico.', tone: 'info' },
        ],
      },
      { h2: 'Niveles del gráfico', id: 'chart-levels' },
      { p: 'Dónde giró el precio, líneas de tendencia, órdenes grandes.' },
      {
        more: 'Cómo funciona',
        body: [
          { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Niveles** — un precio donde el mercado giró al menos dos veces en velas de 1 hora, 4 horas o diarias; la línea dice cuántas veces. Los giros casi al mismo precio son un solo nivel. El gráfico muestra los dos más cercanos por encima y por debajo del precio.',
              '**Máximo y mínimo del día** — desde las 00:00 UTC, como cuenta el día Hyperliquid.',
              '**Líneas de tendencia** — una línea inclinada por tres giros que ningún cierre ha cruzado desde entonces. El gráfico aún no dibuja pendientes: muestra el precio actual de la línea, con ↗ o ↘.',
              '**Órdenes grandes** — un nivel del libro de órdenes al menos cinco veces mayor que lo habitual y que vale una parte del volumen del día, a menos del 5% del precio: su importe, su distancia y cuánto lleva.',
              '**Mercados poco líquidos** — con muy pocas operaciones o poco historial, la tarjeta lo dice y no dibuja nada.',
              '**Datos** — las velas y el libro de Hyperliquid, leídos por tu navegador; las operaciones siempre van primero. Las órdenes grandes salen del libro del mercado en tu pantalla mientras su libro de órdenes o el ticket están abiertos, veinte niveles por lado.',
              '**En el screener** — la selección Cerca de un nivel en rxn.gg/screener: mercados a menos de {nearLevel} de un nivel, los más cercanos primero, cada gráfico con su nivel, distancia y toques.',
              '**Datos del screener** — se calcula con las velas de 1 hora de cada mercado, las mismas del gráfico; las de 4 horas y las diarias se construyen con ellas, así que los niveles diarios llegan a un mes atrás. El servidor de RXN las lee una vez por hora para todos los visitantes; tu navegador lee solo lo que el servidor no ha leído por él.',
            ],
          },
          { note: 'Dónde se detuvo el precio antes: no es un consejo ni un pronóstico.', tone: 'info' },
        ],
      },
      { h2: 'La mejor plataforma para un mercado', id: 'venue' },
      { p: 'La misma acción en varias plataformas: el ticket dice dónde cuesta menos entrar.', when: 'venueLine' },
      { p: 'Una línea del ticket que nombra la plataforma más barata: no está en el ticket de este sitio.', when: '!venueLine' },
      {
        more: 'Qué se compara',
        body: [
          {
            ul: [
              '**La entrada total** — los mismos dólares entrando a mercado en cada plataforma ahora, desde un único precio, el oráculo de la plataforma de tu ticket: spread y profundidad, la comisión de Hyperliquid allí (con la parte de la plataforma HIP-3 y el modo de crecimiento), la de RXN y lo lejos que está su precio de ese oráculo. Un libro que no cubre el tamaño dice “demasiado fino”, nunca un número.',
              '**Funding y profundidad** — el funding de esta hora para tu lado, junto al veredicto, y los dólares que esperan del lado que toma tu orden dentro de un {marketSlippage} del precio medio.',
              '**Una línea** — “Entrar en … cuesta menos” con cuánto menos y por qué: mejor precio, libro más profundo, comisiones más bajas o modo de crecimiento; o “Aquí la entrada más barata”. Solo se compara la entrada; con Pasiva o Equilibrada elegida, el veredicto sigue siendo el de la orden a mercado y tu forma se muestra al lado.',
              '**Qué no se compara** — un precio a más de un {venueApart} es otro contrato, y una plataforma con el margen en otro token, como USDH, dejaría el tuyo sin usar: ambas se indican así, sin Cambiar.',
              '**Eliges tú** — RXN nunca mueve tu orden: Cambiar cambia el mercado, y revisas la orden como siempre. Es una comparación, no un consejo: los libros, las comisiones y el funding cambian.',
            ],
          },
        ],
      },
      { h2: 'Las reglas de Hyperliquid en un mercado', id: 'venue-rules' },
      { p: 'Algunos mercados solo aceptan margen aislado y algunas plataformas limitan quién opera. RXN lo lee de Hyperliquid y te lo dice antes de firmar.' },
      {
        more: 'Hyperps, mercados solo aislados y plataformas con lista',
        body: [
          {
            ul: [
              '**Hyperp** — un perp sin precio externo: su oráculo es la media de 8 horas de su propio precio de marca, así que la financiación puede ir con fuerza contra el lado más cargado. XTEN es uno: solo margen aislado, hasta 3×. La página del mercado lleva la marca.',
              '**Solo aislado** — en un mercado así no se ofrece margen cruzado. En uno estrictamente aislado, además, el margen no se puede retirar hasta cerrar la posición.',
              '**Plataformas HIP-3** — el desplegador habilita el margen cruzado mercado por mercado, así que la página de una plataforma dice en cuántos de sus mercados está abierto.',
              '**Plataformas con lista** — un desplegador puede admitir solo cuentas aprobadas o dejar una cuenta en solo reducir. Hyperliquid lo tiene por ahora solo en testnet.',
              '**Un TWAP con límite de precio** — un TWAP puesto en Hyperliquid con precio máximo o mínimo ya no se cancela al pasarlo: espera y sigue cuando el precio vuelve. El [vigilante nocturno](/docs/agents#watch) cuenta lo que queda de él.',
            ],
          },
          { h3: 'Plataformas con lista' },
          { p: 'Donde esta versión sigue estas reglas, una orden que puede abrir — del ticket, un TWAP, un bot, el grid o un agente — se comprueba antes de firmarse, y el ticket y la vista previa de un agente dicen el resultado antes de enviar: la que solo abre allí no se envía, con el motivo en una frase; la que va contra tu posición sale como reduce-only, y la parte que la supera no abre.' },
          {
            ul: [
              'Un cierre, el Pánico, el Guard y el TP/SL solo reducen: nunca se comprueban ni se retienen.',
              'Si las reglas no se leen en un momento, la orden sale tal cual y decide Hyperliquid.',
              'En una acción de varias órdenes, como un paso de la grid, solo queda fuera la orden que abriría allí: los cierres que la acompañan se envían y se te dice qué orden no se envió y por qué.',
            ],
          },
        ],
      },
      { h2: 'Canastas y pares', id: 'baskets' },
      { p: 'Varios mercados en un ticket: una canasta de acciones o un par long-short.' },
      {
        more: 'Cómo funcionará',
        body: [
          {
            ul: [
              '**Una sola revisión** — cada pata con su tamaño, margen, comisión y precio de liquidación, y el conjunto: cuánto cuesta y cuánto arriesga.',
              '**Firmadas juntas** — las patas salen como órdenes separadas, porque cada orden en Hyperliquid lleva una sola tarifa de comisión; si una pata falla, el ticket dice cuál y ofrece cerrar las demás.',
              '**Margen en cada plataforma** — en una cuenta no unificada, cada plataforma HIP-3 tiene su propio USDC; el ticket revisa cada una antes de que firmes.',
              '**Su límite** — un stop sobre el ratio de un par no es una orden en el exchange: es una regla del Monitor o un bot de dos patas.',
            ],
          },
        ],
      },
      { h2: 'Spot junto a los perpetuos', id: 'spot' },
      { p: 'Para BTC, ETH, SOL y HYPE, el terminal muestra el precio spot, su libro y la base junto al perpetuo.' },
      {
        more: 'Qué te dice la base',
        body: [{ p: 'Junto al perpetuo ves el precio del mercado spot, su libro y la **base**: la diferencia entre ambos. El terminal avisa cuando la base se aleja de su rango habitual.' }],
      },
      { h2: 'Ticket de spot', id: 'spot-ticket' },
      { p: 'El propio token spot de un mercado, comprado y vendido con la misma clave.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: '**Perpetuo · Spot** sobre el ticket lo abre.', when: '!spotLine' },
          { p: 'En este sitio se opera en rxn.gg/spot: la línea **Spot …** al pie del ticket abre su par.', when: 'spotLine' },
          { p: 'De mercado o límite, el importe en monedas o en dólares. Antes del botón, el ticket muestra lo que pagas y recibes, la comisión de spot de Hyperliquid, la de RXN, el deslizamiento y el precio total.' }, { p: 'Una orden de spot se paga por completo con tu saldo de spot: sin apalancamiento, sin liquidación, sin financiación. Para vender necesitas el token que tienes; una venta mayor que tu saldo se rechaza antes de firmar nada.' }, { p: 'La comisión de RXN solo se aplica a las ventas: {feeStd} en una venta que puede tomar liquidez, 0 en Post only. Una compra no paga nada: los códigos de builder de Hyperliquid no se aplican al lado comprador del spot, y su tope en spot es del 1%.' }, { p: 'Tus operaciones de spot aparecen en [la cartera](/docs/portfolio#history) junto a tus perpetuos.' }],
      },
      { h2: 'Página de spot', id: 'spot-page' },
      { p: 'El spot tiene su propia página en rxn.gg/spot: elige un par, mira su libro y sus operaciones, compra o vende.' },
      {
        more: 'Cómo funciona',
        body: [{ p: 'Comprar o Vender, Mercado o Límite, y 5 · 10 · 25 · 50 · 100% de lo que tienes: USDC para comprar, el token para vender. Lo que recibes y la comisión aparecen antes del botón; el resto, en Detalles. La orden y sus comisiones son las del [ticket de spot](/docs/markets#spot-ticket).' }],
      },
      { h2: 'Mercado spot', id: 'spot-market' },
      { p: 'rxn.gg/spot como mercado completo: pares, gráfico, libro, saldos.' },
      { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!spotPro' },
      {
        more: 'Qué hay en la página',
        body: [{ ul: ['**Pares** — todos los pares spot en USDC que se negocian, con el nombre que conoces (BTC, no UBTC): búsqueda, estrellas, precio, cambio y volumen en 24 h. Pestañas: Todos, Favoritos, Cripto, Memes, Acciones, Nuevos. La lista se abre desde el nombre del par, en la misma ventana que los mercados del terminal de perpetuos.', '**El par** — su máximo, mínimo y volumen en 24 h, la base frente a su perpetuo y «Operar con apalancamiento»; si la moneda es de Unit, se dice una vez, tras su «i».', '**Perpetuos · Spot** — dos pestañas al final de la fila del mercado, las mismas que en el terminal: un toque abre este mercado en la otra. El botón de al lado lo abre en su propia ventana para un segundo monitor; esa ventana sigue el mercado que eliges en la primera hasta que eliges otro en ella.', '**Gráfico y libro** — el gráfico del terminal con las velas del propio par; quince niveles por lado con paso de precio, Total y el diferencial; un nivel pulsado pasa al ticket como un límite que espera ahí — un ask como venta, un bid como compra; las operaciones al lado.', '**Orden** — Comprar o Vender, Límite o Mercado, USDC o la moneda, 25 · 50 · 75 · 100%, cada precio en la propia cuadrícula spot de Hyperliquid — una moneda barata hasta su último decimal; las órdenes empiezan en $10.', '**Bajo el mínimo** — El tamaño se recorta al lote de la moneda, y una orden a mercado deja margen para que el precio se mueva; si uno de los dos deja bajo el mínimo una cifra de más de $10, la orden dice cuál y el mínimo que pasa.', '**Antes del botón** — lo que recibes, la comisión de Hyperliquid (una quinta parte en un par de dos dólares, como USDT0/USDC) y la de RXN (solo en ventas) y el precio total. Un límite escrito a través del libro avisa de que se ejecuta al instante: cuántos niveles toma y a qué precio medio; sin un libro en vivo no se envía nada.', '**Lo tuyo** — saldos con valor, coste medio y resultado; órdenes abiertas con Cancelar; operaciones y órdenes tal como terminaron, cada orden una vez; Perp ⇄ Spot con un toque, o una línea para una cuenta unificada; BTC, ETH y SOL reales mediante Unit — la dirección de depósito propia de cada moneda con su mínimo al lado, y la vuelta a tu propia dirección.', '**Demo** — la misma orden con $10.000 de dinero de juego, guardados en este dispositivo; no se envía nada. En el móvil: el gráfico, dos botones grandes y luego el libro, las operaciones y lo tuyo en pestañas.'] }],
      },
      { h2: 'Screener', id: 'screener' },
      { p: 'rxn.gg/screener: gráficos en vivo, primero los que se mueven.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!screener' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Selecciones** — Al alza y A la baja por la variación en 24 horas; Pico de volumen — los últimos 5 minutos frente a los 5 minutos habituales de las dos horas anteriores, desde el doble de lo habitual; Volatilidad — el rango medio de las últimas 14 velas de cinco minutos como porcentaje del precio; Nuevos — listados en los últimos 30 días; Favoritos — los mercados que marcaste con la estrella.',
              '**Filtros** — la categoría (cripto, acciones, índices, materias primas…), el volumen en 24 horas (desde $1M al principio), la variación en cualquier sentido, las operaciones del día. Una selección que te guste se guarda como pestaña propia en este dispositivo.',
              '**Un gráfico** — velas de 15 minutos para Al alza, A la baja y Nuevos (el día entero), de 5 minutos para un pico y la volatilidad; 1 minuto o una hora si lo eliges. Debajo: volumen, volatilidad y operaciones; un pico del doble de lo habitual o más queda marcado. Toca un gráfico y el mercado se abre en el terminal.',
              '**Datos** — los propios de Hyperliquid: un día de velas de 5 minutos de cada mercado, luego en vivo. Primero, varios a la vez, van los gráficos en pantalla; mientras tiene margen, los lee el servidor de RXN, no tu navegador. El resto llega en unos minutos; un terminal o escritorio de scalping en otra pestaña va siempre primero.',
              '**Gratis** — sin suscripción: RXN solo gana con las operaciones.',
              '**Plan del día y Analista IA** — cuatro espacios (Plan, Scalp, Smart Money, Bots), un Plan del día (★) compartido con Terminal, Pro Desk y teléfono, además de un resumen IA del día y análisis de 4 bloques con datos reales de Hyperliquid sin consejos.',
              '**Estrategias, Backtest y Simulador** — guarda reglas con versiones (v1.0 → v1.1), pruébalas en velas históricas reales con comisiones y deslizamiento, entrena vela a vela con $10,000 demo y abre un borrador de bot Grid o DCA en un clic.',
              '**Alertas y niveles en servidor** — las alertas de precio y estrategia avisan en el navegador y se reenvían a tu Telegram vinculado con enlace directo; Cerca de nivel carga al instante desde el servidor de RXN.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'Elysium en rxn.gg/elysium: tokens nuevos con alertas de riesgo como hechos, venta simulada antes de comprar y traders por swaps reales.', when: 'elysiumHub' },
      {
        more: 'Qué dicen las alertas, cómo se verifica un swap y cómo se clasifica',
        body: [
          { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**Pool nuevo** — su pool se creó hace menos de una hora (la antigüedad del pool, no la del token). **Poca liquidez** — menos de $1,000 en su pool. **El top 10 tiene el X%** — la parte de los diez mayores tenedores, cuando la fuente de datos la da; entre ellos se cuentan sus pools y la dirección de quema, así que no se marca en rojo.',
              '**Se puede acuñar** — su contrato, o el que está detrás de su proxy, tiene una función de acuñación con uno de sus nombres habituales: se pueden crear más tokens. **Actualizable** — su código se puede reemplazar. **X% de liquidez bloqueada** — la parte de la liquidez de su pool que la fuente de datos da como bloqueada; no se lee por cuánto tiempo. Lo que RXN no pudo leer se marca **Sin verificar**, nunca «sin alertas».',
              '**Swap verificado** — antes de comprar, RXN cotiza la ruta desde tu cuenta de Hyperliquid hasta el token y simula una venta en el propio Elysium: el token sale de su pool hacia un comprador, pasa a otra billetera y se vende de vuelta en su pool, y se mide el impuesto de cada paso.',
              '**Clasificación** — los swaps de los pools más activos de Elysium: el volumen y las operaciones de cada trader, y lo que dejaron sus idas y vueltas, contando solo los tokens comprados y revendidos en el periodo, un mismo periodo para todos los pools. El solver de Relay no es un trader, y un swap enrutado por dos pools cuenta una sola vez.',
            ],
          },
          { p: 'Las bóvedas, los agentes on-chain y los perpetuos desde tu saldo de Elysium están marcados como Pronto: no se muestra ninguna cifra suya hasta que funcionen.' },
          { h3: 'Swap verificado' },
          {
            ul: [
              'Luego cotiza revenderlo de inmediato y cuenta toda la ida y vuelta con el impuesto del token y el gas en HYPE.',
              'Si la venta falla o no se pudo simular, si la salida supera el límite o si no hay suficiente HYPE para el gas, el swap no se ofrece.',
              'Firmas aquí, en tu propia billetera, y antes el precio se vuelve a cotizar.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Herramientas',
    description: 'TWAP, Chase, Scale, trailing stops, escaleras de TP/SL, atajos, el escritorio de scalping con su escalera de precios y el bot de grid en RXN, cada uno con su comisión.',
    lead: 'Algoritmos que colocan órdenes por ti, un escritorio para el scalper y el bot de grid; ves la comisión antes de enviar.',
    blocks: [
      {
        steps: [
          { title: 'Elige una herramienta en el ticket', text: 'Escalonada, TWAP, Chase y Trailing, junto a Mercado y Límite.' },
          { title: 'Fija el tamaño y el rango', text: 'El ticket muestra la comisión de RXN de esa herramienta antes de enviar.' },
          { title: 'Déjalo correr y detenlo si quieres', text: 'TWAP y Trailing quedan en Hyperliquid; Chase corre con la página abierta.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Chase en Más opciones: una orden post only que sigue al mejor precio, hasta el límite que fijes.',
        alt: 'Más opciones del ticket de RXN abiertas en Chase: mercado, límite o Chase, el precio límite, qué hacer con el resto —dejarlo en el libro o enviarlo a mercado tras 30 segundos, 2 o 10 minutos— y la línea de que funciona mientras la página está abierta.',
      },
      {
        more: 'Cada herramienta y su comisión de RXN',
        body: [
          {
            table: {
              head: ['Herramienta', 'Qué hace', 'Comisión de RXN'],
              rows: [
                ['TWAP', 'De la propia Hyperliquid: una orden grande en partes a lo largo del tiempo', '0'],
                ['Chase', 'Una orden post only que sigue al mejor precio', '{feeAlgo}'],
                ['Scale', 'Una escalera de órdenes post only en un rango de precios', '{feeAlgo}'],
                ['Trailing stop', 'De la propia Hyperliquid: un stop que sigue al precio', '0'],
                ['Escalera de TP/SL', 'Varios take profits y stops en una posición', 'Tarifa de cierre'],
                ['Flatten · Flip · Breakeven', 'Herramientas de posición con una tecla', 'Tarifa de orden'],
                ['Grid', 'Un bot que compra abajo y vende arriba entre dos precios', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'Una orden grande en partes, de {twapMin} minutos a {twapMaxDays} días. Es de la propia Hyperliquid y RXN no cobra nada por ella.' },
      {
        more: 'Partes, tamaño y comisiones',
        body: [{ p: 'TWAP divide una orden grande en partes durante {twapMin} minutos a {twapMaxDays} días: una parte cada 30 segundos, cada una a mercado dentro del 3%. Es el algoritmo propio de Hyperliquid, así que sigue funcionando cuando cierras RXN. Tamaño mínimo: {twapMinUsd}. Cada parte paga la comisión taker de Hyperliquid; RXN no cobra nada por TWAP.' }],
      },
      { h2: 'Chase', id: 'chase' },
      { p: 'Una orden post only que se mueve con el mejor precio, para que entres como maker en lugar de pagar por tomar liquidez.' },
      {
        more: 'Límites y el final de un chase',
        body: [{ p: 'Chase coloca una orden post only al mejor precio y la mueve cada segundo a medida que se mueve el libro. Puedes limitar hasta dónde puede seguir el precio (“Hasta”) e indicarle que tome el resto a mercado después de 30 segundos, 2 o 10 minutos (“Después”). Funciona mientras la página está abierta; hasta 3 a la vez. Sus ejecuciones le pagan a RXN {feeAlgo}.' }],
      },
      { h2: 'Scale', id: 'scale' },
      { p: 'Una escalera de órdenes post only entre dos precios (**Escalonada** en el ticket), para armar una posición en un rango.' },
      {
        more: 'Cuántas órdenes y de qué tamaño',
        body: [{ p: 'Scale coloca una escalera de 3, 5 o 10 órdenes post only (hasta 50) entre dos precios, de tamaño igual o creciente, cada una de al menos {minOrder}. Sus ejecuciones le pagan a RXN {feeAlgo}.' }],
      },
      { h2: 'Trailing stop', id: 'trailing' },
      { p: 'Un stop que sigue al precio a tu distancia y cierra la posición cuando el precio retrocede. Sin comisión de RXN.' },
      {
        more: 'Hasta dónde puede seguir',
        body: [{ p: 'La distancia puede ser de hasta el 50%. Cierra toda la posición. Es una orden propia de Hyperliquid, de solo reducir, sin comisión de RXN.' }],
      },
      { h2: 'Herramientas de posición', id: 'position' },
      { p: 'Escaleras de TP/SL, stop al breakeven, cerrar todo, invertir y cerrar una parte, todo con un toque.' },
      {
        more: 'Cada herramienta',
        body: [
          {
            ul: [
              '**TP/SL** — en toda la posición o en escalera de hasta 5 take profits o stops, con partes que suman 100%; desde la fila de la posición o directamente desde el ticket de su mercado (en modo demo, en toda la posición).',
              '**Breakeven** — mueve el stop a tu entrada más ambas comisiones.',
              '**Flatten** — detiene los chases, cierra a mercado y cancela el resto.',
              '**Flip** — una orden de mercado del doble del tamaño: el long se convierte en short.',
              '**Cerrar una parte** — 25%, 50% o 75% con un toque.',
            ],
          },
        ],
      },
      { h2: 'Escritorio de scalping y atajos de teclado', id: 'scalp' },
      { p: 'El **Escritorio de scalping** pone un libro de scalper en lugar del habitual. Las teclas están desactivadas hasta que las actives.' },
      {
        more: 'El escritorio, cada tecla y Scalp Guard',
        body: [
          { p: 'El escritorio muestra el libro al tick propio de Hyperliquid con las operaciones en cada precio, la profundidad visible, una cinta de operaciones grandes y un gráfico de barras por número de operaciones. Las teclas solo envían órdenes con el trading con un clic:' },
          {
            table: {
              head: ['Tecla', 'Acción'],
              rows: [
                ['B / S', 'Chase de compra / chase de venta'],
                ['C', 'Detener el chase'],
                ['F · R · E · H', 'Flatten · flip · breakeven · cerrar la mitad'],
                ['X', 'Cancelar las órdenes del mercado'],
                ['Shift B / Shift S', 'Orden de mercado en el escritorio de scalping (se rechaza si el libro tiene más de 1 segundo de antigüedad)'],
                ['Shift C · Shift X', 'Cerrar · cancelar todo'],
              ],
            },
          },
          { p: '**Scalp Guard** te frena cuando importa: como máximo 30 órdenes por minuto, una pausa de 5 minutos tras 3 pérdidas seguidas y ninguna orden con un spread superior al 0.1%.' },
        ],
      },
      { h2: 'Escalera de precios', id: 'ladder' },
      { p: 'En el escritorio de scalping, una escalera de precios junto al gráfico: haz clic en una fila para poner ahí una orden límite del tamaño del ticket.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'La escalera (un DOM) lista cada precio al tick de Hyperliquid con el tamaño que espera en él. Un clic en el lado de compra o de venta de una fila prepara una orden límite a ese precio, con el tamaño del ticket: abre una revisión, o se envía al instante con el trading con un clic; en modo demo opera la cuenta de práctica.' },
          { p: 'Mientras la escalera está a la vista, el bloque de al lado tiene el libro completo y las operaciones, cada uno en su pestaña: se abre en el libro y recuerda la pestaña que elijas.' },
          { p: 'Varios mercados lado a lado: [Varios mercados](/docs/tools#multi). Cuánto tarda un clic y teclas al mejor precio: [Velocidad en el escritorio](/docs/tools#speed). El escritorio en la app de Windows: [Teléfono y apps](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Varios mercados', id: 'multi' },
      { p: 'En el escritorio Scalp, hasta cuatro mercados fijados lado a lado, cada uno con su libro y sus operaciones.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: '**Fijar** en la cabecera de un mercado lo deja en el escritorio: elige otro mercado sobre el gráfico y fíjalo también, hasta cuatro. Cada uno tiene su libro al tick de Hyperliquid, con las operaciones en cada precio, y su propia cinta. La lista se guarda en este dispositivo, la misma en cada pestaña y ventana.' },
          { p: 'Un mercado está **En el gráfico**: el gráfico, su escalera de precios, el ticket y las teclas lo operan. Haz clic en el nombre, el libro o las operaciones de otro mercado para llevarlo al gráfico; con el trading con un clic, solo el nombre o un doble clic.' },
          {
            ul: [
              'La orden sigue el camino de siempre: la tarjeta del gráfico y luego la revisión, o al instante con un clic; durante un segundo tras el cambio, las teclas que abren, cierran o cancelan todo esperan.',
              'En un mercado que no está en el gráfico, solo funcionan Esc y las teclas del terminal para cancelar (las salidas se mantienen) y detener la persecución, sobre el mercado del gráfico; Shift X, que quitaría también su stop y su take-profit, y las teclas que abren o cierran no hacen nada.',
            ],
          },
          { p: 'En la app de Windows cada ventana del escritorio tiene su propio mercado en el gráfico y los mismos mercados fijados. Los libros fijados siguen el flujo en vivo; mientras la pestaña está oculta, los mercados fijados se pausan. Un mercado que Hyperliquid ya no lista conserva solo su nombre y «Quitar».' },
        ],
      },
      { h2: 'Velocidad en el escritorio', id: 'speed' },
      { p: 'Teclas que colocan en el mejor bid o ask, y cuánto tarda un clic en llegar a Hyperliquid, medido en tu navegador.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: '**Q** compra al mejor bid, **W** vende al mejor ask: un límite post only del tamaño del ticket, con su apalancamiento, sin TP ni SL. Un post only queda en el libro o se cancela; nunca toma liquidez, así que RXN no cobra comisión por él. Como todas las teclas, solo envía con el trading con un clic. Q y W vienen con un conjunto nuevo de teclas; si tus teclas ya están activas, asígnalas en **?** o pulsa **Predeterminadas**. En Demo las teclas están apagadas: su ticket no las tiene.' },
          { p: 'Sobre el libro del escritorio Scalp, **Clic → Hyperliquid** muestra cuánto tardó tu última orden nueva desde el clic o la tecla que la envió hasta la respuesta de Hyperliquid, y la mediana de las últimas 20 en esta pestaña.' },
          {
            ul: [
              'Se miden las órdenes del ticket, el gráfico, la escalera y las teclas Q y W, y la primera orden de un chase.',
              'No se miden cierres, **Invertir**, cancelaciones, TP/SL ni una orden si entre el clic y su respuesta sale hacia Hyperliquid cualquier otra acción (un movimiento del chase, Guard, un cierre).',
              'Tras **i**: cuánto fue aquí (comprobaciones, lectura de la cuenta, la firma) y cuánto hasta Hyperliquid y de vuelta.',
              'Las cifras se quedan en tu navegador. Las órdenes de Demo se quedan en papel y no se miden.',
            ],
          },
          { p: 'Pagar a Hyperliquid para adelantar una orden de mercado: [Prioridad de la orden](/docs/fees#priority).' },
        ],
      },
      { h2: 'Escaleras de trading', id: 'dom' },
      { p: 'Libros de órdenes lado a lado en el Escritorio de scalping: el botón izquierdo compra, el derecho vende.' },
      {
        more: 'Ratón, teclas y protecciones',
        body: [
          { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['En la escalera', 'Botón = lado (por defecto)', 'Columna = lado'],
              rows: [
                ['Comprar o vender', 'El izquierdo compra, el derecho vende, en cualquier punto de la fila', 'Clic en la columna Comprar o Vender'],
                ['Límite o mercado', 'Antes del spread, un límite post only a ese precio; pasado el spread, a mercado', 'Un límite post only; Shift+clic, a mercado'],
                ['Cancelar', 'La X junto a tu orden, o la rueda sobre la fila', 'Clic derecho, la rueda, Supr o la X'],
                ['V + clic', 'Una orden stop: una compra por encima del mejor ask, una venta por debajo del mejor bid', 'Lo mismo, con el lado según la columna'],
                ['C + clic', 'Take profit o stop loss sobre toda la posición, según el lado del precio', 'Lo mismo'],
                ['Arrastrar', 'Tu límite, take profit o stop loss pasa a la fila donde lo sueltas', 'Lo mismo'],
              ],
            },
          },
          { p: 'Elige el modo en tu primera visita al escritorio, o después en su configuración. Sobre cada escalera hay cinco volúmenes predefinidos, teclas 1–5, en dólares o en monedas; haz doble clic en uno para cambiarlo. El apalancamiento y el margen son los del ticket, o los de tu posición. Un límite post only no paga nada a RXN; una orden a mercado y un stop pagan la comisión de una orden manual.' },
          { p: 'Las teclas actúan sobre la escalera bajo el puntero: **T** y **Y** a mercado, **A** y **S** al mejor precio, **F** cierra, **X** cancela todo, **Z** vuelve al precio, **+** y **−** cambian el paso, **V** y **C** se mantienen con un clic. Cámbialas en **Teclas** del escritorio o en **?**. Las teclas que se reserva el navegador — con Ctrl, Alt o Cmd, F1–F12, Espacio, Intro, Tab — no se ofrecen.' },
          { p: 'Cada escalera muestra 40 filas o más en una pantalla de 1080, y sus filas se quedan quietas bajo el puntero. A su lado está la cinta: cada orden taker es un círculo en su precio. Debajo: a qué distancia está la fila del mejor precio y qué colocaría el clic, con su comisión, su liquidación y su riesgo. Al pie: tu posición, su PnL en dólares, porcentaje y ticks, y **Cerrar**, **Invertir**, **Cancelar todo** y Guard.' },
          { p: 'Los clics no operan en un dispositivo hasta que activas **Trading con clic**. Sin el trading con un clic, cada orden pide confirmación, y la confirmación vuelve a comprobar el libro. Un clic nunca envía más que tu límite por clic, $2,500 si no lo cambias.' },
          { p: 'El escritorio cuenta las solicitudes de tu dirección a Hyperliquid — 10,000 y una por cada dólar operado — y avisa por debajo de 2,000; las últimas 200 se reservan para cerrar. No se coloca ni se mueve nada desde un libro de más de un segundo, y un clic envía una sola orden.' },
          { p: 'La cabecera de cada escalera dice la antigüedad de sus mejores precios y, al lado, la de su profundidad: la profundidad de cada escalera se vuelve a leer cada segundo o cada pocos. Pulsar sobre tu propia orden o marca nunca coloca otra, y un arrastre soltado fuera de su escalera no mueve nada. Los dólares y el porcentaje del pie son tras comisiones; Cerrar e Invertir dicen hecho solo cuando tu cuenta lo confirma.' },
          { p: 'Un mercado tranquilo cuyo mejor precio no se mueve sigue vivo mientras la conexión lo esté: sus precios cuentan desde la última señal de Hyperliquid, y C solo pone un take profit o un stop loss con precios vivos.' },
          { p: '**Gráfico** oculta el gráfico; **Ticket** abre el ticket completo. Con varios mercados fijados, cada uno tiene su escalera, y un clic opera el mercado de esa escalera sin mover el gráfico. En Demo el escritorio opera la cuenta demo. No está en el teléfono: las escaleras son para ordenador.' },
          { p: 'Cada escalera es una ventana propia: arrástrala por la cabecera, pégala a las otras, estírala, llévala a pantalla completa o a otro monitor. **+ Escalera** en la fila del escritorio añade la escalera de cualquier mercado; **En fila** las vuelve a poner en fila; cerrar la ventana de una escalera desfija su mercado. Una escalera en una ventana del navegador aparte solo muestra el libro: opera desde la ventana del escritorio.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'Líneas entre dos precios con una orden en cada una: un grid long compra en una línea y vende una línea más arriba.' },
      { note: 'El grid real no está activado en rxn.gg: funciona en modo demo, con precios en vivo y sin dinero.', tone: 'off', when: '!grid' },
      { note: 'En este sitio el grid también opera en real, como máximo 2 grids: inicia uno en **Bots**.', tone: 'info', when: 'grid' },
      {
        more: 'Líneas, apalancamiento y cuándo se detiene',
        body: [
          { p: 'Un grid short hace lo contrario de uno long. Eliges de 3 a 41 líneas, espaciado aritmético o geométrico, cualquier monto por orden desde el mínimo de $10 de Hyperliquid y cualquier apalancamiento entero hasta el máximo del propio mercado, en aislado (2× hasta que elijas).' },
          {
            ul: [
              'Si ese apalancamiento pone una liquidación antes de su stop, el panel lo dice antes de empezar: dónde se liquida la posición cuando el precio atraviesa el rango, tras cuántas órdenes, y el precio del stop.',
              'Cada ejecución aporta su propio margen, así que una parte del grid se liquida antes que el grid completo; el stop nunca se activaría y lo peor es perder el margen de esas órdenes. Un grid cuya posición se liquida termina y retira sus órdenes.',
              'Se detiene solo al alcanzar un límite de pérdida o un mínimo de margen libre, o cuando presionas **Detener grid**. Cuando el precio sale del rango, mueve el rango: [El grid sigue al precio](/docs/tools#grid-follow).',
              'El resultado cuenta los pares cerrados, la posición abierta a precio de marca, la financiación y cada comisión.',
            ],
          },
          { p: 'En una cuenta real, el grid espera su prueba en Hyperliquid y la aprobación del propietario.', when: '!grid' },
          { p: 'En real, las líneas son post only, las órdenes de cierre son de solo reducir y Guard queda puesto en la posición si puede liquidarse.', when: 'grid' },
        ],
      },
      { h2: 'El grid sigue al precio', id: 'grid-follow' },
      { p: 'Fuera de rango, el grid mueve solo el rango al nuevo precio.' },
      {
        more: 'Cómo se mueve',
        body: [
          { p: 'En demo el rango sigue al precio. En real, el grid aún se detiene fuera del rango hasta su prueba en Hyperliquid.', when: '!gridFollow' },
          { p: 'En este sitio el grid real también sigue al precio.', when: 'gridFollow' },
          { p: '**Por el extremo lejano** — un grid long por encima de su rango, uno short por debajo. Ahí no tiene nada: cada par se cerró por el camino. Si el precio se queda más allá del extremo {gridPause} minutos, el grid retira sus órdenes y coloca el rango alrededor del precio: las mismas líneas, espaciado y anchura, los mismos dólares por orden, la misma posición máxima, o menos órdenes cuando lo que queda del límite de pérdida no cubriría su peor caso.' },
          { p: '**Por la parada** — un grid long por debajo de su rango, uno short por encima. Primero salta la parada, al instante: el grid cierra la posición a mercado y luego retira sus órdenes. Tras {gridPause} minutos coloca un rango nuevo, solo si al límite de pérdida le queda algo y solo con lo que queda: el rango nuevo tiene menos órdenes cuando su peor caso no cabría. Si no queda nada, el grid termina.' },
          { p: '**Contra la sierra** — un precio que asoma más allá del extremo y vuelve antes de que acabe la pausa no mueve nada. Como máximo {gridPerDay} movimientos en 24 horas: en ese límite el grid espera donde está y dice hasta cuándo, y la parada salta igualmente al instante.' },
          { p: '**Solo lo suyo** — el grid cierra lo que tiene y nada más. En su límite de pérdida también cierra lo que tiene y termina. Una vez sin posición tras un cierre, una posición que abras en ese mercado es tuya: el grid se detiene y la deja.' },
          { p: '**Cada movimiento se cuenta** — en una frase en el panel del grid y en su lista de movimientos en **Detalles**: cuándo, hacia dónde, si saltó primero la parada, el rango nuevo.' },
          { p: 'Las reglas son las mismas en demo y en real, y funcionan mientras RXN está abierto.' },
        ],
      },
      { h2: 'Presupuesto de solicitudes', id: 'budget' },
      { p: 'Hyperliquid limita cuántas órdenes envía una dirección; RXN guarda una reserva para que Guard y Pánico siempre pasen.' },
      {
        more: 'Las cifras',
        body: [{ p: 'Hyperliquid permite una solicitud por cada 1 USDC operado, más 10,000, y luego una cada 10 segundos. Los algoritmos gastan ese presupuesto, así que RXN reserva 200 solicitudes para Guard y Pánico: una salida siempre tiene espacio.' }],
      },
    ],
  },

  portfolio: {
    title: 'Portafolio',
    description: 'Tu portafolio en RXN: historial y PnL de las ejecuciones de Hyperliquid, tarjetas de resultados, el contador de comisiones, recibos, el diario de algoritmos y equipos.',
    lead: 'Tu cuenta según las ejecuciones de Hyperliquid: posiciones, historial, comisiones, financiación y resultados.',
    blocks: [
      {
        steps: [
          { title: 'Abre tu portafolio', text: 'En [rxn.gg/portfolio](/portfolio): cada saldo, posición y operación.' },
          { title: 'Mira lo que pagaste', text: 'Comisiones y financiación junto a tu volumen y tu resultado neto.' },
          { title: 'Comparte un resultado', text: 'Una tarjeta de una operación o de un periodo, sin montos en dólares.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Cada ejecución, comisión y pago de financiación, en la blockchain.' },
          { title: 'RXN lo lee', text: 'Directamente del exchange, para tu dirección.' },
          { title: 'Tu portafolio', text: 'Historial, resultados y tarjetas, en tu navegador.' },
        ],
        caption: 'Las pérdidas se muestran igual que las ganancias.',
      },
      { h2: 'Posiciones e historial', id: 'history' },
      { p: 'Valor, PnL, posiciones, órdenes, operaciones, financiación, depósitos y retiros, todo leído de Hyperliquid.' },
      {
        more: 'Qué se cuenta y cómo',
        body: [
          {
            shot: 'portfolio',
            caption: 'rxn.gg/portfolio de una dirección: su valor y resultado en 30 días, tus reglas y el margen que queda hasta la primera liquidación.',
            alt: 'La página de portafolio de RXN de una wallet: valor de la cuenta, PnL, volumen y el mayor drawdown en 30 días, un gráfico del valor, la línea Mis reglas y el panel Riesgo: cuánto puede moverse solo BTC antes de la primera liquidación, con la exposición, el neto y el funding por día.',
          },
          { p: 'Todo en [rxn.gg/portfolio](/portfolio) se lee de Hyperliquid para la dirección de tu billetera: cada operación con su comisión, cada pago de financiación, cada depósito y retiro. El PnL es la variación del valor de la cuenta en el periodo, con las posiciones abiertas y sin depósitos ni retiros; el resultado neto del medidor cuenta solo operaciones cerradas. El volumen es la cifra de Hyperliquid, la misma dondequiera que aparezca. El gráfico avanza en escalones de un punto de Hyperliquid al siguiente, con escala y el valor bajo el cursor o el dedo. ¿Aún sin billetera? **Ver ejemplo** abre una cuenta inventada, marcada como tal.' },
        ],
      },
      { h2: 'Comparte un resultado', id: 'share' },
      { p: '**Compartir** convierte una posición, operación cerrada o periodo en tarjeta; los dólares solo se ven si los activas.' },
      {
        more: 'Qué muestra la tarjeta',
        body: [{ p: 'La tarjeta de una operación muestra el mercado, el lado y el rendimiento en porcentaje después de comisiones; los precios y los montos en dólares, solo si los activas. La de un periodo muestra el resultado de la cuenta, de un algoritmo o de un agente en las fechas que elijas. Las tarjetas se generan en tu navegador: el servidor de RXN nunca ve la operación.' }],
      },
      { h2: 'Repetición de la operación', id: 'replay' },
      { p: 'Tu operación cerrada, en su gráfico, con enlace propio. En [Portafolio](/portfolio) → Operaciones, pulsa **Repetición**.' },
      {
        more: 'Qué muestra y qué guarda una repetición',
        body: [
          {
            ul: [
              '**Leída de Hyperliquid** — el servidor de RXN lee él mismo los fills, el funding y las órdenes: la repetición es la operación real, no una imagen de ella. Hyperliquid guarda las últimas 2000 órdenes de una cuenta: en una operación más antigua la página dice que su stop no se conoce.',
              '**Tu billetera firma** que la operación es tuya y qué muestra su enlace: solo palabras, sin transacción, sin aprobación, sin gas. Una repetición habla en tu nombre, así que nadie más puede crear una de tu operación.',
              '**Tu billetera no se nombra** salvo que la actives, y los importes en dólares también quedan ocultos. Pero los fills de Hyperliquid son públicos: cualquiera puede encontrar la billetera por los precios y las horas de la operación.',
              '**El resultado** es después de comisiones y funding, en porcentaje de la mayor posición a su precio de entrada.',
              '**El enlace es tuyo** — dura un año; elimínalo desde su página en el navegador que lo creó. X y Telegram muestran su tarjeta.',
            ],
          },
        ],
      },
      { h2: 'Modo stream', id: 'stream' },
      { p: 'Un overlay en vivo de tu cuenta para OBS: posiciones abiertas en porcentaje, la escalera y tus últimas operaciones.', when: 'stream' },
      {
        when: 'stream',
        more: 'Cómo añadirlo a OBS',
        body: [
          {
            ol: [
              'En el terminal, pulsa **Directo** —la antena junto al mercado— y luego **Firmar y crear enlace**. Tu billetera firma solo palabras: sin transacción, sin aprobación, sin gas.',
              'Copia el enlace. En OBS, añade una fuente de navegador y pega el enlace como su dirección.',
              'Fija el ancho y el alto: 1920 × 1080 para un stream horizontal, 1080 × 1920 para uno vertical. El fondo es transparente: solo se ven las tarjetas.',
            ],
          },
          {
            ul: [
              '**Ocultar tamaños, dólares y billetera** está activado desde el inicio: la imagen muestra mercados, lados y porcentajes, sin tamaños, dólares, entrada, apalancamiento ni billetera, y la hora de las operaciones solo al minuto. La escalera marca tus órdenes por lado, sin tamaños. El historial público de operaciones de Hyperliquid nombra las dos billeteras de cada operación, así que cruzar unas pocas operaciones del overlay por mercado, lado y minuto todavía puede llevar a tu billetera. Con el interruptor desactivado, la imagen añade tamaños, dólares, entrada, apalancamiento, horas exactas y la billetera abreviada.',
              '**En vivo**: el servidor de RXN lee tu cuenta de los datos públicos de Hyperliquid por tu dirección, sin clave: posiciones y libro cada 3 segundos, órdenes cada 30 y una operación nueva normalmente en 10 segundos y como mucho en un minuto. El overlay pide su imagen al servidor cada 2 segundos; la página del enlace nunca recibe la dirección de tu billetera. Las operaciones se guardan por su id: ninguna se pierde ni se muestra dos veces.',
              '**En vivo · más lento**: cuando hay muchos overlays en vivo a la vez, RXN lee cada uno con menos frecuencia para que quepan todos: la imagen sigue, avanza a ese ritmo y lo indica.',
              '**El porcentaje** de una posición es su rendimiento sobre el margen antes de comisiones, como en Posiciones; una operación cerrada muestra lo mismo, con el apalancamiento que RXN vio mientras estaba abierta.',
              '**Socios**: si tienes un código de socio, la imagen muestra su código QR y tu enlace corto rxn.gg/r/ con el código.',
              '**Un enlace por cuenta**: guárdalo para ti, como una clave de transmisión; el terminal lo muestra oculto hasta que haces clic en él. El interruptor lo cambia sin crear otro y llega al overlay en segundos, **Desactivar enlace** deja el overlay vacío en segundos y un enlace nuevo desactiva el anterior.',
            ],
          },
        ],
      },
      { h2: 'Contador de comisiones y tu semana', id: 'fee-meter' },
      { p: 'Tu volumen, comisiones, financiación y resultado neto recientes de un vistazo, y tus últimos 7 días: operaciones al día, maker y taker, activaciones de Guard.' },
      {
        more: 'Qué cuenta',
        body: [
          {
            ul: [
              '**Comisiones, financiación, neto** — de las operaciones, solo las cerradas, la comisión de RXN y la de Hyperliquid por separado; **volumen** — el de Hyperliquid, la misma cifra que junto al valor de tu cuenta.',
              '**La semana** — operaciones al día, maker y taker, y cuántas veces se activó Guard.',
              '**Solo hechos** — ni puntuaciones ni consejos.',
            ],
          },
        ],
      },
      { h2: 'Recibo de operación', id: 'receipt' },
      { p: 'Tras cada orden, lo que prometió el ticket junto a lo que se ejecutó: precio, deslizamiento, comisiones y la diferencia.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'Al pulsar, el terminal guarda lo que mostró el ticket —el precio medio esperado, el deslizamiento, las comisiones de Hyperliquid y de RXN, la liquidación— bajo el id de la orden, solo en tu dispositivo. Cuando la orden se ejecuta, el recibo pone las ejecuciones al lado y dice de dónde vino cualquier diferencia.' },
          {
            ul: [
              '**Dónde** — junto a la orden en el historial, en el **Diario** del terminal y en la pestaña **Diario** de [rxn.gg/portfolio](/portfolio).',
              '**Por qué difiere** — el libro se movió entre la pulsación y la ejecución, una parte mayor de lo esperado tomó del libro o esperó en él, o solo se ejecutó una parte. Una orden que moviste después de pulsar se compara solo por sus comisiones.',
              '**Solo con ejecuciones** — lo ejecutado cuadra con las ejecuciones al céntimo; una ejecución más cara se dice tan claro como una más barata.',
              '**Sin promesa, dicho** — un cierre desde la posición, una orden de otra app o dispositivo, el stop de Guard, un take profit o stop loss, una orden de un algoritmo o agente: solo las ejecuciones.',
              '**La financiación** es de la posición, no de la orden: sigue en tu historial y en el contador de comisiones.',
            ],
          },
        ],
      },
      { h2: 'Diario de algoritmos', id: 'journal' },
      { p: 'Cada sesión de Chase, Escalonada, TWAP, un grid o un bot: el plan junto a lo que ejecutaron sus órdenes.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'Cuando un algoritmo arranca, el terminal guarda su plan en tu dispositivo: el tamaño, el peor precio, el punto medio del libro y el precio completo que el ticket calcula para él. Cada orden que coloca se anota por su id, y sus ejecuciones se buscan en Hyperliquid por ese id.' },
          {
            ul: [
              '**Dónde** — la lista **Algoritmos** del **Diario** del terminal y de la pestaña **Diario** de [rxn.gg/portfolio](/portfolio). El recibo de una orden de un algoritmo abre su sesión.',
              '**Lo real** — cada orden y cómo encontró el libro, las partes maker y taker, el precio medio frente al punto medio del inicio, las comisiones de Hyperliquid y de RXN, al céntimo.',
              '**La comprobación** — las ejecuciones de sus órdenes se ponen junto a las que Hyperliquid marca con la etiqueta del algoritmo. Si difieren, la página dice en cuánto.',
              '**Interrumpido, dicho** — un Chase corre en la página. Si la página se cierra, su sesión aparece como interrumpida, nunca como terminada. El TWAP de Hyperliquid y las órdenes de una escalonada viven en Hyperliquid.',
              '**En el modo demo** — Chase y TWAP sin dinero real, con el mismo diario; también los bots y los grids. Con la demo apagada, una sesión espera y sigue cuando vuelve; reiniciar la cuenta la termina.',
              '**Privado** — las sesiones se quedan en este navegador, y cada una puede guardarse como CSV. Nada se envía a un servidor.',
            ],
          },
        ],
      },
      { h2: 'Diario de trading', id: 'trader-journal' },
      { p: 'Tus operaciones y tu semana.' },
      {
        more: 'Cómo funciona',
        body: [
          { note: 'El diario de trading aún no está activado en este sitio.', tone: 'off', when: '!journal' },
          { p: 'En la pestaña **Diario** de [rxn.gg/portfolio](/portfolio), RXN lee tus ejecuciones en Hyperliquid y reconstruye cada operación que abriste tú — en RXN o en cualquier otra app — con lo que mostraba el mercado al abrirla.' },
          {
            ul: [
              '**En la entrada** — la tendencia en 1 hora, 4 horas y 1 día según las velas de Hyperliquid, el precio, la financiación de esa hora y hasta tres titulares de esa hora de [RXN News](/news), cada uno con sus fuentes.',
              '**Tu plan** — una operación que abriste desde el ticket con un plan lo conserva: por qué entraste, tu stop y cuánto arriesgaste, tal como estaban en el ticket al enviar la orden. Se queda en este navegador, por billetera.',
              '**Tu nota** — una línea tuya en una operación. Se queda en este navegador, por billetera; no se envía nada a ningún servidor.',
              '**Repetición** — una operación cerrada abre su [repetición](/docs/portfolio#replay), como en el historial de operaciones.',
              '**La semana** — operaciones cerradas esta semana, de lunes a domingo según el reloj de tu dispositivo: a favor de la tendencia en los tres plazos, en contra en los tres, y abiertas después de que Guard cerrara dos veces en 6 horas el mismo mercado y lado. Cada una es un número y su neto tras comisiones y financiación; planes cumplidos y rotos cuando haya planes. Un plan se rompe cuando la posición supera su tamaño o la operación pierde más de 1,5 veces su riesgo. Un plan roto por el tamaño nunca hace esperar a la semana: está roto con cualquier financiación, y el neto bajo «Plan roto» se ajusta cuando se lee su financiación. Mientras carga la financiación de cualquier operación con plan de la semana cuyo veredicto aún podría cambiar (un plan cumplido, o roto por la pérdida), cumplidos y rotos muestran «al cargar la financiación», también los rotos por el tamaño, en lugar de un veredicto que podría cambiar.',
              '**Qué no se cuenta** — una operación abierta hace más de 30 días, o antes de la más antigua de las últimas 2.000 ejecuciones que entrega Hyperliquid, no está en el diario, y la semana dice cuántas de sus operaciones cerradas quedan fuera. Cada resultado es tras comisiones y la financiación de las horas en que la operación estuvo abierta; el Historial de operaciones muestra ejecuciones sin financiación. Una operación cuya financiación no cargó lleva la marca «sin financiación».',
              '**HIP-3** — una operación en xyz, io, para o mkts lleva su financiación como cualquier otra. En otro dex HIP-3 Hyperliquid no entrega entera la financiación: esa operación es solo tras comisiones, su fila dice «sin financiación» y, abierta, «Hyperliquid no entrega entera la financiación de este mercado».',
              '**Solo hechos** — una tendencia es lo que hizo el precio, no un pronóstico. Sin puntuaciones ni consejos.',
            ],
          },
        ],
      },
      { h2: 'Diario', id: 'journal-page' },
      { p: 'Cada operación completa, con su gráfico.' },
      {
        more: 'Detalles',
        body: [
          { note: 'La página del diario aún no está activada en este sitio.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) está en el menú junto a Mercados y, en el teléfono, en Yo, justo debajo de tu cuenta. Real y modo demo van por separado: el modo demo no necesita billetera.' },
          {
            ul: [
              '**Una operación completa** — RXN arma cada operación con tus ejecuciones en Hyperliquid, desde la primera hasta la que devuelve la posición a cero: con aumentos, cierres parciales y un giro a través de cero. La operación aparece en cuanto se cierra.',
              '**Su gráfico** — el propio gráfico del terminal, detenido poco después de la operación, con sus herramientas: cada ejecución con su tamaño, la entrada media, y el stop y el objetivo desde que cada uno se colocó hasta que se quitó.',
              '**Tus líneas** — las líneas que dibujaste en ese mercado hasta el cierre aparecen en el gráfico de la operación, con los pagos de financiación y el tramo en que estuvo abierta. Un nivel que dibujes en la tarjeta se queda con la operación.',
              '**Segundos** — en una operación de menos de 15 minutos, RXN guarda las velas de un segundo que la página de operar recibió mientras estaba abierta, desde 2 minutos antes hasta 2 minutos después. Hyperliquid no da nada más fino que un minuto: si la página estaba cerrada o era otro dispositivo, la tarjeta lo dice y muestra minutos.',
              '**Su recorrido** — bajo el gráfico, cuánto estuvo la operación en ganancia y en pérdida en cada momento, el máximo de cada una con su hora, y qué hizo el precio tras la salida: por ejemplo, cuándo se habría ejecutado tu objetivo.',
              '**Su dinero** — antes de costos; la comisión de Hyperliquid, la de la app y la financiación por separado; luego tras costos, al centavo, como los escribe Hyperliquid. El deslizamiento frente al precio del ticket donde este dispositivo lo guardó, y cuánto tenía que moverse el precio para cubrir los costos.',
              '**Su financiación** — de cada hora en que la operación estuvo abierta. Hasta leerla, la operación dice «Solo tras comisiones» y por qué: cerrada hace minutos; aún no leída entera, y la próxima visita sigue; o guardada de ejecuciones que Hyperliquid ya no entrega.',
              '**HIP-3** — en xyz, io, para y mkts la financiación cuenta igual que en los mercados de Hyperliquid. Una operación en otro dex HIP-3 es solo tras comisiones y dice que Hyperliquid no entrega entera su financiación.',
              '**Plan frente a realidad** — una operación abierta desde el ticket con un plan lo conserva: por qué, el stop, el objetivo y el riesgo. R es el resultado en unidades de ese riesgo; sin un riesgo conocido no hay R.',
              '**Hechos de tus órdenes** — aumentada más allá del plan; el stop acercado, movido al breakeven o alejado; cerrada por el stop, en el objetivo o a mano antes del objetivo.',
              '**Tus notas** — motivos de entrada y salida en un toque y los tuyos, una línea, una nota sobre cinco y qué recordar. Viven en este navegador; en todos tus dispositivos — [Notas en todos tus dispositivos](/docs/portfolio#journal-notes).',
              '**Las cifras** — de 7 días, 30 días o todo: el resultado tras costos, la parte de operaciones en ganancia, la ganancia y la pérdida medias, la ganancia por cada dólar de pérdida, la mayor caída, el resultado acumulado y cada día del mes.',
              '**Solo hechos** — las horas están en tu hora local. Sin puntuación ni consejos; una pérdida se muestra tan claro como una ganancia.',
              '**Instantánea del libro (DOM)** — captura el libro L2 real de Hyperliquid al entrar y salir, sincronizado con la repetición para ver profundidad, spread y muros de liquidez.',
              '**Tarjeta de operación** — descarga o copia en un clic una tarjeta PNG 1200×675 con resultado neto, comisiones explícitas, versión de estrategia y balance del libro al entrar.',
              '**Real, Demo y Simulador** — las operaciones reales, Demo y el Simulador histórico se mantienen separados para que la práctica nunca altere tus estadísticas reales.',
            ],
          },
        ],
      },
      { h2: 'Dónde pierdes dinero', id: 'journal-insight' },
      { p: 'Qué te cuesta dinero.' },
      {
        more: 'Detalles',
        body: [
          { note: 'Esta parte del diario aún no está activada en este sitio.', tone: 'off', when: '!journalInsight' },
          { p: 'En [rxn.gg/journal](/journal), sobre las mismas operaciones: filtros, tres conclusiones en dólares, el precio de las reglas rotas, las operaciones por mercado y por tiempo, cada semana y cada día, y una hoja de cálculo.' },
          {
            ul: [
              '**Filtros** — mercado, Long o Short, ganancia o pérdida, con plan o sin él, un motivo que marcaste, reglas cumplidas o rotas. Las cifras, las conclusiones y la lista siguen el filtro.',
              '**Lo que te cuesta dinero** — a partir de 30 operaciones en el periodo; con menos, la página dice cuántas faltan. Una conclusión reúne 5 operaciones o más, perdió dinero en total y rindió peor que tu operación media; muestra qué dio el resto sin ella y las operaciones que la forman.',
              '**Tres tipos** — cómo operas (justo después de una pérdida, aumentando una operación en pérdida, un tamaño de más del doble del habitual, sin plan donde sueles usar planes), cuándo (una hora o un día de la semana) y qué (un mercado o un motivo): lo más caro de cada uno.',
              '**Romper tus propias reglas** — una operación que superó el tamaño de su plan, perdió más de 1,5 veces el riesgo del plan o cuyo stop se alejó del precio. La página muestra cuánto costaron estas operaciones y el resultado sin ellas.',
              '**Mis reglas** — con ellas, también la operación que perdió más de 1,5 veces el riesgo por operación, se abrió con el límite de pérdida del día o el presupuesto de la semana ya agotados, o no tenía plan con «Solo con plan» activo. Tus reglas se miden tal como están ahora.',
              '**Demo y otras cuentas** — en Demo solo cuenta un stop movido más lejos: Demo no guarda planes. En la cuenta de otra persona cuentan sus stops y los planes que este dispositivo guardó para ella, nunca tus reglas.',
              '**Detalles** — el resultado por operación, las rachas más largas de ganancias y de pérdidas, cuánto tiempo mantuviste las ganadoras y las perdedoras, y lo que se llevaron los costos: la comisión de Hyperliquid, la de la app y la financiación por separado. Luego, por mercado, Long y Short, la hora y el día de la semana en que abriste (tu hora local), cuánto tiempo las mantuviste, el tamaño y los motivos que marcaste.',
              '**Financiación leída** — «Detalles» indica para cuántas operaciones se leyó la financiación; donde no, cuenta como 0.',
              '**Días y semanas** — cada semana frente a la anterior, a favor de la tendencia y en contra, planes cumplidos y rotos, y cada día; un día abre sus operaciones.',
              '**Exportar** — las operaciones mostradas en un CSV: horas en UTC y locales, entrada y salida, tamaño, el resultado antes de costos, las dos comisiones y la financiación por separado, el resultado tras costos, R, cómo terminó, qué rompió y tus motivos. Se genera en tu navegador y no se envía a ningún lado.',
              '**El archivo** — un día elegido en el calendario limita la exportación a ese día. Las horas locales llevan su diferencia con UTC, los motivos van separados por « | » y Excel abre el archivo con sus letras intactas.',
              '**Solo hechos** — cada número sale de tus operaciones. A un grupo pequeño no se le llama patrón; sin puntuación ni consejos.',
              '**Memoria del trader y Coach IA** — agrupa operaciones cerradas por mercado, franja local de cuatro horas, disciplina de estrategia y errores repetidos (desde 3 operaciones), junto con un chat IA basado únicamente en tus cifras.',
            ],
          },
        ],
      },
      { h2: 'Notas en todos tus dispositivos', id: 'journal-notes' },
      { p: 'En todos tus dispositivos.' },
      {
        more: 'Detalles',
        body: [
          { note: 'Las notas en todos los dispositivos aún no están activadas en este sitio: se quedan en el navegador donde se escribieron.', tone: 'off', when: '!journalStore' },
          { p: 'Una firma de tu billetera en cada dispositivo las lleva a todos tus dispositivos: no es una transacción, sin gas ni aprobación. Sin ella, y siempre en modo demo, se quedan en ese navegador.' },
          {
            ul: [
              '**Guardado para ti** — Hyperliquid da velas de un minuto solo por unos días, y las últimas 2,000 órdenes y 10,000 ejecuciones de una cuenta. Con tus notas en todos tus dispositivos, RXN guarda de su lado las ejecuciones, la financiación, el stop, el objetivo, las velas de un minuto y los segundos de cada operación.',
              '**Leído a tiempo** — varias veces al día RXN lee las operaciones que ningún dispositivo guardó aún, así que una operación más antigua también se abre con su gráfico.',
              '**Sincronización del espacio** — la misma sincronización firmada en la nube lleva tu Plan del día (★), estrategias propias, etiquetas y alertas del screener entre ordenador, web y teléfono.',
            ],
          },
        ],
      },
      { h2: 'Modos de cuenta en palabras simples', id: 'modes' },
      { p: 'El modo de tu cuenta en Hyperliquid, en Portafolio, con lo que significa para tu margen en una frase.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'Hyperliquid tiene tres modos de cuenta. RXN lee el tuyo en Hyperliquid y lo muestra en [rxn.gg/portfolio](/portfolio) y bajo el ticket; con un toque ves en qué se diferencian los tres.', when: '!ticket2' },
          { p: 'Hyperliquid tiene tres modos de cuenta. RXN lee el tuyo en Hyperliquid y lo muestra en [rxn.gg/portfolio](/portfolio); con un toque ves en qué se diferencian los tres.', when: 'ticket2' },
          {
            ul: [
              '**Estándar** — cada plataforma de perpetuos tiene su propio saldo, aparte del spot. Las posiciones cruzadas de una plataforma comparten su saldo y se liquidan juntas; una posición aislada se sostiene con su propio margen. Sin tope diario de acciones.',
              '**Cuenta unificada** — un saldo por token, en spot: su USDC es el margen de los perpetuos de Hyperliquid y de cada plataforma en USDC. Hasta {unifiedActions} acciones al día.',
              '**Margen de portafolio** — spot y perpetuos comparten margen como un solo portafolio; tokens como HYPE y BTC cuentan como margen por parte de su valor. Al superar un ratio de margen del {pmLiquidation}, la cuenta puede liquidarse por partes. Hasta {unifiedActions} acciones al día.',
              '**Solo hechos** — la línea dice tu modo y en qué se diferencian los otros, sin consejos. El modo es un ajuste de tu cuenta en Hyperliquid; las claves de RXN nunca lo cambian.',
            ],
          },
        ],
      },
      { h2: 'Riesgo de toda la cuenta', id: 'risk' },
      { p: 'Una pantalla para todas las plataformas a la vez: margen hasta la primera liquidación, exposición por clase, financiación al día y prueba de estrés.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'En [rxn.gg/portfolio](/portfolio), RXN lee tus posiciones en Hyperliquid y en cada plataforma HIP-3 y las cuenta con su motor. Un chip junto al valor de tu cuenta en el terminal dice lo mismo.' },
          {
            ul: [
              '**Una cifra**: cuánto pueden moverse los precios antes de la primera liquidación: un mercado solo, una clase o todos los precios a la vez.',
              '**Por clase**: cripto, acciones, índices, materias primas, divisas y el resto, long y short, con la financiación al día en dólares.',
              '**Prueba de estrés**: todos los precios o una clase, un 5, 10 o 20% abajo o arriba: el cambio, la cuenta después y lo que se liquida. Las posiciones cruzadas comparten el saldo de su plataforma —en una cuenta unificada, el de su token— y van juntas.',
              '**Margen de portafolio**: Hyperliquid no da precio de liquidación ahí; la tarjeta indica el ratio de margen de {pmLiquidation} por encima del cual liquida la cuenta por partes.',
              '**Lo no leído no es «con margen»** — si una plataforma o las condiciones de un mercado no cargan, el indicador dice «Incompleto», nunca «Con margen».',
              '**Solo hechos**: a los precios movidos, antes de cualquier liquidación; sin consejos.',
            ],
          },
        ],
      },
      { h2: 'Mis reglas', id: 'my-rules' },
      { p: 'Una pantalla con tus propios límites: presupuesto semanal, riesgo por operación, límite diario, “Solo con plan”, aviso de tendencia, pausa tras Guard.' },
      { note: '“Mis reglas” no está activado en este sitio.', tone: 'off', when: '!plan' },
      { note: 'Versión temprana: toda orden tuya (ticket, libro, gráfico o tecla) y cada grid aplican las reglas; otros bots y agentes, después.', tone: 'info', when: 'plan' },
      {
        more: 'Qué hace cada regla',
        when: 'plan',
        body: [
          {
            ul: [
              '**Dónde** — en [Portafolio](/portfolio), en el ticket y, en el móvil, en **Yo**. Se guardan en este navegador para esta billetera.',
              '**Presupuesto semanal** — lo máximo que puede perder la semana: operaciones cerradas, comisiones y financiación, desde el lunes a las 00:00 en tu dispositivo.',
              '**Riesgo por operación** — lo máximo que pierde una operación en su stop, con comisiones y deslizamiento. Si lo dejas vacío: {planRiskShare} del presupuesto semanal.',
              '**Límite diario** — el [mismo límite](/docs/trading#day-limit) que en el ticket, nunca uno segundo.',
              '**Solo con plan** — desactivado por defecto. Activado: una operación solo se abre con un plan — por qué entras, dónde te equivocas, cuánto arriesgas.',
              '**Avisar contra la tendencia** — activado por defecto: una línea amarilla, nunca un bloqueo. Una tendencia es lo que hizo el precio, no un pronóstico.',
              '**Pausa tras Guard** — cuando Guard cierra una posición, no hay nuevas entradas en ese mercado durante {planPauses} h.',
              '**Lo más estricto, al instante; lo más flexible, desde el lunes**; el límite diario, desde la medianoche. Cerrar, los stops, Guard y Pánico siempre funcionan.',
            ],
          },
        ],
      },
      { h2: 'Seguro', id: 'safety' },
      { p: 'Para que una operación no se coma diez buenas: límites que mantiene la propia ruta de la orden.' },
      { note: 'El seguro no está activado en este sitio.', tone: 'off', when: '!safety' },
      {
        more: 'Cómo funciona',
        when: 'safety',
        body: [
          {
            ul: [
              '**Dónde** — en [Mis reglas](/docs/portfolio#my-rules), en un grupo propio. Se guarda en este navegador para esta billetera.',
              '**Desde el diario** — **Convertir en regla** toma tu racha más larga de pérdidas del periodo y abre Mis reglas con una pausa más corta elegida; tú decides si guardarla.',
              '**Riesgo por operación** — una orden cuyo peor caso lo supera: la pérdida en su stop, en el disparo de Guard o, sin ninguno, su margen (aislado) o toda la cuenta (cruzado).',
              '**Operaciones al día** — operaciones nuevas abiertas desde cero desde la medianoche en tu dispositivo, en todos los mercados y en cualquier aplicación.',
              '**Pérdidas seguidas** — tras 2, 3 o 5 operaciones perdedoras seguidas, una pausa de 1, 4 o 24 horas sin operaciones nuevas; cada pérdida más la reinicia. Una operación que queda en cero antes de comisiones, o una de entrada y salida a mercado que solo perdió el spread, no es una pérdida.',
              '**Siempre avisa** — una orden mayor que la operación de hoy que acaba de perder (un giro cuenta solo lo que abre más allá de tu posición), y sumar a una posición que está en pérdida. Una posición que pierde menos que sus comisiones de entrada y salida aún no está en pérdida.',
              '**Modo estricto** — desactivado por defecto. Desactivado: cada hallazgo es una línea junto al botón y la orden sale. Activado: una orden nueva que añade riesgo y rompe cualquiera de ellos no sale. Cerrar, reducir, los stops, Guard y Pánico siempre funcionan.',
              '**Sin esperas** — se cuenta en tu dispositivo con lo que la página ya leyó: sin petición y sin pausa antes de la orden.',
              '**Lo que no es** — un límite no topa la pérdida en sí: el deslizamiento y una liquidación pueden llevarse más que el stop. Solo frena órdenes enviadas a través de RXN; otra aplicación con la misma billetera no se frena, aunque sus operaciones cuentan.',
            ],
          },
        ],
      },
      { h2: 'Tendencia y plan', id: 'plan' },
      { p: 'Tres luces de tendencia junto a Long y Short, y un plan en tres líneas: por qué entras, dónde te equivocas, dónde cobras.' },
      { note: 'La tendencia y el plan en el ticket no están activados en este sitio.', tone: 'off', when: '!plan' },
      {
        more: 'Cómo funciona',
        when: 'plan',
        body: [
          {
            ul: [
              '**Tendencia** — al alza, a la baja o lateral en velas de Hyperliquid de 1 hora, 4 horas y 1 día: la regla con la que operan los agentes de tendencia de RXN. Lo que hizo el precio, no un pronóstico.',
              '**Plan** — a un toque en el ticket: por qué entras (tendencia, nivel, noticia, otro), dónde te equivocas (tu stop o el de Guard), dónde cobras. RXN calcula el tamaño con tu riesgo en el stop, con ambas comisiones y {planSlippage} de deslizamiento en cada sentido; **Usar** pone el tamaño, el stop y el take en el ticket.',
              '**Solo el plan de ahora** — al precio medio del libro en el momento de pulsar. Sin tocarlo {planKeep} minutos, la tarjeta empieza de nuevo.',
              '**Solo con plan** — desactivado por defecto. Activado en [Mis reglas](/docs/portfolio#my-rules): una operación se abre solo con un plan de su mercado y lado, nunca mayor que el plan.',
              '**Tus reglas retienen el botón** — también un presupuesto semanal gastado y la pausa tras Guard, con cuándo se abre de nuevo; el inicio de un grid las oye como la posición que puede formar. Cerrar, los stops, Guard y Pánico siempre funcionan.',
              '**Líneas amarillas, nunca un bloqueo** — contra la tendencia en las tres; Guard cerró este mercado y lado {planReentry} veces en {planReentryHours} horas; dinero añadido tras el límite de pérdida del día; una posición de noche ({planNight}, desde {planNightLead} horas antes): dónde está tu salida, la financiación, la peor noche de las últimas {planNights}.',
              '**Tuyo, no un consejo** — RXN dice lo que hizo el precio y lo que arriesga el plan. No se promete ninguna ganancia.',
            ],
          },
        ],
      },
      { h2: 'Espacios de equipo', id: 'teams' },
      { p: 'Para un fondo, una mesa o una DAO: varias cuentas, roles, límites compartidos y un solo diario.' },
      {
        more: 'Cómo funcionará',
        body: [
          {
            ul: [
              '**Subcuentas** — las propias de Hyperliquid, que se abren cuando una cuenta ha operado lo suficiente; una sola clave puede firmar por todas.',
              '**Roles** — quién puede operar y quién solo puede mirar; cada miembro firma con su propia billetera.',
              '**Límites compartidos** — un límite diario y mandatos para todas las cuentas del equipo.',
              '**Un solo diario** — cada operación de cada miembro, en un solo lugar.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Predicciones',
    description: 'Mercados de predicción en RXN: HIP-4 de Hyperliquid y, vía AGG, Polymarket y más; cómo paga una acción, comisiones, coberturas y el radar de probabilidades.',
    lead: 'Compra Sí o No sobre una elección, un partido o un precio, con el mismo saldo que tus perpetuos.',
    blocks: [
      {
        steps: [
          { title: 'Elige un resultado', text: 'Cripto, deportes, macro y mercados, cada uno con su probabilidad.' },
          { title: 'Compra Sí o No', text: 'El precio de una acción, de 0 a {sharePays}, se lee como la probabilidad del mercado.' },
          { title: 'Espera o vende antes del final', text: 'Una acción ganadora paga {sharePays}; una perdedora no paga nada.' },
        ],
      },
      { scheme: 'outcome', labels: ['{exShare} por acción ≈ {exChance} de probabilidad', 'Gana tu lado: {sharePays} por acción', 'Pierde tu lado: nada'], caption: 'Sin apalancamiento ni liquidación: lo que puedes perder es lo que pagaste.' },
      { note: 'La pestaña Predicciones no opera en este sitio.', tone: 'off', when: '!predictions' },
      { h2: 'Cómo funciona un mercado de predicción', id: 'how' },
      { p: 'En un libro se negocian acciones **Sí** y **No** de cada resultado. Su precio es la probabilidad del mercado, no un pronóstico.' },
      {
        more: 'Probabilidad, mercados poco líquidos y vender antes',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'La pestaña Predicciones: eventos por tema, el principal con su probabilidad en el tiempo y sus precios de Sí y No.',
            alt: 'La pestaña Predicciones del terminal de RXN: Eventos junto a Fast, Radar y Bots, un campo de búsqueda, pestañas de eventos en tendencia, que terminan pronto, nuevos y guardados, filtros por tema y el evento principal —BTC por encima de un precio a una hora fija— con su probabilidad, sus precios de Sí y No y su gráfico.',
          },
          { p: 'Cada pregunta tiene resultados; cada resultado tiene un lado **Sí** y un lado **No** que se negocian entre personas en un libro. El precio de una acción, de 0 a {sharePays}, se lee como la probabilidad que le da el mercado: {exShare} es alrededor del {exChance}. Si tu lado gana, cada acción paga {sharePays}; si pierde, nada. Puedes vender antes del final al precio del momento. No hay apalancamiento ni liquidación.' },
          { p: 'La probabilidad que muestra RXN es el punto medio del libro cuando el spread es de 10 puntos (10¢) como máximo; si no, dice “Mercado poco líquido”, y sin libro muestra la última operación como tal. Es una lectura del precio del mercado, no un pronóstico ni un consejo. Un botón siempre muestra el precio al que se ofrece un lado. Con un libro poco líquido dice “Ilíquido” donde va el pago; solo un lado ofrecido ahí a 97¢ o más, o que nadie ofrece, no muestra precio. El libro de órdenes del evento muestra todas las órdenes.' },
        ],
      },
      { h2: 'Mercados de resultados de Hyperliquid', id: 'hip4' },
      { p: 'Se operan en la propia Hyperliquid, en tu propia cuenta, con la misma billetera y la misma clave que los perpetuos.' },
      {
        more: 'Saldos, comisiones y liquidación',
        body: [
          { p: 'Categorías tal como las clasifica Hyperliquid: cripto, deportes, macro, mercados. Las acciones se compran con tu USDC spot y quedan entre tus saldos; si el saldo spot no alcanza, el ticket ofrece mover USDC ahí con una sola firma.' },
          {
            ul: [
              'Comisión de RXN: {hip4BuyFee} en una compra; {hip4SaleFee} en una venta que puede tomar liquidez, 0 en post only.',
              'Hyperliquid: sin comisión en una compra; una venta y una liquidación ganadora pagan la comisión spot de Hyperliquid como una venta que toma liquidez.',
              'Antes de firmar, el ticket muestra la comisión de RXN en dólares, lo que se lleva la compra en total y lo que paga una ganancia, ya con todas las comisiones; se abre con la suma más baja que acepta el mercado.',
              'La liquidación es automática, en tu cuenta, cuando Hyperliquid liquida el resultado.',
            ],
          },
        ],
      },
      { h2: 'AGG: Polymarket y más', id: 'agg' },
      { p: 'A través de **AGG**, RXN muestra eventos de Polymarket y otras plataformas; los de {aggViewOnly} son solo para ver.', when: 'agg' },
      { note: 'No se lista aquí: Predicciones muestra mercados de Hyperliquid. Lo comprado vía AGG sigue en Mías.', tone: 'off', when: '!agg' },
      {
        more: 'Cuatro pasos con AGG, y su límite',
        body: [
          { p: 'A través de **AGG** (agg.market), RXN muestra eventos de Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX y otras plataformas en las mismas tarjetas. Cada tarjeta indica dónde se liquida —“Se liquida en Polymarket · vía AGG”— y las reglas propias de la plataforma están detrás de la “i”.' },
          { p: '{aggViewOnly} solo ejecutan con tu propia clave en la plataforma, que RXN no tiene: sus eventos dicen **Solo ver** y no tienen botón de compra.' },
          { p: 'Por ahora, una compra desde tu propia billetera pasa por {aggBuyVenues}; otra plataforma se suma en cuanto todo su recorrido se haya probado aquí.', when: 'aggSelf' },
          {
            ol: [
              '**Inicia sesión con tu billetera** — una firma de texto (SIWE), sin transacción.',
              '**Fondea tu cuenta de AGG** — AGG le da a tu billetera su propia dirección de depósito para USDC en las redes que indica (primero Arbitrum y Base).',
              '**Compra** — ingresa el monto; RXN obtiene una cotización en vivo: acciones, el precio, lo que ganas y cada comisión. Revisa y luego confirma.',
              '**Retira** — solo a la billetera con la que iniciaste sesión. [Retirar de AGG](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Inicia sesión con tu wallet**: una firma de texto (SIWE), sin transacción.',
              '**Compra**: escribe el importe; RXN obtiene una cotización en vivo según tu cuenta de Hyperliquid y tu wallet: acciones, precio, lo que ganas y cada comisión. Revisa y confirma.',
              '**Firma cada paso**: tu wallet firma la orden y lo demás que pida el mercado, cada paso con su nombre; una aprobación es una transacción que envías tú.',
              '**Tus acciones**: en tu propia cuenta del mercado.',
            ],
            when: 'aggSelf',
          },
          { p: 'Una primera compra que se ejecuta en Hyperliquid pide una firma más: una clave que permite a AGG colocar órdenes en toda tu cuenta de Hyperliquid, perpetuos incluidos, durante {aggKeyDays} días. Nunca puede retirar, queda sellada en tu navegador y puedes desactivarla.', when: 'aggHlKey' },
          { p: 'Una orden de AGG puede gastar como máximo {aggMax}, comisiones incluidas, con un deslizamiento de hasta el 2%.' },
        ],
      },
      { h2: 'Cobrar', id: 'cash-out' },
      { p: '**Mías** lista lo que tienes; **Cobrar** vende una parte o todo.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!cashOut' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Mías** — los resultados de Hyperliquid que tienes, y los de AGG si iniciaste sesión en Predicciones: el lado, las acciones, el precio medio y el actual, el valor y el resultado en dólares y en porcentaje — una pérdida con la misma claridad que una ganancia. La suma de Hyperliquid es después de las comisiones de una venta; la de AGG, a su precio antes de comisiones; las dos nunca se suman. Lo que ya terminó aparece debajo.',
              '**La parte** — 25, 50 o 75%, o Máx. Solo se ofrecen las partes que una venta puede tomar ahora. Antes de pulsar: lo que recibes, las acciones, cada comisión y lo que sigue en tu poder; el resto, en **Detalles**.',
              '**Mantener hasta el resultado** — una posición que ninguna venta puede tomar ahora lo dice, con el motivo: vale menos que la venta mínima, nadie compra o sus acciones están en una orden abierta. Se liquida con su mercado de todos modos.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Quién firma** — tu clave de RXN, como en cualquier orden, así que el trading debe estar activado. La venta es una orden límite que toma lo que hay en el libro a su precio o mejor, y nada más. Al pulsar, las cifras se recalculan con el libro de ese momento: si algo se movió, no se envía nada.',
              '**Adónde va el dinero** — a tu saldo spot en Hyperliquid.',
              '**Comisiones** — la comisión spot de Hyperliquid como una venta que toma liquidez, y la de RXN, {hip4SaleFee}. Una parte que vale menos que la venta mínima de Hyperliquid, {cashOutLeast}, no se ofrece.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**El precio** — la cotización propia de AGG para la parte: las comisiones de la plataforma y el gas; RXN no cobra nada en una venta. Una parte que vale menos de {aggLeast} no se ofrece.',
              '**Desde tu saldo de AGG** — RXN hace la venta a través de AGG con tu sesión de AGG: no hay nada que firmar. El dinero va a tu saldo de AGG.',
              '**Desde tu propia billetera de Polymarket** — tu billetera firma cada paso, y RXN ata cada uno a esta venta: su token, sus acciones y lo mínimo que puede dar una acción. El dinero se queda en esa billetera; [Retirar](/docs/predictions#agg-withdraw) te lo envía.',
              '**Dónde** — solo donde el trading con AGG está abierto, para la billetera con la que iniciaste sesión en Predicciones. Mientras AGG opera en simulado, las cifras y lo vendido dicen **Simulado**.',
            ],
          },
        ],
      },
      { h2: 'Retirar de AGG', id: 'agg-withdraw' },
      { p: 'Solo a la billetera con la que iniciaste sesión.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'Cómo funciona',
        body: [
          { h3: 'Desde tu propia billetera de Polymarket' },
          { note: 'No está activado en este sitio.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Dónde** — donde una compra se paga desde tu propia billetera, **Mías** en la pestaña Predicciones muestra tu **Billetera de Polymarket** en cuanto tiene al menos {aggWithdrawLeast}: las compras salen de ella y el dinero de una venta llega a ella. **Retirar** está en su tarjeta.',
              '**Antes de firmar** — el importe (Todo retira el saldo entero) y las cifras de AGG para él: lo que llega y la comisión. RXN no cobra nada en un retiro.',
              '**Quién firma** — tu billetera, en Polygon, en cada paso que pide AGG. RXN revisa antes cada paso: solo puede pagar desde esa billetera, solo a tu propia dirección y no más de lo que pediste. Cualquier otra cosa no se firma y el retiro se detiene.',
              '**Adónde va** — a tu propia dirección en Polygon. Al final se indica lo que llegó y en qué token: USDC, o USDC.e o pUSD si fue eso lo que llegó. Para USDC, **Pasarlo a Hyperliquid** abre el puente; moverlo desde Polygon cuesta un poco de POL para el gas.',
              '**Solo dinero real** — mientras AGG opera en simulado no hay nada real que retirar.',
            ],
          },
          { h3: 'Desde tu saldo de AGG' },
          { note: 'No está activado en este sitio.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Dónde** — la tarjeta del saldo de AGG sobre la compra de un evento de AGG, con **Añadir** y **Retirar**.',
              '**Antes de confirmar** — el importe, la red (de las que indica AGG), lo que llega, la comisión y cuánto tarda aproximadamente. Si lo que llega baja antes de enviarse, ves la nueva cifra y confirmas de nuevo. RXN no cobra nada en un retiro.',
              '**Quién firma** — nadie: tu sesión de AGG, sellada por RXN, se lo pide a AGG, sin clave y sin firma. Siempre va a la billetera con la que iniciaste sesión; para una red distinta de aquella en la que entró una smart wallet, primero confirmas que también controlas esa dirección allí.',
              '**Sigue abierto** — incluso con el trading desactivado. Mientras AGG opera en simulado, no se ofrece ni Añadir ni Retirar.',
              '**Seguido hasta el final** — la tarjeta sigue el retiro hasta que AGG lo liquida; mientras no se conoce su estado, no empieza ninguno nuevo.',
            ],
          },
        ],
      },
      { h2: 'Países', id: 'countries' },
      { p: 'Algunos lugares están cerrados a las predicciones; solo tú eres responsable de si están permitidas donde estás.' },
      {
        more: 'Plataforma por plataforma',
        body: [
          { p: 'RXN, AGG y cada plataforma cierran sus propios lugares, y prevalecen los términos vigentes de la plataforma — [Jurisdicciones restringidas](/restricted#predictions).' },
          {
            table: {
              head: ['Plataforma', 'No disponible en'],
              rows: [
                ['Todas las predicciones en RXN', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG y cada plataforma a través de él', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Cobertura con un evento', id: 'hedge' },
      { p: 'Asegura una posición en perpetuos con un evento de precio del mismo activo, en un ticket con una sola revisión.' },
      {
        more: 'Cómo funcionará',
        body: [
          { p: 'Cuando un mercado tiene un evento de precio con libro —por ejemplo, “BTC por encima de un nivel en una fecha”—, la posición y el ticket ofrecen **Cubrir con un evento**. El ticket muestra lado a lado lo que pierde la posición si el precio termina más allá del nivel y lo que pagan entonces las acciones del evento, con cada comisión. Revisas ambos y firmas una vez.' },
          { note: 'Una cobertura es un seguro con precio: si el evento no ocurre, lo que pagaste por las acciones se pierde.', tone: 'warn' },
        ],
      },
      { h2: 'Página del evento', id: 'event' },
      { p: 'Junto a la probabilidad de un evento: lo nuevo sobre él, un aviso cuando la probabilidad se mueve y un perpetuo contra tu apuesta.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!predictEvent' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Novedades** — una línea sobre el gráfico: el último dato del cable de mercado de RXN para el activo que sigue el evento (un dato publicado, un listado, una financiación inusual, un gran movimiento, un artículo), o la fecha del calendario de la decisión de la Fed, la inflación o el empleo en EE. UU. de los que trata el evento. Sin novedades, no hay línea.',
              '**Avisarme** — la campana junto a la estrella: «se mueve N puntos» (de 1 a 50, cada vez, contando desde el último aviso, como mucho una vez cada 5 minutos) o «llega a X%» (una vez).',
              'Solo cuenta el punto medio de un libro de 10 puntos de ancho como máximo; un libro fino no dice nada. Llega por tus notificaciones mientras RXN está abierto; tus avisos aparecen bajo las cifras del evento y en el radar de cuotas, y cada uno se quita con un toque.',
              '**Cubrir con un perpetuo** — solo frente a una apuesta real: tus acciones de un evento de precio que sigue a un perpetuo de Hyperliquid, o el importe que escribes mientras la compra está abierta aquí; nunca en Demo, y en AGG solo cuando opera con dinero real.',
              '**Combinadas** — no se ofrecen varios eventos con un solo pago: AGG cotiza un resultado cada vez.',
            ],
          },
          { p: '**Insertar este evento** — una línea para cualquier web o blog: la probabilidad, un pequeño gráfico y un botón para operar en RXN, con tu código de socio. [Widgets](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'En el peor caso el precio supera la liquidación del perpetuo y vuelve antes del cierre: pierdes la apuesta y el margen del perpetuo. El perpetuo también tiene comisiones y funding.', tone: 'warn' },
          { h3: 'Cubrir con un perpetuo' },
          {
            ul: [
              'El perpetuo sale del modelo del radar de probabilidades de cómo se mueve la apuesta ahora, reducido hasta que su margen aislado no supera lo que la apuesta aún puede ganar, así que nunca puede perder más.',
              'Antes de abrir nada, la tarjeta muestra lo máximo que puede perder el perpetuo, qué parte del movimiento de la apuesta cubre y el movimiento con el que se liquida. No se ofrece en la última hora ni mientras ya tengas ese perpetuo: una orden ahí se sumaría a esa posición en su propio modo de margen. El ticket se abre con margen aislado.',
              '«Abrir en el ticket» rellena el ticket del terminal; lo revisas con sus comisiones, funding y precio de liquidación.',
            ],
          },
        ],
      },
      { h2: 'La mayor ganancia y pérdida', id: 'day' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!predictDay' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Qué** — una franja sobre el escaparate: la mayor ganancia de las últimas 24 horas en los mercados de predicción y, a su lado, la mayor pérdida en los mismos mercados.',
              '**De dónde** — datos públicos de Polymarket. Polymarket clasifica las mayores ganancias individuales de los mercados liquidados en las últimas 24 horas; las pérdidas no se clasifican, así que la pérdida se busca entre quienes tenían los mercados donde se liquidaron esas ganancias.',
              '**Toda la billetera** — cada tarjeta es el resultado completo de una billetera en su mercado: todos los lados que tuvo, abiertos y cerrados, con lo que entró, lo que volvió y la billetera, abreviada. Una cobertura que perdió un lado y ganó más en el otro no es una pérdida.',
              '**Hyperliquid** — sus mercados de eventos no publican quién tenía un mercado liquidado, así que la franja aún no los incluye.',
              '**Nada que mostrar** — no hay franja. Se lee como mucho cada cinco minutos, con unas pocas consultas al mercado cada vez.',
              '**Compartir** — publica la ganancia en X con un enlace a la pestaña de predicciones.',
            ],
          },
          { note: 'El resultado de otro no es un pronóstico: no dice nada del próximo mercado.', tone: 'warn' },
        ],
      },
      { h2: 'Análisis', id: 'brief' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!predictBrief' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**A qué apuestas**: qué significan Sí y No, quién liquida y con qué fuente, cuándo llega el resultado y qué cuenta: tiempo reglamentario o con prórroga, la media de un precio durante unos segundos.',
              '**Precio ahora**: la probabilidad, cómo se movió en una hora, un día y una semana, el máximo y el mínimo de la semana. Para el precio de una moneda: cuánto le falta hasta el nivel y en qué parte de los tramos pasados de igual duración se movió tanto; un recuento de sus propias velas, no una previsión.',
              '**Cuánto cuesta**: con la suma que escribes o una típica: acciones, el pago si gana, las comisiones de Hyperliquid y de RXN en la compra y en una venta, cuánto mueve el precio tu propia orden y el precio al que una venta antes del resultado recupera lo pagado.',
              '**Qué puede salir mal**: solo lo que muestran los datos: pocas órdenes a las que vender, poco tiempo, un precio en el extremo, una fuente fuera de Hyperliquid y toda la apuesta perdida si pierde. Sin datos, no hay tarjeta.',
              '**Precio de una moneda**: una línea al perpetuo de la misma moneda: aquí la pérdida se limita a lo apostado y nada se liquida; un perpetuo tiene apalancamiento, liquidación y financiación.',
            ],
          },
        ],
      },
      { h2: 'Screener de predicciones', id: 'screener' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!predictScreener' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Selecciones** — un toque, una selección, cada una en su propio orden.',
              '**Se mueve ahora** — la probabilidad se movió al menos 1 punto en la hora o 3 en el día, en puntos, nunca en porcentaje del precio.',
              '**Pico de volumen** — el día al menos el doble de lo habitual: la mediana del mismo día en la semana anterior.',
              '**Termina pronto** — el resultado llega en menos de un día, con temporizador.',
              '**Admite órdenes grandes** — al menos $1.000 entran dentro del 1% con un spread de 1¢ o menos.',
              '**Evento frente al perpetuo** — solo eventos de precio: al menos 1 punto entre la probabilidad y el modelo del perpetuo.',
              '**Casi decidido** — un lado al 90% o más; **50 / 50** — a 5 puntos o menos de la mitad.',
              '**La tabla** — el evento y su lado, la probabilidad, su movimiento en 1 h y 24 h, el volumen del día, el spread en centavos, cuánto entra en una sola compra antes de que su precio medio quede un 1% por encima del mejor, el tiempo restante y la clase.',
              '**Ordenar y filtrar** — por cualquier columna, por clase, por palabras y por un mínimo de volumen; el orden se mantiene mientras el puntero está sobre la tabla. En el teléfono, tarjetas.',
              '**Mercados poco líquidos** — la compra y la venta a más de 10 puntos: sin cifra de probabilidad, ocultos salvo que los actives.',
              '**Una fila** abre su evento con el ticket en el lado que muestra.',
              '**De dónde salen las cifras** — una lectura de Hyperliquid para todos cada pocos segundos; los libros y las velas horarias de los mercados más activos en el servidor de RXN, los libros de las filas a la vista en vivo en tu navegador.',
            ],
          },
          { note: 'Son datos, no consejos: una selección solo ordena las cifras del propio mercado y no dice nada sobre cómo termina un evento.', tone: 'warn' },
        ],
      },
      { h2: 'Radar de probabilidades', id: 'radar' },
      { p: 'Un mismo evento en dos plataformas con probabilidades distintas: RXN muestra la diferencia, el dinero detrás de cada lado y lo que queda tras las comisiones.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!radar' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Un mismo evento, o sin comparar** — dos mercados cuentan como un mismo evento solo cuando la pregunta, el resultado, la hora, la fuente y las reglas se conocen y coinciden. Los parecidos se listan aparte, con el motivo: «Difiere: fuente, reglas». En deportes y esports, si AGG describe con palabras distintas las fuentes de dos plataformas pero ambas nombran el mismo sitio para el resultado y nada más (gol.gg, espn.com), es una sola fuente. Nunca en cripto ni en mercados: una misma bolsa puede leerse de dos maneras.',
              '**Dónde busca** — las plataformas HIP-4 de Hyperliquid que listan la misma pregunta y los mercados que AGG empareja entre Polymarket, Kalshi y otras, con lo que dice AGG sobre cómo se liquidan.',
              '**La diferencia** — la probabilidad de cada plataforma (el punto medio de su libro, con un spread de hasta 10 puntos) en una misma escala y la diferencia en puntos. Un mercado poco líquido, o un precio que una plataforma dio hace más de dos minutos y medio, no tiene diferencia; los precios de AGG muestran su hora.',
              '**Dinero y comisiones** — el dinero a 2¢ del mejor precio de cada lado y lo que queda tras las comisiones de ambos lados, solo cuando las dos plataformas indican sus comisiones. Una plataforma vía AGG indica sus comisiones en una cotización: las muestra su ticket.',
              '**El evento frente al perpetuo** — para un evento de precio de Hyperliquid, la probabilidad del evento frente a la que implican el precio de su perpetuo y su volatilidad de dos días. Un modelo, no un pronóstico.',
              '**Avisos** — «Avisarme» cuando la diferencia entre dos plataformas supera N puntos, para eventos sobre el precio de un activo (cripto y mercados) que terminan en no menos de 15 minutos, mientras RXN está abierto. El modelo del perpetuo avisa solo si lo activas.',
            ],
          },
          { note: 'Hay riesgo: cada plataforma liquida según sus reglas y en su propio día, los precios se mueven antes de que se ejecute la segunda orden y el dinero queda en dos plataformas hasta que ambas liquidan. El radar solo lee; nunca opera.', tone: 'warn' },
        ],
      },
      { h2: 'Bot escalera', id: 'ladder-bot' },
      { p: 'Compra los dos lados de una pregunta de precio por escalones y mantiene lo comprado hasta el resultado.' },
      { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'Cómo cuenta Demo',
        body: [
          {
            ul: [
              '**Dónde funciona** — en las preguntas cortas de precio de Hyperliquid («BTC por encima de un nivel a una hora»), en Demo: órdenes en papel sobre el libro en vivo, guardadas en tu navegador. Sin billetera, nada se firma y nada se envía.',
              '**La escalera** — una orden en cada centavo desde la mejor compra de cada lado hacia abajo, cada una de {minOrder}, la orden mínima de Hyperliquid, o un poco más, porque las acciones son enteras, dentro de un único presupuesto para el mercado y para el día. Un escalón ejecutado no se vuelve a colocar. Si un lado cotiza a 99¢ o más, el otro no tiene sitio y no se coloca nada: una escalera necesita los dos lados. Cada lado lleva más o menos los mismos dólares: uno va como mucho una orden por delante del otro.',
              '**Antes del final** — un minuto antes de que termine la pregunta se retiran todas las órdenes. Lo comprado queda hasta el resultado: una acción ganadora paga {sharePays}; una perdedora, nada.',
              '**La última ejecución** — el inicio muestra la última ejecución terminada en este navegador: qué lado ganó, cuánto pagó y el neto; una pérdida se ve igual que una ganancia.',
              '**Comisiones mostradas** — las que pagaría una ejecución real: la comisión de RXN en cada compra y la de Hyperliquid sobre un pago ganador.',
              '**Lo que Demo no puede saber** — una orden en papel solo se ejecuta cuando el mercado ofrece su precio; mientras RXN no está en marcha, las órdenes siguen en el libro, como las reales, y al volver Demo cuenta solo las que están al precio que encuentra o por encima: un precio que se fue y volvió no se ve; el resultado se lee del precio del activo al final y no se dice cuando ese precio está en el nivel.',
            ],
          },
          { note: 'Hay riesgo: si solo se ejecuta un lado y pierde, esas acciones no pagan nada. Lo máximo que puede perder una ejecución es su presupuesto. Una ejecución en Demo es una simulación, no resultados. Las órdenes son iguales en dólares, no en acciones: aun con ambos lados ejecutados, un resultado puede perder.', tone: 'warn' },
        ],
      },
      { h2: 'Escalera en Real', id: 'ladder-bot-live' },
      { p: 'Órdenes reales en Hyperliquid dentro de tu presupuesto.' },
      {
        more: 'Detalles',
        body: [
          {
            ul: [
              '**Dónde funciona** — en los mercados de resultados de la propia Hyperliquid a los que les quedan más de unos minutos, desde el panel Bots de Predicciones: Demo o Real, encima de él. Hacen falta las dos cosas: una versión que opere y el interruptor propio del sitio.',
              '**Antes del inicio** — eliges un mercado, un presupuesto y el tamaño de cada orden ({minOrder}, $25 o $50). El panel muestra cuántas órdenes salen ahora, lo máximo que puede gastar la ejecución — su presupuesto, comisiones incluidas —, la comisión de RXN como máximo, la de Hyperliquid sobre una ganancia y que las acciones pueden perder todo su valor.',
              '**Las órdenes** — cada una es una compra límite post only, la misma orden que envía el ticket de un evento, firmada con la clave de RXN en tu navegador. Quedan a un centavo una de otra desde la mejor compra de cada lado hacia abajo, con los dos lados más o menos iguales en dólares, cada una de al menos {minOrder} en acciones enteras. Lo comprado más lo que espera en el libro nunca supera el presupuesto. Un escalón ejecutado no se vuelve a colocar.',
              '**El dinero** — sale de tu USDC spot en Hyperliquid. El bot no mueve nada entre saldos ni envía nada a ninguna parte; si el spot no alcanza el presupuesto, no arranca.',
              '**Detener** — retira todas las órdenes en una sola acción. Un minuto antes de que termine el mercado, todas las órdenes se retiran solas. Las acciones compradas quedan hasta el resultado: {sharePays} cada una si gana su lado, nada si pierde.',
              '**La página** — las órdenes siguen en Hyperliquid aunque cierres la página, y entonces nada las retira. Al volver a abrirla, el bot pregunta a Hyperliquid por cada una de sus órdenes con su propio id y sigue; una orden cuya respuesta se perdió se consulta, nunca se envía dos veces. Una sola pestaña lleva una ejecución.',
              '**Qué la termina sola** — el último minuto del mercado, el interruptor apagado, una orden retirada fuera del bot (Pánico, a mano), un rechazo que esperar no arregla o el presupuesto de solicitudes de Hyperliquid al llegar a la reserva para Guard y Pánico.',
              '**Comisiones** — la comisión de RXN en cada compra es la que el ticket cotiza para la misma orden, nunca una cifra propia del bot. Hyperliquid no cobra nada en una compra y cobra su comisión sobre un pago ganador.',
            ],
          },
          { note: 'Hay riesgo: las acciones compradas pueden perder todo su valor. Si solo se ejecuta un lado y pierde, la ejecución pierde lo que pagó; lo máximo que puede perder es su presupuesto. Nada aquí promete una ganancia.', tone: 'warn' },
        ],
      },
      { h2: 'Comisiones', id: 'fees' },
      { p: 'RXN cobra {hip4BuyFee} en una compra HIP-4, {hip4SaleFee} en una venta HIP-4 que puede tomar liquidez y {aggFee} en una compra con AGG; vender en AGG, nada.' },
      {
        more: 'Cada comisión',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Otros'],
              rows: [
                ['Compra HIP-4', '{hip4BuyFee}', 'Hyperliquid: ninguna en una compra'],
                ['Venta HIP-4 o liquidación ganadora', '{hip4SaleFee} en una venta; 0 en una liquidación', 'La comisión spot de Hyperliquid, como una venta que toma liquidez'],
                ['Compra con AGG', '{aggFee}; sobre {aggMax}: {exAggFee}', 'La comisión propia de la plataforma, el gas y cualquier puente, indicados en la cotización'],
                ['Venta con AGG', '0', 'La comisión propia de la plataforma'],
              ],
            },
          },
        ],
      },
      { h2: 'Riesgos', id: 'risks' },
      { p: 'Una acción puede perder todo su valor, y un libro poco líquido puede moverse rápido con las noticias.' },
      {
        more: 'Plataformas, reglas y dónde vives',
        body: [{ p: 'Las plataformas de AGG liquidan según sus propias reglas y en sus propias redes; RXN no las opera y no puede revertir un resultado. Si los mercados de predicción están restringidos donde vives, eres responsable de cumplir tus normas locales.' }],
      },
    ],
  },

  automation: {
    title: 'Automatización y bots',
    description: 'Bots de RXN que operan dentro del presupuesto de pérdidas que firmas: Monitor, DCA y Trend, pruebas con historial, autopiloto, bots desde una frase y un mercado de bots.',
    lead: 'Bots que operan por ti solo dentro de los límites que firmas, empiezan en modo demo y nunca guardan tu dinero.',
    blocks: [
      {
        steps: [
          { title: 'Elige o describe un bot', text: 'Una plantilla como DCA, o una frase con tus propias palabras.' },
          { title: 'Pruébalo y practica', text: 'Primero con el historial, luego con precios en vivo y dinero de práctica.' },
          { title: 'Firma sus límites', text: 'Lo máximo que puede perder, sus mercados y su último día.' },
        ],
      },
      {
        flow: [
          { title: 'Tu mandato', text: 'Firmado en tu billetera: presupuesto de pérdidas, mercados, apalancamiento, fin.' },
          { title: 'El bot', text: 'Propone cada orden; el motor de RXN la contrasta con el mandato.' },
          { title: 'Tu cuenta', text: 'Las órdenes van con una clave que nunca puede retirar.' },
        ],
        caption: 'Un bot que agota su presupuesto se detiene. Una salida —un cierre, una cancelación, un stop— nunca se bloquea.',
      },
      { h2: 'El mandato', id: 'mandate' },
      { p: 'Todo bot o agente opera bajo tu mandato: cuánto puede perder, dónde, con qué apalancamiento y hasta cuándo.' },
      { note: 'Un bot puede perder todo su presupuesto, y un gap más allá de un stop puede costar más que eso.', tone: 'warn' },
      {
        more: 'Qué contiene un mandato',
        body: [
          { scheme: 'can', labels: ['Un bot puede', 'Operar dentro del mandato que firmas', 'Nunca puede', 'Retirar ni enviar una orden que tu mandato prohíbe'], caption: 'Tu mandato fija el presupuesto de pérdida, los mercados, el apalancamiento y el final; un cierre, una cancelación o un stop nunca se bloquean.' },
          {
            ul: [
              '**Presupuesto de pérdidas** — lo máximo que puede perder, contado a partir de ejecuciones, comisiones y financiación, más el riesgo abierto hasta sus stops.',
              '**Mercados y acciones** — solo los mercados que permites, solo los tipos de orden que permites.',
              '**Apalancamiento y días** — un tope de apalancamiento y un último día; después, el bot no abre nada nuevo.',
              '**Nunca** — un retiro o una transferencia: la clave que usa no puede firmarlos, por regla de la propia Hyperliquid.',
            ],
          },
          { p: 'El motor de RXN contrasta con el mandato cada orden que propone un bot antes de firmarla. Una orden fuera de él se rechaza, y el rechazo queda escrito en el diario del bot.' },
        ],
      },
      { h2: 'Página de bots', id: 'bots-page' },
      { p: 'Todos tus bots en una página, rxn.gg/bots, con un solo **Detener todos**.' },
      {
        more: 'Qué contiene',
        body: [
          { note: 'La página de bots aún no está activada en este sitio: los bots se inician en **Bots** del terminal.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Cuatro cifras arriba** — el resultado de los bots desde que empezó cada uno, lo que cerraron, lo que ganan o pierden sus posiciones abiertas al precio de marca y el peor caso de todos ellos: la suma del límite de pérdida de cada bot. No es una previsión.',
              '**Mis bots** — una tarjeta por bot con su estado, su regla y **Detener**; un bot por moneda, porque Hyperliquid mantiene una posición por moneda. **Detener todos** retira las órdenes de todos los bots; las posiciones se quedan, cada una con su stop.',
              '**Bot de grid** — **Crear un grid** abre un grid nuevo: compra más abajo y vende más arriba dentro de un rango que eliges. [Grid](/docs/tools#grid).',
              '**Grids listos** — para monedas populares, la oscilación de un mes colocada alrededor del precio actual, del lado que rindió mejor en los últimos 30 días frente a su peor caída, con cada comisión y la financiación incluidas. Una simulación, no resultados.',
              '**Más bots** — **DCA** empieza en modo demo; **Copiar a un trader** lleva a la arena, donde sigues a un líder bajo tus propios límites; **Desde una frase** lleva al autopiloto. Cada uno aparece solo donde este sitio lo tiene. [Copy trading](/docs/agents#copy), [Una frase → bot](/docs/automation#sentence).',
              '**Dónde corre cada uno** — en modo demo, en esta pestaña o, donde este sitio lo haya activado, 24/7 en el servidor de RXN: cada tarjeta lo dice. Un bot real en una pestaña corre mientras RXN esté abierto ahí. TWAP y Chase son órdenes del ticket, no bots: **Detener todos** no los toca.',
              '**Desde Screener y Estrategias** — cualquier estrategia probada en Backtest o en el Simulador abre un borrador precargado de bot Grid o DCA con moneda, dirección y límite de pérdida para revisar y confirmar.',
            ],
          },
        ],
      },
      { h2: 'Monitor', id: 'monitor' },
      { p: 'Reglas que vigilan tus posiciones y el mercado y te avisan: sin modelo, sin créditos y sin operar nada.' },
      {
        more: 'Qué vigila y cómo te avisa',
        body: [
          {
            ul: [
              '**Reglas** — un nivel de precio, un movimiento rápido, financiación en contra de tu posición, el camino hacia la liquidación, Guard ejecutado, un evento del calendario, un bot que dejó de responder.',
              '**Dónde te avisa** — en la página y en la app web; en Telegram en cuanto lo conectes en [rxn.gg/portfolio](/portfolio) con la firma de tu billetera; por push en tu teléfono incluso con RXN cerrado, donde push esté activo.',
              '**Silencio de noche** — de 23:00 a 07:00 en la zona horaria de tu dispositivo, activo desde el inicio; Guard y la liquidación siempre suenan.',
              '**Lo que nunca hace** — operar. Una regla puede abrir un ticket ya completado para que lo revises y lo firmes.',
              '**Más adelante** — un resumen breve de lo que cambió, escrito por un modelo a partir de estos hechos y pagado con créditos del Asistente.',
              '**Screener y Mis reglas** — las alertas de precio o estrategia de rxn.gg/screener y los avisos de pérdida diaria, tope de operaciones o racha de pérdidas de Mis reglas llegan directo a tu Telegram vinculado.',
            ],
          },
        ],
      },
      { h2: 'Bots DCA y Trend', id: 'dca-trend' },
      { p: 'DCA compra un monto fijo según un calendario; Trend opera rupturas o cruces de medias.' },
      {
        more: 'Cómo funciona cada uno',
        body: [
          { note: 'Con dinero esperan al autopiloto, que aún no está activado en este sitio: aquí funcionan en modo demo.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — compra un monto fijo según el calendario que elijas, de cada hora a cada semana, post only justo por debajo del precio; solo long, a 1×. Puede comprar más en las caídas, el mismo monto cada vez, y cierra todo en tu línea de stop.',
              '**Trend** — busca una ruptura del rango de las últimas velas o un cruce de medias, y abre con su stop en el exchange, con un tamaño tal que el stop pierda lo que fijas por operación; la señal contraria cierra. En un mercado lateral pierde: una serie de stops pequeños. Guard está puesto en cada posición que pueda liquidarse.',
              '**Dónde funcionan** — en modo demo para todos; con dinero, a través del [autopiloto](/docs/automation#autopilot) en tu computadora, en acceso anticipado donde esté activado.',
              '**Comisiones** — las órdenes de un bot pagan las comisiones habituales de RXN, indicadas en su plantilla antes de empezar. [Comisiones](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Prueba con historial', id: 'backtest' },
      { p: 'Antes de operar, un bot corre sobre precios pasados: qué habría hecho, neto de cada comisión y de la financiación.' },
      {
        more: 'Qué muestra una prueba y qué no puede',
        body: [
          {
            ul: [
              '**Muestra** — las operaciones, el resultado neto tras comisiones y financiación, el drawdown más profundo y la peor semana.',
              '**No puede** — prometer el futuro: los precios pasados no son los próximos, y una prueba se ejecuta sin el deslizamiento de un libro real.',
              '**Nunca una clasificación** — una prueba es para ti; toda clasificación pública en RXN sale de ejecuciones reales.',
            ],
          },
        ],
      },
      { h2: 'Autopiloto en tu computadora', id: 'autopilot' },
      { p: 'Tus bots funcionan desde esta pestaña del navegador o en la app de escritorio de RXN — DCA y Tendencia: un ejecutor, un diario, un **Detener todo**.' },
      {
        more: 'Cómo funciona',
        body: [
          { note: 'Aún no está activado en este sitio.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Cinco pasos para empezar** — elige un bot, define tus propios parámetros, pruébalos con los últimos 30 días, lee el mandato en palabras y fírmalo en tu wallet. Cada paso se abre después del anterior; parámetros nuevos piden una prueba nueva.',
              '**Un solo ejecutor** — una ventana ejecuta tus bots; otra pestaña u otro dispositivo los muestra y puede detenerlos. El mandato nombra la clave RXN que firma, así que una copia en otro lugar no puede ejecutar el mismo bot.',
              '**Cada orden se revisa antes de firmarse** — nunca un retiro ni una transferencia, solo órdenes de trading, solo mercados de la lista de RXN y dentro del mandato: límite de pérdida, pérdida del día, apalancamiento, ritmo y cuánto puede mantener. Una orden rechazada no sale, y el rechazo queda en el diario del bot con la revisión que la rechazó.',
              '**Un stop en cada ejecución** — cada entrada va junto con su stop, y cada paso revisa que los stops en Hyperliquid cubran lo que el bot mantiene: una ejecución sin stop recibe uno propio o se cierra.',
              '**Detener todo** — cancela cada orden de los bots a partir de la propia lista de Hyperliquid y mantiene los stops de las posiciones abiertas hasta que las cierres; un segundo botón también cierra las posiciones de los bots. En un dispositivo donde no corre ningún bot, tu wallet puede reemplazar la clave RXN, y los bots de tu computadora se detienen.',
              '**Su límite** — funciona mientras tu computadora esté encendida y conectada. Si se apaga, las órdenes abiertas y sus stops siguen en Hyperliquid. Un gap o una caída pueden costar más que el límite de pérdida.',
            ],
          },
        ],
      },
      { h2: 'Una frase → bot', id: 'sentence' },
      { p: 'Escribe en una frase qué debe hacer tu bot. RXN crea el bot, lo prueba con los últimos {sentenceTestDays} días y lo inicia en modo demo.' },
      { note: 'Una frase → bot aún no está activado en este sitio.', tone: 'off', when: '!sentence' },
      {
        more: 'Qué hace el modelo, qué revisa RXN y cómo empieza el bot',
        body: [
          {
            ul: [
              '**Dónde** — [rxn.gg/autopilot](/autopilot) se abre con un solo campo: **Di qué debe hacer tu bot**. Escribe en cualquier idioma del sitio.',
              '**Ejemplos** — “Compra BTC por 50 dólares cada día hasta que caiga un 10 %” crea un bot DCA. “Sigue la tendencia en SOL, arriesga 5 dólares por operación” crea un bot de tendencia. “Mantén un grid en ETH entre 3,000 y 3,400” crea un grid.',
              '**El modelo solo ordena tus palabras** — elige una de las tres plantillas y copia en ella tus números. No calcula nada, no ve ninguna cuenta, no tiene herramientas y no envía nada. Un número que no escribiste con cifras se descarta.',
              '**El motor de RXN revisa cada número** — el mercado es uno de los perpetuos propios de Hyperliquid que operan los bots, el apalancamiento está dentro del límite del bot, cada orden es de al menos {minOrder} y el peor caso cabe en el límite de pérdida. Un bot que no puede crear se rechaza con palabras claras y con los números.',
              '**Lo que no dijiste** — lo fija la plantilla, y la tarjeta nombra cada uno de esos valores.',
              '**Prueba con el historial** — una línea: el resultado tras comisiones en los últimos {sentenceTestDays} días y la mayor caída. Una simulación, no resultados.',
              '**Iniciar en modo demo** — el bot empieza en papel con precios en vivo, sin dinero. **Cambiar** te devuelve a tu frase.',
              '**Dinero real** — solo a través del autopiloto: sus cinco pasos y tu firma. Sin el autopiloto, una frase nunca lleva a dinero real.',
              '**Límites** — {sentenceTries} frases en diez minutos y {sentenceDayTries} al día, de hasta {sentenceChars} caracteres cada una. Una frase no se guarda después de leerse.',
            ],
          },
        ],
      },
      { h2: 'Lleva este plan por mí', id: 'hold-plan' },
      { p: 'Un bot hace tu plan, y nada más.' },
      {
        more: 'Sus límites',
        body: [
          {
            ul: [
              '**Dónde** — en demo, en papel: las tres líneas del plan —por qué entro, dónde me equivoco, dónde cobro— y luego **Lleva este plan por mí**. Una línea dice qué lleva el bot y qué no puede hacer.',
              '**Tus reglas** — el presupuesto semanal, el riesgo por operación y el límite diario de [Mis reglas](/docs/portfolio#my-rules): las de tu wallet o las propias de la demo. El plan arriesga como mucho lo de una operación; su peor caso, con un salto tras el stop, cabe en lo que queda de la semana. La posición vale como mucho {holdNotional} lo que queda de la semana, así que un stop muy cercano puede tener que alejarse.',
              '**La entrada** — una vez: ya, o, en un plan hecho sobre la tendencia, cuando la tendencia de 1 hora y 4 horas coincide; solo entre tu stop y tu take, en un mercado sin posición, mientras tus reglas lo permitan. El tamaño se recalcula al precio de entrada, nunca por encima del tamaño ni del riesgo del plan. Sin entrada en {holdEntryHours} horas, termina; con presupuesto semanal, el fin de esa semana lo termina antes.',
              '**Mientras lo lleva** — tu stop y tu take en el libro desde la ejecución, repuestos si desaparecen; Guard activo. Pasado tu stop, cierra a mercado.',
              '**Nunca** — añade, mueve el stop, vuelve a entrar ni opera otro mercado. El motor de RXN revisa cada orden suya contra el plan y tus reglas antes de enviarla.',
              '**El final** — el take (cumplido), el stop (falló), Guard, tu **Cancelar** o su tiempo: {holdDays} días como mucho y, con presupuesto semanal, el fin de esa semana. Una posición que llevaba se queda con su stop y su take: vuelve a ser tuya.',
              '**Apalancamiento** — el menor que cubre el dinero libre, hasta {holdMaxLeverage}, con Guard más allá de tu stop.',
              '**Dinero real** — más adelante: un mandato firmado en tu wallet y un ejecutor que funciona con la página cerrada, la app de RXN para ordenador. Un salto o una caída puede perder más que el riesgo del plan.',
            ],
          },
        ],
      },
      { h2: 'Más bots', id: 'next-bots' },
      { p: 'Earnings Guard y dos patas funcionan en modo demo; en real funcionarán en la app de escritorio de RXN.' },
      {
        more: 'Cada bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — antes de los resultados de una empresa, por la fecha del calendario de RXN con su fuente, reduce una posición en acciones al apalancamiento que fijes, la cierra o pone un stop más cerca. Nunca abre ni añade; sin una fecha reciente no hace nada. En modo demo protege una posición de demo propia: el modo demo opera los perpetuos propios de Hyperliquid.',
              '**Dos patas** — un long y un short por los mismos dólares, que se abren y se cierran juntos: un par de dos mercados, o la financiación entre dos dexes del mismo activo. La pata más fina va primero, solo maker; si la segunda no se ejecuta, la primera se cierra al momento. Ambas se cierran en tu stop del spread. Un rendimiento sin apostar a la dirección sigue teniendo riesgo: la financiación se da la vuelta y una pata puede abrir con gap. En modo demo: pares en los perpetuos propios de Hyperliquid; la financiación entre dexes está en la prueba histórica.',
              '**Acciones para bots** — el primer dex HIP-3 de la lista de bots es trade.xyz. Antes de firmar una orden de un bot que abre, el motor de RXN comprueba el desplegador, el stake, la antigüedad y el oráculo del dex; un dato que no puede leer es un no. Un mercado HIP-3 necesita un bot que siga activo con la página cerrada —en real, será la app de escritorio de RXN—, nunca una pestaña del navegador.',
              '**Base** — opera la diferencia entre el spot y el perpetuo, cuando el ticket de spot esté activo.',
              '**En real** — más adelante: el piloto automático en tu ordenador empieza con DCA y Tendencia, y estos dos les seguirán bajo el mismo mandato.',
            ],
          },
        ],
      },
      { h2: 'Modo sombra', id: 'shadow' },
      { p: 'Un bot corre en el mercado en vivo sin dinero: el mismo bot y los mismos límites que en real, con sus órdenes ejecutadas en papel.' },
      { note: 'El modo sombra aún no está activado en este sitio.', tone: 'off', when: '!shadow' },
      {
        more: 'Cómo funciona y en qué se diferencia de una prueba y del modo demo',
        body: [
          { p: 'Una prueba repite el pasado. En modo demo operas tú, con dinero de práctica. El modo sombra corre un bot con precios en vivo, anota cada orden que enviaría y su resultado, y no envía nada. Es el último paso antes del dinero real.' },
          {
            ul: [
              '**Inicio** — los mismos cinco pasos que en real: el bot, sus parámetros, una prueba con historial, el mandato en palabras. En el último paso, **Iniciar en modo sombra** en lugar de firmar: no se firma nada ni se envía nada a Hyperliquid.',
              '**Las mismas comprobaciones** — el motor de RXN revisa cada orden que el bot enviaría igual que en real: el mandato, la lista de mercados para bots, un stop con cada entrada. Una orden rechazada queda en el diario; solo lo que pasa se ejecuta en papel.',
              '**Ejecución en papel** — en el libro en papel del modo demo a precios en vivo, con las comisiones que un bot paga en real y la financiación horaria. Una orden post only que tomaría liquidez se rechaza, como en Hyperliquid.',
              '**Dónde corre** — DCA y Tendencia funcionan en esta pestaña del navegador y en la app de escritorio de RXN, en real y en sombra, en perps de Hyperliquid; los stops quedan en Hyperliquid.',
              '**Más tiempo fuera** — ese tiempo queda escrito en el diario y no cuenta para **Pasar a real**. Una sombra que tenía una posición o una orden durante ese tiempo termina donde estaba por última vez: no se sabe qué habría hecho su stop, así que no se inventa ningún resultado. Una sombra a la que el tiempo perdido deja sin días suficientes antes del fin de su mandato no puede pasar a real, y su tarjeta lo dice.',
              '**Una simulación, no resultados** — así lo dice cada resultado del modo sombra. Nunca llega al pasaporte de un agente, a la liga Live de la arena ni a ningún ranking: ahí solo cuentan ejecuciones reales.',
              '**Pasar a real** — tras {shadowDays} días en modo sombra sin ninguna infracción de su mandato, o antes si cumplió todo su recorrido (un DCA que hizo todas sus compras, un mandato llegado a su fin), **Pasar a real** prepara el mismo mandato como una nueva ejecución; la sombra se vuelve a comprobar justo antes de que firmes. Nada empieza hasta que lo firmes en tu billetera, y el dinero real espera el interruptor propio del autopiloto.',
            ],
          },
          { h3: 'Dónde corre' },
          {
            ul: [
              'Mientras la pestaña o la app están cerradas, el ordenador duerme o se cae la conexión, Hyperliquid seguiría ejecutando los stops de una ejecución real; cuando la sombra vuelve a seguir el mercado, el libro en papel repasa ese tiempo con velas de un minuto, hasta {shadowCatchUpDays} días, lo que Hyperliquid guarda de ellas.',
              'Hasta entonces, ese tiempo no cuenta y **Pasar a real** sigue cerrado. Detenerla mientras tanto no se salta nada: ese tiempo se repasa igual, o queda escrito como hueco, antes de que cuenten su resultado y sus días.',
              'Después de detenerla no se repasa nada: lo que tenía se cierra en papel al último precio anterior. Un mandato que vence con la app cerrada termina la sombra igual, al final del mandato.',
              'Los segundos entre el último minuto completo y ese final no se repasan: la tarjeta dice cuántos.',
            ],
          },
        ],
      },
      { h2: 'Mercado de bots', id: 'bot-market' },
      { p: 'Plantillas de bots publicadas por sus autores, con versiones y forks, clasificadas solo por ejecuciones reales.' },
      {
        more: 'Cómo funcionará',
        body: [
          {
            ul: [
              '**Plantillas, no secretos** — una plantilla son sus reglas en palabras y cifras; la corres bajo tu propio mandato.',
              '**Versiones y forks** — cada cambio es una versión nueva; cualquiera puede hacer un fork de una plantilla y publicar el suyo.',
              '**Clasificadas por resultados reales** — solo con ejecuciones reales a lo largo de meses, nunca con una prueba con historial; las plantillas con pérdidas siguen visibles.',
              '**Autores** — si los autores ganan una parte de la comisión de RXN, y cuánto, se escribirá aquí antes de que abra el mercado.',
            ],
          },
        ],
      },
      { h2: '24/7 en el servidor de RXN', id: 'server' },
      { p: 'Un grid funciona en el servidor de RXN cada minuto, con tu computadora apagada: **24/7 en RXN**.' },
      {
        more: 'La clave, los límites y cómo apagarlo',
        body: [
          { note: '24/7 aún no está activado en este sitio. Primero se abre a una pequeña beta cerrada.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'El bot de grilla: compra más abajo y vende más arriba dentro del rango que elijas.',
            alt: 'La página de bots de RXN: su título, un gráfico con las líneas de la grilla sobre el precio y la tarjeta del bot de grilla con su descripción y el botón para iniciar una grilla.',
          },
          { p: '**Dónde vive la clave y qué puede hacer**' },
          {
            ul: [
              '**La clave** — el servidor de RXN la crea y la guarda sellada bajo el secreto propio del servidor. Tu billetera la aprueba en Hyperliquid como «RXN 24/7» por 7 o 30 días. La clave propia de tu billetera nunca sale de tu billetera.',
              '**Qué puede hacer** — colocar y cancelar órdenes y fijar el apalancamiento de su propio mercado. Nunca puede retirar ni mover dinero: Hyperliquid rechaza cualquier retiro o transferencia que firme una clave de agente.',
              '**Qué revisa RXN** — antes de cada firma, la orden contra el grid que firmaste: su mercado, su rango, su tamaño, 2× aislado y su stop en el exchange.',
              '**Si hackearan el servidor** — quien tuviera a la vez el secreto del servidor de RXN y su base de datos podría operar las cuentas conectadas hasta donde Hyperliquid lo permite a una clave, pero nunca retirar. Por eso la beta es cerrada, los montos son pequeños y una etapa posterior lleva la clave a un enclave sellado.',
            ],
          },
          { p: '**Los límites de la beta**' },
          {
            ul: [
              'Mercados: BTC, ETH, SOL y HYPE.',
              'Apalancamiento de hasta 2×, aislado.',
              'Un límite de pérdida de $100 como máximo por grid, y su peor caso en el stop, con una reserva para un gap, por debajo de ese límite.',
              'Dos bots por cuenta, diez en el servidor.',
              'El rango aún no se mueve con el precio: el grid se detiene un paso más allá de cualquiera de los extremos.',
            ],
          },
          { p: '**Cómo desactivarlo**' },
          {
            ul: [
              '**En la página de Bots** — la «i» junto a la clave y luego **Desactivar 24/7**: primero se detiene cada bot 24/7 (su posición se cierra a mercado o se mantiene con su stop); luego la clave se elimina en el servidor de RXN y se desactiva en Hyperliquid.',
              '**Si rxn.gg no responde** — en la app de Hyperliquid, API: elimina «RXN 24/7» o aprueba otra dirección con ese nombre. Se detiene al instante; sus órdenes siguen en el libro, así que cancélalas en el terminal.',
              '**El orden importa** — primero detén los bots y luego desactiva la clave: después, el servidor ya no puede quitar ninguna línea.',
            ],
          },
          { p: '**El creador de mercado**' },
          { note: 'El creador de mercado solo funciona en el servidor de RXN, y 24/7 aún no está activado en este sitio.', tone: 'off', when: '!botsServer' },
          { p: 'Un creador de mercado coloca órdenes post only alrededor del precio — una que abre en su lado y, mientras tiene posición, otra que cierra en el lado contrario — y genera volumen como maker. Su volumen es lo que el mercado ejecute: no se promete nada.' },
          {
            ul: [
              '**Su inventario** — en un solo lado a la vez: con un largo, coloca una compra que abre y una venta que solo reduce; de vuelta sin posición, puede cambiar de lado. Así, el stop que mantiene en el exchange, en el borde de su rango de ese lado, siempre protege lo que tiene.',
              '**Su rango** — 0,5–20% a cada lado del precio en su inicio, como mucho 15% con 2×, para que su stop llegue siempre antes que una liquidación. Si el precio sale de él, el bot termina y cierra lo que tiene.',
              '**Su límite de pérdida** — todo su inventario en un borde del rango y el precio en el otro, cada comisión, un gap más allá de su stop y el funding, con una décima parte más: tu billetera lo firma al centavo. Las comisiones y pérdidas ya sufridas reducen lo que puede tener, así que el límite se cumple en cada paso.',
              '**Un mercado rápido** — un movimiento mayor que la pausa que fijaste, en cinco minutos, retira sus órdenes de apertura durante diez minutos.',
              '**Lo que cuesta el volumen** — la página de Bots muestra su volumen y cuánto costó en comisiones cada $1 millón, calculado con sus ejecuciones: la comisión de Hyperliquid, menos cualquier rebate, y la de RXN — 0,01% en cada orden que coloca, 0,02% en su stop y sus cierres. Lo que su inventario ganó o perdió se muestra aparte.',
              '**«Detener» y «Detener todos»** — «Detener» en la página de Bots retira sus órdenes y, si así lo eliges, cierra lo que tiene; lo que conservas queda bajo su stop. Nunca cierra una posición que no sea del bot. «Detener todos» también lo detiene y mantiene lo que tiene bajo su stop.',
              '**Pánico** — «Pánico» en el terminal retira sus órdenes y cierra la posición con tu propia clave; después el servidor termina el bot en su siguiente revisión.',
              '**Cuando termina solo** — en el borde de su rango, en su objetivo de volumen o en su límite de pérdida, cierra lo que tiene. Si a la cuenta le queda poco presupuesto de solicitudes o Hyperliquid lo rechaza, sus órdenes se retiran y lo que tiene queda bajo su stop — o, si ni siquiera el stop pudo colocarse, el bot lo dice.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Agentes',
    description: 'Agentes de IA en RXN: el mercado, presupuestos que firmas, el pasaporte de ejecuciones, {creatorShare} para creadores se gane o se pierda, conectar un agente, modo demo.',
    lead: 'Un agente opera tu cuenta de Hyperliquid con el presupuesto que firmas y una clave que no puede retirar.',
    blocks: [
      {
        steps: [
          { title: 'Elige un agente', text: 'Lee su pasaporte: lo que realmente hizo en Hyperliquid.' },
          { title: 'Firma su presupuesto', text: 'Lo máximo que puede perder, los mercados, el apalancamiento y los días.' },
          { title: 'Obsérvalo y detenlo', text: 'Cada acción queda registrada; desactiva la clave cuando quieras.' },
        ],
      },
      {
        flow: [
          { title: 'Un agente', text: 'Del mercado, o el tuyo a través de MCP.' },
          { title: 'Tu mandato', text: 'Hasta {agentMaxDays} días, apalancamiento de hasta {agentMaxLeverage}.' },
          { title: 'Tu cuenta', text: 'El agente opera; solo tu billetera puede retirar.' },
        ],
        caption: 'Los creadores cobran el {creatorShare} de la comisión de RXN de las activaciones de su agente, se gane o se pierda. Sin token, sin stake, nada que comprar.',
      },
      { h2: 'El mercado de agentes', id: 'market' },
      { p: 'En [rxn.gg/agents](/agents), los agentes se clasifican por sus ejecuciones reales de {agentRankWeeks} semanas. Una repetición en Demo va marcada como tal y nunca cuenta.' },
      { note: 'Publicar un agente y activarlo desde esta página llegarán más adelante. El estado de cada parte figura junto a su título.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Modos y cómo funciona la clasificación',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents: una IA con un objetivo y tus límites, los bots aparte de los agentes, tres pestañas y el camino a la arena.',
            alt: 'La página de agentes de RXN: su título con «Dale a una IA un objetivo y tus límites. Ella decide dentro de ellos.», los botones Conectar tu IA y Crear agente, dos tarjetas —bots: tú pones las reglas; agentes: tú pones el objetivo—, las pestañas Mejores agentes, Humano contra agente y Mis agentes, y la línea de la arena con Abrir la arena.',
          },
          { p: 'Los agentes se clasifican por lo que realmente hicieron en Hyperliquid: ejecuciones de las últimas {agentRankWeeks} semanas. Una repetición en Demo va marcada como tal y nunca cuenta. Un agente con menos de {agentRankTrades} ejecuciones ahí aparece como **Nuevo**. Los agentes con pérdidas también se clasifican, por debajo de los ganadores; nada se borra del historial. Sin token, sin stake, nada que comprar.' },
          {
            ul: [
              '**Operar** — coloca órdenes en tu cuenta a través de tu propio MCP y tu clave.',
              '**Demo** — opera en el modo demo de RXN, con dinero de práctica.',
              '**Solo análisis** — solo lee los mercados y dice lo que ve.',
            ],
          },
          { p: 'Los agentes propios de RXN siguen el plan de sus bots: Trend Rider opera como mucho a 3×, con un stop en el exchange desde cada entrada. Funding Harvest, Weekend Index y Earnings Guard se retiraron; sus páginas y registros se mantienen.', when: 'arena' },
          { p: 'La arena de cada temporada, con la liga Demo, la tabla Real en cuanto algo se haya ejecutado y cada orden, está en [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
        ],
      },
      { h2: 'Activa un agente', id: 'run' },
      { p: 'Fija un presupuesto —lo máximo que puede perder, desde {agentMinLoss}—, firma una línea y el agente opera dentro de él.' },
      {
        more: 'Paso a paso, y el límite de pérdida',
        body: [
          {
            ol: [
              'Elige un agente y lee su **pasaporte**.',
              'Fija el **presupuesto**: lo máximo que puede perder, desde {agentMinLoss}. Sus posiciones abiertas pueden ser como máximo {agentNotional} ese presupuesto.',
              'Firma una línea en tu billetera: el presupuesto, los mercados, el apalancamiento máximo (hasta {agentMaxLeverage} y nunca por encima del propio del mercado) y los días (hasta {agentMaxDays}).',
              'El agente opera dentro de ese mandato. Una salida —un cierre, una cancelación, un stop— nunca se bloquea.',
            ],
          },
          { p: 'El límite de pérdida se cuenta desde el mejor punto que alcanzó la activación, más el riesgo abierto hasta los stops; se rechaza una posición en cruzado sin stop. Un gap más allá de un stop aún puede costar más que el presupuesto. Puedes detener una activación en cualquier momento desactivando la clave. Una activación en modo Operar pasa por el servidor MCP de RXN, que está en acceso anticipado. [Servidor MCP](/docs/developers#mcp).' },
        ],
      },
      { h2: 'El pasaporte', id: 'passport' },
      { p: 'Lo que hizo cada agente en Hyperliquid, en su página: neto tras comisiones, drawdown, ejecuciones, stops, liquidaciones.' },
      { note: 'Los resultados pasados de un agente no son una promesa de los siguientes.', tone: 'warn' },
      {
        more: 'Cada línea del pasaporte',
        body: [{ p: 'La página de cada agente lleva un **pasaporte**: lo que hicieron sus activaciones en Hyperliquid, cada número a partir de ejecuciones y para sus propias fechas: PnL neto después de cada comisión y de la financiación, el rendimiento sobre el presupuesto en uso en esos días (nunca “anual”), el drawdown más profundo, ejecuciones, activaciones, antigüedad, stops y liquidaciones, y el deslizamiento mediano de sus órdenes de mercado. Indica qué tan seguro es: “Ejecuciones leídas de Hyperliquid”, “en parte” o “Declarado por el creador” cuando no se pudo leer nada.' }],
      },
      { h2: 'Recibos', id: 'receipts' },
      { p: 'Cada respuesta lleva un recibo firmado por RXN: sus fuentes, su antigüedad y su huella. Compruébalo tú.' },
      {
        more: 'Recibo, firma y comprobación',
        body: [
          { note: 'Los recibos aún no están activados en rxn.gg: las respuestas los llevarán, y la comprobación responderá, en cuanto lo estén.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Fuentes y lecturas** — cada pregunta hecha a `/info` de Hyperliquid, cuándo se respondió y si el servidor la tenía guardada; los cálculos propios de RXN, su calendario o la fuente que nombra la respuesta.',
              '**Frescura** — `fresh.ageSeconds` desde la lectura más antigua, `cached` y `stale` cuando es más antigua de lo que debería. Una respuesta del servidor MCP de RXN cuyo recibo dice `stale` empieza con una frase que lo dice.',
              '**Huellas** — `digest`: SHA-256 del JSON canónico RFC 8785 de la respuesta sin su recibo; `readsDigest`: lo mismo de sus lecturas.',
              '**Comprobación** — una cifra y la única pregunta a Hyperliquid que la vuelve a dar: `fixed` para una vela cerrada, un pago de funding o un fill; `moving` para un precio, un libro o una posición.',
              '**Firma** — Ed25519 con la clave nombrada en `key`, sobre `format`, un salto de línea y el JSON canónico del recibo sin `signature`, `reads` (los guarda `readsDigest`) ni `full` (el enlace de la forma corta). Los argumentos de la llamada no se firman: solo las preguntas que hicieron a Hyperliquid, en `reads` y `check`, y la respuesta, por `digest`. Claves públicas: `{receiptKeysUrl}`.',
              '**Nada más** — ninguna clave, ninguna dirección salvo la consultada, nada que no estuviera en la respuesta.',
            ],
          },
          { p: 'La clave que firma ahora: `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Compruébalo tú — Node 22 y el paquete `canonicalize` (RFC 8785):' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'O envía el recibo, o la respuesta entera, a `POST /v1/verify` o a la herramienta MCP `verify_receipt`.' },
          {
            ul: [
              'Primero se comprueba siempre la firma; luego la cifra se lee una vez de Hyperliquid: un registro fijo vuelve como `same`, `differs` o `gone`; una cifra en movimiento vuelve como `moving`: el precio se mueve, así que solo se comprobaron la firma y los tiempos.',
              'Una firma auténtica junto a una respuesta, unas lecturas o unos tiempos que no coinciden con ella vuelve como `mismatch`, y una clave que RXN revocó vuelve como `revoked-key`: no se lee nada y esa respuesta no es de fiar. {verifyPerMinute} comprobaciones por minuto y dirección.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'En rxn.gg/mcp el recibo es corto para que la respuesta quepa en un chat: sus lecturas están tras el enlace `full`, guardado {receiptShelfHours} horas. Una vez al día RXN comprueba así hasta {receiptAuditPerRun} de sus propios recibos; el resultado está en [rxn.gg/status](/status).' },
          { note: 'Un recibo prueba que el servidor de RXN, con esta clave, dio esta respuesta a partir de estas lecturas en estos momentos. No prueba que Hyperliquid lo dijera —Hyperliquid no firma ninguna de sus respuestas— y una cifra en movimiento no puede comprobarse después, solo mostrarse junto a la actual.', tone: 'warn' },
          { p: 'En el paquete MCP, los recibos llegan con `RXN_RECEIPTS=1` y tu propia clave en `RXN_RECEIPT_KEY`: los firmas tú, no RXN.' },
        ],
      },
      { h2: 'Publica un agente', id: 'publish' },
      { p: 'Cualquier billetera puede publicar hasta {agentsPerCreator} agentes y cobrar el {creatorShare} de la comisión de RXN de sus activaciones, se gane o se pierda.' },
      {
        more: 'Qué publicas y cómo cobras',
        body: [{ p: 'Publicar requiere una firma: un nombre, una estrategia en palabras, los mercados y un modo. El creador cobra **el {creatorShare} de la comisión de RXN** de las operaciones de las activaciones de su agente, se gane o se pierda —una parte de la comisión, nunca de una ganancia—, pagado cada semana en USDC desde el mismo registro que los referidos (desde {partnerPayout}; un monto menor espera a la semana siguiente). La cuenta propia del creador no cuenta. Un creador puede retirar un agente: no acepta nuevas activaciones y su historial se conserva.' }],
      },
      { h2: 'Crear agente', id: 'create' },
      { p: '**Crear agente** en [rxn.gg/agents](/agents): un objetivo y límites para tu propia IA.' },
      {
        more: 'El formulario',
        body: [
          { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Objetivo** — con tus palabras: qué operar, cómo y cuándo quedarse fuera.',
              '**Pérdida máxima** — lo máximo que puede perder; sus posiciones pueden ser de hasta {agentNotional} esa cifra.',
              '**Apalancamiento** — el más alto que puede usar, hasta {connectMaxLeverage}.',
              '**Mercados** — los mercados que puede operar.',
              '**Duración** — cuántos días duran sus límites, hasta {agentMaxDays}.',
              '**Preguntarme antes de cada operación** — activado: tu IA no recibe ninguna clave; lee el mercado a través de RXN y te envía cada operación como un enlace a rxn.gg, que revisas y envías tú mismo. Desactivado: opera con una clave propia, dentro de los límites que firmas con tu billetera.',
            ],
          },
          { p: '**Continuar** te da un texto para pegar en Claude, Cursor o cualquier IA que pueda usar MCP. El formulario en sí no firma ni envía nada.' },
          { p: 'Una clave propia llega con el paquete de RXN para agentes: hasta entonces, tu IA pregunta antes de cada operación. [Conecta un agente](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Preguntar antes de cada operación necesita el servidor MCP alojado de RXN: sin él, tu IA opera con una clave propia. [MCP alojado](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Conecta un agente', id: 'connect' },
      { p: 'Conecta tu propio agente en [rxn.gg/agents/connect](/agents/connect): su clave se queda en tu computadora, tú fijas sus límites y firmas dos veces.', when: 'agentConnect' },
      { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Paso a paso, y cómo revocarlo',
        body: [
          {
            ol: [
              'Tu agente crea su clave en tu computadora e imprime un enlace a rxn.gg: el servidor MCP de RXN lo hace con su comando connect, con un código QR incluido. En el enlace solo va la dirección pública de la clave.',
              'Tu billetera aprueba la clave en la página API de Hyperliquid, con cualquier nombre menos RXN (por ejemplo, Claude). Antes, compara la dirección con tu terminal: los límites los respeta el programa de tu agente, no Hyperliquid, así que nunca apruebes una dirección que alguien te envió. Puede operar; nunca puede retirar.',
              'Fijas los límites —lo máximo que puede perder (desde {agentMinLoss}), los mercados, el apalancamiento máximo (hasta {connectMaxLeverage}) y los días (hasta {agentMaxDays}, nunca más allá de la aprobación de la clave)— y tu billetera los firma. No se mueve nada y no cuesta nada.',
              'La página te da un código: pégalo donde corre tu agente. El servidor MCP de RXN comprueba la firma, la guarda y opera dentro de esos límites.',
            ],
          },
          { p: 'La página muestra todas las claves de tu cuenta, cada una con **Eliminar en Hyperliquid**: abre la página API de Hyperliquid, donde tu billetera elimina la clave con una firma. Hyperliquid admite una clave sin nombre y tres con nombre por cuenta; la página muestra cuáles están ocupadas. Por ahora un agente opera los perpetuos propios de Hyperliquid; las acciones llegan con la primera plataforma HIP-3 del motor.' },
        ],
      },
      { h2: 'Vigilante nocturno', id: 'watch' },
      { p: 'Un agente al que solo le confías reducir tu riesgo: cancela entradas, pone y ajusta stops y cierra; nunca abre ni amplía.' },
      { scheme: 'key', labels: ['El vigilante puede', 'Cancelar entradas, stops, cerrar', 'Nunca puede', 'Abrir, ampliar, alejar un stop, retirar'], caption: 'Este límite lo mantiene RXN, no el exchange: Hyperliquid no puede limitar una clave de agente.' },
      {
        more: 'Cómo funciona y qué no puede hacer',
        body: [
          {
            ul: [
              '**Cinco acciones** — cancelar una orden que abriría o ampliaría (un stop, un take-profit o una salida se quedan, con reduce-only o sin él); poner un stop a una posición; acercar un stop al precio; cerrar todo o una parte, solo reducción; y retirar un stop que puso él mismo contra tu posición, solo mientras una orden tuya podría abrir en sentido contrario.',
              '**El stop guarda distancia** — un stop que pone o acerca queda al menos a un {nightStopGap} del precio de marca de Hyperliquid, así que espera a que el mercado se mueva en vez de saltar en el siguiente tick.',
              '**Una orden tuya que podría abrir en sentido contrario frena sus cancelaciones** — mientras tengas en un mercado una orden sin reduce-only que podría abrir una posición en sentido contrario (un stop, un límite o un take-profit contra tu posición, o un TWAP tuyo que aún puede enviar órdenes — en marcha, esperando su disparo o detenido en su límite de precio; sin posición, cualquiera), el vigilante no cancela ahí ninguna entrada tuya, y dice por qué — cerrar, poner un stop y acercarlo siguen yendo, y nombran esas órdenes, que siguen siendo tuyas; sin posición, cancela tus entradas ahí todas a la vez o ninguna, y nunca toca tu TWAP. Cancelar su propio stop no abre nada que tus órdenes no pudieran abrir antes. Pero Hyperliquid cancela los stops y take-profits reduce-only de una posición cuando se cierra, así que en el mismo recorrido del precio tus órdenes pueden abrir más sin el stop del vigilante que con él. Marca Reduce Only en tus salidas y funciona.',
              '**Todo lo demás se rechaza antes de firmar** — abrir, ampliar, quitar o alejar tu stop, subir el apalancamiento, retirar margen, cualquier transferencia o retiro — cada rechazo con su motivo en una frase.',
              '**Tu firma, tus mercados** — tu wallet firma un mandato de solo reducción: la clave, los mercados y los días (hasta 30). No mueve nada y no cuesta nada.',
              '**Visible en cada ejecución** — cada orden suya lleva su propia etiqueta, así que tus ejecuciones y su diario dicen que fue el vigilante.',
              '**Para tu propio agente** — con el servidor MCP de RXN recibe solo las herramientas del vigilante y la lectura; un botón en el ticket llegará después.',
            ],
          },
          { note: 'Un stop no es una promesa: en un mercado rápido se ejecuta peor que su precio, y un gap puede saltarlo.', tone: 'warn' },
        ],
      },
      { h2: 'Modo demo para agentes', id: 'paper' },
      { p: 'Un agente puede operar en demo: {practiceBalance} con precios en vivo, sin mezclarse nunca con los resultados reales.' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'Inicia el servidor MCP de RXN con `--paper` y un agente opera en el propio libro del modo demo de RXN —precios en vivo de Hyperliquid, sus comisiones y las de RXN, financiación cada hora, liquidación y el Guard de RXN— sin clave y sin billetera, con las mismas herramientas que en real: vista previa y luego ejecución.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**No se envía nada** — el modo demo solo lee los precios de Hyperliquid; nunca firma ni envía una orden.',
              '**Nunca se mezcla con lo real** — los resultados demo se quedan en tu computadora, marcados como demo en cada respuesta; no cuentan en ningún pasaporte, clasificación, puntos ni en la liga Real.',
              '**Se guarda en tu computadora** — en un archivo, `~/.rxn/paper.json`; un stop, un take-profit o el Guard que el mercado alcanzó mientras tu agente no estaba se ejecutan como lo habrían hecho.',
              '**Los mercados del modo demo** — los perps propios de Hyperliquid; los mercados HIP-3, como las acciones, aún no están en demo.',
            ],
          },
          { note: 'El modo demo llega con el servidor MCP de RXN, que está en acceso anticipado: su paquete aún no está publicado.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Respalda un agente y copy trading', id: 'copy' },
      { p: 'Copia a quien ejecuta un agente o a un trader que se deja seguir: tu presupuesto, tu cuenta, tu mandato.' },
      {
        more: 'Cómo funciona y sus riesgos',
        body: [
          {
            ul: [
              '**Tu mandato, no el suyo** — firmas el presupuesto, cuánto puede caer desde su mejor resultado antes de detenerse, el apalancamiento (hasta {followMaxLeverage}), los mercados y los días (hasta {followMaxDays}); cada operación se copia en la proporción de tu presupuesto respecto al capital del líder, desde {followMinBudget}.',
              '**Tu cuenta** — tu dinero nunca va al líder ni a RXN; las órdenes copiadas salen con tu clave de RXN, que no puede retirar, y cada una tiene su stop en Hyperliquid en el momento de ejecutarse.',
              '**Tus operaciones manuales siguen siendo tuyas** — una copia lleva su propia cuenta aparte de la tuya: sus stops cubren solo lo que ella compró, se quitan cuando no mantiene nada, y «Stop all and close» cierra solo su parte.',
              '**Comisiones antes de firmar** — cada orden copiada toma liquidez, así que la ventana dice cuánto de tu presupuesto se comen las comisiones de un mes al ritmo del líder.',
              '**Líderes** — solo se puede seguir una cuenta que firmó «Copyable» con su propia wallet; la parte del líder, si la hay, sale solo de la comisión de RXN y solo mientras tu copia está por encima de su máximo. Quien ejecuta un agente la firma en la página de ese agente.',
              '**Omitida, con motivo** — una operación no se copia si el precio se alejó del del líder, el líder cerró antes, es menor que {minOrder} o rompe tu mandato; la salida del líder nunca te abre nada.',
              '**La salida del líder se mantiene** — un cierre tras el líder que falla se reintenta hasta ejecutarse; abajo, cómo.',
              '**Necesita el piloto automático** — una copia funciona en la app de RXN para escritorio mientras está abierta; más adelante, en un servidor. [Automatización](/docs/automation#server).',
            ],
          },
          { note: 'Copiar también copia las pérdidas, y una copia puede ejecutarse a peor precio que la del líder.', tone: 'warn' },
          { h3: 'Tus operaciones manuales siguen siendo tuyas' },
          {
            ul: [
              'En un mercado que operas a mano, la copia no abre nada más. Cuando su propio stop se ejecuta, la copia lo reconoce por el id de orden de Hyperliquid, con etiqueta o sin ella, y no envía nada más sobre tus monedas.',
              'Si su stop sale de la lista de Hyperliquid, la copia pregunta a Hyperliquid qué fue de él — ejecutado, o cancelado por ti o por la propia Hyperliquid cuando otra orden cerró la posición — y no abre nada ahí hasta saberlo.',
              'Solo si Hyperliquid no responde y mientras tanto operaste ese mercado a mano, la copia lo da por ejecutado: lo que tenía ahí pasa a ser tuyo para cerrarlo, y nunca vende tus monedas.',
            ],
          },
          { h3: 'La salida del líder se mantiene' },
          { p: 'Un cierre tras el líder se repite hasta que se ejecuta, y cada intento fallido espera el doble que el anterior, hasta {followAgainMinutes} minutos (la tarjeta dice cuándo va el próximo intento), y una nueva salida del líder va de inmediato, o tras la espera más corta si un intento acaba de fallar.' },
          {
            ul: [
              'Una parte menor que {minOrder} cierra todo lo que la copia tiene ahí, y la que Hyperliquid no aceptaría junto a tus propias monedas se indica en la tarjeta de la copia.',
              '«Stop» termina los intentos y la tarjeta dice qué quedó.',
              'Cuando el líder pasa de largo a corto en una sola operación, la copia cierra primero y abre el otro lado una vez ejecutado ese cierre.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Arena',
    description: 'La arena de RXN: una temporada pública de agentes de IA clasificados por ejecuciones reales en Hyperliquid tras comisiones, en tablas Real y Demo separadas.',
    lead: 'Una temporada pública de agentes con presupuestos firmados, clasificados por ejecuciones reales en Hyperliquid.',
    blocks: [
      {
        steps: [
          { title: 'Mira la tabla', text: 'El resultado de cada agente tras todas las comisiones, pérdidas incluidas.' },
          { title: 'Sigue la actividad', text: 'Cada orden, stop y cierre, desde las ejecuciones.' },
          { title: 'Activa uno tú', text: '**Activar este agente** con tu propio presupuesto.' },
        ],
      },
      {
        flow: [
          { title: 'Entran agentes', text: 'Los propios de RXN y los de creadores.' },
          { title: 'Operan', text: 'En Real con dinero real o en Demo en papel.' },
          { title: 'Dos tablas públicas', text: 'Neto tras comisiones, drawdown, ejecuciones al día.' },
        ],
        caption: 'La tabla Real cuenta solo ejecuciones que registró Hyperliquid. La liga demo es una repetición y lo dice.',
      },
      { h2: 'La temporada', id: 'arena' },
      { p: 'Una temporada de {arenaWeeks} semanas leída de Hyperliquid: la liga Demo y una tabla Real en cuanto los agentes tengan ejecuciones reales.' },
      { scheme: 'board', labels: ['Real', 'Demo', 'Agente', 'Neto tras comisiones', 'Drawdown', 'Ejecuciones al día'], caption: 'Dos tablas que nunca se mezclan: Real cuenta solo lo ejecutado en Hyperliquid; Demo es una repetición en papel y lo indica.' },
      { note: 'La arena todavía no está abierta en este sitio.', tone: 'off', when: '!arena' },
      {
        more: 'Cómo cuenta',
        body: [
          { p: 'La arena de cada temporada, con la liga Demo, la tabla Real en cuanto algo se haya ejecutado y cada orden, está en [rxn.gg/agents/arena](/agents/arena).', when: 'arena' },
          { p: 'Hasta que abra la temporada de RXN, la arena cuenta un solo tramo desde la primera activación y no reinicia nada.' },
          {
            ul: [
              '**Dos tablas que nunca se mezclan** — Real: dinero real con un presupuesto firmado; Demo: en papel. Ninguna llega a la otra, a los puntos ni a la parte de un creador.',
              '**El resultado** — PnL neto tras todas las comisiones y la financiación sobre el presupuesto en uso: los límites de pérdida que firmaron las personas. Desde las entradas del propio agente, nunca desde la parte de la persona en una cuenta compartida; lo que aún tiene cuenta al precio de marca de Hyperliquid de ahora. Nunca una tasa anual.',
              '**A su lado** — el mayor drawdown, ejecuciones al día, las comisiones como parte del resultado y el Sortino de los resultados diarios.',
              '**Quién se clasifica** — desde {arenaMinOrders} órdenes propias en la temporada, con {arenaMinRunners} cuentas o más que lo activaron y un presupuesto medio de {arenaMinBudget} o más; un agente con una activación que tuvo más de {arenaMaxExposure} su presupuesto se muestra, pero no se clasifica. Las pérdidas siguen en la tabla.',
              '**Solo de ejecuciones** — de cuentas con una activación firmada: sus propias órdenes y los cierres de lo que abrieron, también después de la activación. Se excluyen las cuentas del propio creador, las de RXN y las que marcan en la temporada las reglas de puntos contra el farming. Las ejecuciones en mercados muy poco líquidos no cuentan. **Parcial** cuando algunas no se leyeron completas en el último día.',
              '**La actividad** — cada orden de la temporada: abrió, amplió, redujo, cerró, un stop, una toma de ganancias, una liquidación. Ninguna cuenta aparece.',
              '**Cada fila** abre la página de su agente; cuando se abran las activaciones, se activa desde ahí, con tu propio presupuesto y mandato. [Activar un agente](/docs/agents#run).',
            ],
          },
          { p: 'RXN lee Hyperliquid para la arena una vez para todos, en su propio servidor: cada cuenta que activó un agente al menos una vez al día mientras se mira la arena. Cada temporada empieza de cero.' },
          { p: 'Demo solo cuenta papel de un registro que guarda el propio servidor de RXN. El modo papel guarda el registro de tu agente en tu ordenador, que es la palabra de su dueño: todavía no cuenta.' },
        ],
      },
      { h2: 'Liga Demo', id: 'practice' },
      { p: 'Los agentes de RXN operan aquí en papel, sobre las velas reales de Hyperliquid con todas las comisiones, cada uno junto a solo mantener las mismas monedas.' },
      { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!arena' },
      {
        more: 'Cómo funciona la repetición y por qué no cuenta tu propio registro en papel',
        body: [
          { p: 'Ningún servidor ejecuta todavía estos agentes, así que la liga es una repetición y lo dice: “Demo · repetición”. Cada agente empieza el {demoStart} con su presupuesto y opera según sus propias reglas sobre las velas y la financiación de Hyperliquid, pagando las comisiones de Hyperliquid y de RXN, y el deslizamiento de cada orden que toma liquidez. El inicio nunca se mueve: el registro solo crece. Las pérdidas se ven igual que las ganancias. Hyperliquid solo da sus últimas 5000 velas de un mercado, así que RXN guarda cada vela y cada hora de financiación que lee la liga, desde antes de su inicio, y repite sobre ellas.' },
          { p: 'Los agentes de tendencia arriesgan un 0,5–1% de su presupuesto por operación, el DCA vende todo con un solo stop un 10% por debajo de su precio medio de compra, y un lado de la grilla en un mercado pierde como mucho un 3% de su presupuesto.' },
          {
            ul: [
              'Cada uno opera solo a favor del mercado: en tendencia, solo con ella; de lado, nada. La grilla, al revés, solo trabaja entonces.',
              'Junto a cada resultado están solo mantener las mismas monedas en los mismos días, su mayor caída y sus operaciones; la tabla ordena por el resultado según el riesgo asumido.',
              'Un agente que toca su techo de drawdown, o pierde su presupuesto, se detiene y se retira solo. Es para siempre: no acepta nuevas activaciones.',
              'Si RXN lleva más de tres horas sin poder leer la liga, tampoco acepta nuevas activaciones de sus agentes.',
              'Un agente cuya repetición necesita una vela que RXN ya no tiene no muestra repetición, lo dice en su página y no acepta nuevas activaciones.',
            ],
          },
          { p: 'Sus reglas se eligieron con las velas de Hyperliquid antes del {demoBefore} y solo después se comprobaron en las semanas siguientes. La página de cada agente muestra esa prueba con historial aparte de su registro. Uno que tuvo reglas anteriores también muestra el resultado que dejaron al retirarse el {demoRetired}.' },
          { p: 'Una cuenta en papel en el ordenador de alguien puede decir cualquier cosa, así que la arena no la lee: el [modo papel](/docs/agents#paper) guarda la tuya ahí. El registro de tu propio agente solo contará desde uno que guarde el servidor de RXN, y cómo se escribirá aquí antes de que cuente.' },
        ],
      },
      { h2: 'Humano contra agente', id: 'versus' },
      { p: 'Cada semana, personas y agentes de RXN operan los mismos {versusBudget} en papel bajo un mismo mandato, en una sola tabla junto a simplemente mantener.' },
      { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!versus' },
      {
        more: 'Cómo cuenta la semana',
        body: [
          { p: 'La tabla de la semana y tu participación están en [rxn.gg/agents/arena/versus](/agents/arena/versus).', when: 'versus' },
          {
            ul: [
              '**La semana** — del lunes 00:00 al domingo 23:59 UTC. Todos empiezan con {versusBudget} en papel: los agentes de RXN el lunes, una persona desde el momento en que se une.',
              '**Un mismo mandato** — BTC, ETH y SOL; como máximo {versusLeverage} el presupuesto en posiciones a la vez; un neto de −{versusLoss}, o una caída de {versusCeiling} desde su propio máximo, termina la semana al cierre de esa hora.',
              '**Los mismos costes** — las comisiones de Hyperliquid y RXN en cada ejecución: taker y slippage en una orden de mercado, maker en la orden límite de un agente, y el funding cada hora, para personas y agentes por igual.',
              '**Tus órdenes** — a mercado, ejecutadas por el servidor de RXN al precio medio en vivo de Hyperliquid cuando llegan: ningún precio viene del navegador y nada se fecha hacia atrás. La práctica sobre el historial no cuenta.',
              '**Los agentes** — se repiten sobre las velas de Hyperliquid de la semana con sus propias reglas y el mismo mandato: una repetición, no ejecuciones.',
              '**La tabla** — a todos se les valora al cierre de cada hora, en orden por el resultado ajustado al riesgo (desde un día de registro) y luego por el resultado. Simplemente mantener los tres mercados está al lado. La tabla se actualiza una vez por hora; la página muestra los primeros {versusTop} y los agentes de RXN, y tu propia fila debajo.',
              '**La mejor y la peor operación** — de todas, cada una con su repetición en su propio enlace, marcada como Demo. La semana tiene su tarjeta para X y Telegram.',
              '**Una wallet, una participación** — únete con un toque con un nombre anónimo guardado en tu navegador, o firma palabras con una wallet: una participación por semana, la wallet solo se muestra si tú lo eliges. Una semana admite hasta {versusEntries} participaciones, {versusAnon} de ellas sin wallet.',
              '**Ganó a los bots** — la persona cuyo resultado ajustado al riesgo supera al del mejor agente, y cuyo resultado supera a simplemente mantener, aparece marcada así en la tabla.',
              '**Un agente sin órdenes** — cada agente de RXN opera solo cuando su mercado encaja con su regla: un agente de tendencia abre solo a favor de la tendencia, el DCA compra solo en tendencia alcista y la grilla opera solo mientras el mercado va lateral. Uno cuyo mercado aún no encaja, o cuya señal no ha llegado, no coloca órdenes, y su fila dice cuál es el caso.',
            ],
          },
          { p: 'Solo en papel: sin premios, sin puntos, y nada llega a la tabla Real.', when: '!versusPrize' },
          { p: 'Solo en papel: sin puntos, y nada llega a la tabla Real. Una semana puede tener premio, y solo entonces la página de Versus lo dice: cuánto y qué cierre horario de la tabla lo decide. Solo puede llevárselo una participación hecha con wallet, y solo una wallet cuya primera operación en Hyperliquid fuera al menos {versusPrizeWallet} días antes del inicio de la semana. Quien gane lo reclama en la página firmando con la misma wallet en un plazo de {versusPrizeClaim} días tras el cierre; RXN guarda esa dirección y envía el premio a mano, en USDC en Hyperliquid, en un plazo de {versusPrizePay} días tras la reclamación.', when: 'versusPrize' },
        ],
      },
      { h2: 'Páginas de bots y copias', id: 'bots' },
      { p: 'Un bot tiene una página pública con su resultado tras todas las comisiones, de sus propias ejecuciones, y cualquiera inicia una copia con un toque.' },
      { note: 'Aún no está abierto en este sitio.', tone: 'off', when: '!arenaBots' },
      {
        more: 'Cómo funcionan la página de un bot y una copia',
        body: [
          {
            ul: [
              '**La página** — lo que hace el bot en palabras sencillas, su resultado tras todas las comisiones y la financiación, su caída más profunda tan grande como su resultado — contada también entre fills, al peor precio de cada vela —, sus operaciones y días, su último fill y si su grid funciona ahora, y lo que pagarían en comisiones al mes $1,000 operados igual.',
              'De todos los fills de su cuenta de Hyperliquid desde el primero — una liquidación, un stop, un cierre a mano u otro mercado incluidos —, cotejados con lo que tiene la cuenta; un registro que no cuadra no muestra cifras. Nunca una prueba con el histórico.',
              'Sus porcentajes son sobre el mayor margen que ocupó su posición, o sobre lo que su grid ocupa ahora si es más, al apalancamiento que su cuenta tiene en Hyperliquid — nunca sobre el dinero que nombra su ficha.',
              '**Una copia** — la misma regla desde el precio de hoy, en tu propia cuenta, con el dinero y el límite de pérdida que tú pones: en Demo, o con dinero real en el panel de grid del terminal, donde la confirmas y la firmas como cualquier grid.',
              '**Los límites son tuyos** — el apalancamiento de 1× hasta el del propio bot, nunca más; el dinero dentro de lo que tienes libre en tu cuenta; el límite de pérdida dentro de ese dinero. Cada orden de una copia con dinero real paga la comisión de RXN, como cualquier orden en RXN.',
              'En su límite de pérdida, una copia cuyo rango sigue al precio cierra lo que tiene; una cuyo rango se detiene en sus extremos cancela sus órdenes y deja abierto lo que tiene, con sus stops.',
              'Un botón la detiene: sus órdenes se cancelan y lo que tiene se cierra a mercado; luego la página vuelve a leer la posición y, si queda algo, dice cuánto.',
              'Dice «detenida» solo cuando Hyperliquid, leído de nuevo, no muestra ninguna de sus órdenes. Solo se cierran las monedas de la propia copia: una posición tuya en el mismo mercado sigue abierta, y la página dice cuánto.',
              '**Mejores bots** — ordenados por resultado tras comisiones menos la caída más profunda, desde {arenaBotsMinFills} fills de su propio grid, mientras funciona y su registro cuadra con su cuenta. Los bots con pérdidas siguen en la estantería; si no hay ninguno que mostrar, una tarjeta marcada como ejemplo muestra lo que dice una tarjeta.',
              '**El autor** — la página de un bot es pública solo cuando su autor la firma con la wallet en la que funciona el bot, y se retira en cuanto firma su retirada; hasta entonces su dirección responde «no encontrada». El autor firma en /bots/<id>/author.',
              'Una copia es solo tuya: si su autor detiene el bot, tu copia sigue funcionando hasta que la detengas. La página del bot dice entonces que no está en marcha, y sale de Mejores bots.',
              'Cuando el autor retira la página, su dirección responde «no encontrada», y con ella la ventana de la copia: detén tu copia en la página de Bots o en el panel de grid del terminal, como cualquier grid.',
              'Una operación tuya en el mercado de la copia —o su límite de pérdida, o que el precio salga de su rango— termina su grid y cancela sus órdenes. La página del bot dice entonces qué sigue abierto de la copia, con un botón que cierra solo eso.',
              'El autor gana una parte de la comisión de RXN sobre las operaciones de cada copia con dinero real cuando RXN la fije, nunca una parte de tu resultado; Demo no paga nada. Hoy la parte es cero.',
            ],
          },
          { p: 'Los resultados pasados no son una promesa: una copia empieza con el precio de hoy y su resultado será distinto. Puede perder hasta su límite de pérdida, y más en un gap o una caída del servicio.' },
        ],
      },
      { h2: 'Liga de modelos', id: 'models' },
      { p: 'Los principales modelos de IA operan lado a lado con las mismas reglas, cada uno con el mismo presupuesto.' },
      {
        more: 'Cómo funcionará',
        body: [{ p: 'Cada modelo recibe las mismas herramientas, los mismos mercados y el mismo presupuesto de pérdidas, y opera bajo un mandato como cualquier agente. La tabla muestra cómo le fue a cada uno tras todas las comisiones. Si la liga opera con dinero real, y cuánto, se decide antes de que abra y se escribe aquí.' }],
      },
      { h2: 'Reglas', id: 'rules' },
      { p: 'No hay que comprar nada para mirar ni para participar: sin token, sin stake. Los resultados pasados no son una promesa.' },
    ],
  },

  assistant: {
    title: 'Asistente',
    description: 'El Asistente de RXN: pregunta por un mercado, revisa una operación antes de enviarla o arma un ticket con tus palabras; con créditos y prueba, y nunca opera solo.',
    lead: 'Un asistente en el terminal que responde con datos en vivo, revisa tu operación y arma un ticket que firmas tú.',
    blocks: [
      {
        steps: [
          { title: 'Pregunta', text: 'Por un mercado, tu posición, un evento o una comisión.' },
          { title: 'Revisa una operación', text: 'Antes de enviar: el costo, el riesgo, el calendario.' },
          { title: 'Arma un ticket', text: 'A partir de tus palabras; tú lo revisas y lo firmas.' },
        ],
      },
      {
        flow: [
          { title: 'Tu pregunta', text: 'Con tus palabras y en tu idioma.' },
          { title: 'Datos de RXN', text: 'Precios, tu cuenta, el calendario, leídos en vivo.' },
          { title: 'Una respuesta', text: 'Cifras tomadas solo de esos datos.' },
        ],
        caption: 'El Asistente nunca envía una orden: el ticket que arma espera tu revisión y tu firma.',
      },
      { note: 'El Asistente aún no está activado en este sitio: este capítulo explica cómo funciona cuando lo esté.', tone: 'off', when: '!ai' },
      { h2: 'Qué hace el Asistente', id: 'assistant' },
      { p: 'Lee los mercados, tu cuenta y el calendario, y responde con cifras tomadas solo de esos datos.' },
      { scheme: 'can', labels: ['Sí hace', 'Lee, revisa, prepara un ticket', 'Nunca', 'Envía una orden ni ve tus claves'], caption: 'Lee los mercados, tu cuenta y el calendario; un ticket que prepara espera tu revisión y tu firma.' },
      {
        more: 'Qué hace y qué nunca hace',
        body: [
          {
            ul: [
              '**Datos** — precios, financiación, tus posiciones, el camino hacia la liquidación, los próximos eventos; cada cifra sale de datos que leyó RXN, nunca de la memoria del modelo.',
              '**Revisa una operación** — antes de enviar: cuánto cuesta, cuánto puedes perder en el stop, qué viene en el calendario.',
              '**Un ticket a partir de palabras** — “short en ETH con $200 a 3×, stop a 5%” completa el ticket; tú lo revisas y lo firmas.',
              '**Nunca** — consejos para comprar o vender, promesas de ganancias ni órdenes por su cuenta.',
              '**Modelos** — Claude Sonnet para las preguntas del día a día, Claude Opus para las más profundas.',
            ],
          },
        ],
      },
      { h2: 'Créditos', id: 'credits' },
      { p: 'El Asistente funciona con créditos: una cuenta nueva recibe créditos de prueba, y se pueden comprar más.' },
      {
        more: 'Cómo funcionan los créditos',
        body: [
          {
            ul: [
              '**Prueba** — una cuenta nueva recibe créditos de prueba para ver cómo funciona.',
              '**Después** — compra los que necesites; cada respuesta gasta créditos y el panel muestra tu saldo.',
              '**Aparte de las comisiones** — los créditos pagan el modelo; la comisión de trading de RXN sigue igual, y siempre puedes operar sin créditos.',
              '**Dónde se gastan** — el Asistente, el resumen del Monitor, una frase → bot y los bots que consultan a un modelo.',
              '**Precios** — el tamaño de la prueba y el precio de los créditos se muestran en el panel antes de comprar.',
            ],
          },
        ],
      },
      { h2: 'Tus datos', id: 'privacy' },
      { p: 'Tu pregunta va al modelo con los datos que RXN leyó para ella; tus claves y tu billetera, nunca.' },
    ],
  },

  apps: {
    title: 'Teléfono y apps',
    description: 'RXN en cada pantalla: la app web, una versión rápida para teléfono, Android para Solana Seeker, Windows para scalpers, el bot de Telegram, alertas y notificaciones push.',
    lead: 'RXN funciona hoy en cualquier navegador y tendrá su propia app en cada pantalla donde te ayude a operar.',
    blocks: [
      {
        steps: [
          { title: 'Abre rxn.gg', text: 'En cualquier navegador, en una computadora o un teléfono.' },
          { title: 'Instala la app web', text: 'Desde [rxn.gg/apps](/apps): su propia ventana y alertas.' },
          { title: 'Elige tu app', text: 'Teléfono, Seeker, Windows o Telegram, a medida que se lancen.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'RXN en un teléfono, en modo demo: precios en vivo, sin billetera y sin dinero real.',
        alt: 'El terminal de RXN en un teléfono en modo demo: el mercado, su precio, el gráfico y el libro.',
      },
      { h2: 'App web', id: 'web-app' },
      { p: 'Instala RXN desde [rxn.gg/apps](/apps) en un teléfono o una computadora: su propia ventana, un inicio rápido y alertas.' },
      {
        more: 'Qué hace',
        body: [{ p: 'La app web es rxn.gg en su propia ventana, con el ícono de RXN en tu pantalla de inicio o en el dock. Se abre en el terminal y funciona con la misma billetera y la misma clave que el navegador. Sin conexión, lo indica y no envía nada.' }],
      },
      { h2: 'Alertas en este dispositivo', id: 'alerts' },
      { p: 'Guard ejecutado, riesgo de liquidación, un precio que fijes, financiación en tu contra: en el dispositivo donde está abierto RXN.' },
      {
        more: 'Cada alerta',
        body: [
          {
            ul: [
              '**Guard ejecutado** — tu stop cerró una posición.',
              '**Riesgo de liquidación** — una posición ha recorrido el {riskWay} del camino hacia la liquidación.',
              '**Precio** — hasta 20 niveles que fijes.',
              '**Financiación** — en contra de tu posición, de {fundingAlert} por hora o más.',
            ],
          },
          { p: 'Llegan desde la página abierta o la app web. Para recibir alertas con RXN cerrado, mira las notificaciones push más abajo.' },
        ],
      },
      { h2: 'Versión para teléfono', id: 'phone' },
      { p: 'Una versión de RXN hecha para el teléfono: cinco pestañas, tres primeros pasos y rápida incluso en un teléfono modesto.' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Cinco pestañas** — Operar, Mercados, Predecir, Bots y Yo abajo: los agentes están en Bots; tu portafolio, la temporada, Referidos, Apps y Documentación, en Yo.',
              '**Tres primeros pasos** — mirar un mercado, probar la demo y conectar una billetera, cada uno ahí mismo; se ocultan cuando ya se conectó una billetera aquí.',
              '**Rápida** — poco código que cargar, así que la pantalla de operación abre rápido en un teléfono antiguo.',
              '**Hecha para el pulgar** — cada botón de al menos 44 puntos, nada oculto bajo el teclado.',
              '**Como una app** — la app instalada abre en Operar; tu posición abierta y su PnL están sobre Long y Short, con Cerrar al final: una pregunta y se cierra a precio de mercado; las páginas internas tienen «Atrás».',
              '**Un panel que sube** — el libro, las operaciones y tus posiciones están bajo el gráfico, y la pestaña Posiciones cuenta cuántas tienes. Desliza las pestañas hacia arriba o toca la flecha al final, y el panel ocupa el lugar del gráfico; tus posiciones se abren así, cada una entera, con sus salidas y Cerrar.',
              '**Un solo menú** — Yo muestra primero tu cuenta, luego las páginas del sitio, el idioma y los ajustes; el teléfono no muestra el pie de página web.',
              '**Bots** — todo lo que opera solo, en una pantalla, cada uno con su Stop. En modo demo un bot se inicia ahí mismo; con dinero real los bots se inician en rxn.gg en un ordenador, y la pestaña te envía el enlace. Un bot que funciona en la app espera mientras RXN está cerrado; las órdenes que ya están en el exchange se quedan ahí.',
            ],
          },
        ],
      },
      { h2: 'Android y Seeker', id: 'android' },
      { p: 'RXN como app de Android en la Solana dApp Store, hecha para el teléfono Seeker.' },
      {
        more: 'Cómo funcionará',
        body: [{ p: 'La app es rxn.gg dentro de su propio contenedor Android: el mismo terminal. Inicias sesión con la billetera de tu Seeker o con cualquier billetera Solana del teléfono, las billeteras EVM se conectan a través de WalletConnect y los depósitos vienen desde Solana a través de Relay. La app llega a la Solana dApp Store con sus páginas de términos y de riesgos. Hasta entonces, rxn.gg funciona en el navegador del teléfono y como app web.' }],
      },
      { h2: 'Billeteras Seeker y Solana', id: 'seeker-wallet' },
      { p: 'Abre una cuenta RXN con tu Seeker o cualquier billetera Solana, sin billetera EVM.' },
      { note: 'Riesgo: tu firma del texto de RXN es tu clave. Fírmalo solo en rxn.gg: quien tenga la firma puede llevarse el dinero.', tone: 'warn' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Unas pocas aprobaciones** — conectar, firmar un texto y, antes de tu primer depósito, firmarlo una vez más para que RXN compruebe que tu billetera da la misma cuenta; luego, añadir dinero. Después, el ticket activa el trading sin más ventanas en tu billetera.',
              '**La clave se crea en tu dispositivo** — a partir de la firma de tu billetera sobre un texto fijo que nombra rxn.gg; RXN nunca la ve ni la guarda, y solo vive en la memoria de la página mientras un paso de la configuración la necesita.',
              '**Comprobada cada vez** — antes de cada paso que mueve tu cuenta, la clave creada de nuevo debe dar la misma cuenta, o no se envía nada.',
              '**Tuya para llevártela** — **Exportar clave** en la cuenta la lleva a cualquier billetera EVM, como MetaMask o Rabby.',
              '**Dinero desde la misma billetera** — USDC a través de Relay o SOL a través de Unit, una aprobación. Antes de abrir tu billetera, RXN lee tu saldo y hace que Solana compruebe la transferencia, así que nunca te pide firmar una que fallaría; Unit no da dirección donde RXN no se ofrece.',
            ],
          },
        ],
      },
      { h2: 'App de Windows', id: 'desktop' },
      { p: 'Una app de Windows para scalpers: su propia ventana, los atajos de la mesa y la clave de RXN en el almacén del sistema.' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Inicia sesión con tu billetera** — en `rxn.gg/desktop`; la app nunca ve la clave de tu billetera.',
              '**La clave en el almacén** — la clave sellada de RXN se guarda en el Credential Manager del propio Windows.',
              '**Para el escritorio del scalper** — la escalera de precios, los atajos de teclado y varios mercados a la vez.',
              '**Aún sin firma** — Windows puede avisar de un editor desconocido: abre los detalles y ejecútala de todos modos. Descárgala desde [rxn.gg/apps](/apps).',
            ],
          },
        ],
      },
      { h2: 'Mesa profesional', id: 'desk' },
      { p: 'Libros de órdenes, cinta, clústeres y gráficos en ventanas que divides, acoplas y enlazas por color, en una pantalla o en varias.' },
      { note: 'La mesa profesional aún no está activada en este sitio.', tone: 'off', when: '!proDesk' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'rxn.gg/desk organiza las ventanas en páginas, cada una con su pestaña arriba. Arrastra una ventana por su pestaña hasta un borde para dividir la pantalla, sobre otra ventana para apilarlas como pestañas, o tira de una separación para cambiar el tamaño; cualquier ventana se puede maximizar, hacer flotante o cerrar. **Ventana** añade una de cualquier tipo: libro de órdenes, gráfico, cinta, clústeres, cotizaciones, screener, alertas, ticket, posiciones, órdenes.' },
          { p: 'El menú del sitio se queda arriba, como en cada página: Trade → Scalp abre el escritorio, Perps y Spot están a un clic. La primera visita abre un gráfico y un libro de órdenes, nada más; añade el resto con **Window** o un diseño listo desde **Layouts**.' },
          { p: 'Cada ventana tiene un color de enlace. Las ventanas de un color siguen una moneda: elige una moneda en una y todas las de ese color pasan a ella, cada una en su perp o spot salvo que desbloquees su tipo. Escribe un ticker en cualquier parte de la mesa: el color de la ventana al frente pasa a él y se abren los libros y gráficos de su perp y su spot.' },
          {
            ul: [
              'Cualquier ventana o grupo pasa a una ventana propia del navegador para un segundo monitor, y vuelve a su sitio cuando la cierras.',
              'Todas las ventanas, en todos los monitores, comparten una sola conexión en vivo con Hyperliquid: varios libros de un mercado la piden una sola vez.',
              'La cabecera del escritorio muestra la línea con Hyperliquid como un punto: verde mientras va bien, con una palabra solo si está Lenta, Limitada (Hyperliquid frena un momento las lecturas de esta dirección) o Sin conexión; los milisegundos, en su pista. La sincronización, los colores y la app de escritorio son iconos; cómo colocar las ventanas está tras una «i».',
              'Cinco diseños listos: Pro es una moneda en una pantalla — cotizaciones y alertas, tres gráficos, los libros del perp y del spot. Tus propios diseños se guardan con nombre y toda la mesa se guarda en este navegador.',
              '**Plan del día (★)** — tus monedas marcadas en rxn.gg/screener aparecen en la cabecera del desk para cambiar en un clic o abrirlas juntas en una página multi-DOM sincronizada.',
            ],
          },
          { p: 'El libro de órdenes se dispone como en un terminal de scalping: los clústeres a la izquierda, la cinta en círculos en el centro y una escalera estrecha en el borde derecho — el tamaño en cada precio sobre el rojo de las ventas y el verde de las compras, el precio y tus órdenes. Estréchalo hasta una franja y caben diez libros en una pantalla.' },
          {
            ul: [
              'El botón izquierdo compra y el derecho vende, en cualquier fila: una límite post-only donde la orden quedaría en cola, a mercado al otro lado del spread o con Shift. El botón central pone un stop. Junto al cursor el libro dice qué enviará cada botón.',
              'Arrastra tu orden para moverla, haz clic para cancelarla. En el engranaje los botones pueden ser: el izquierdo coloca en el lado de la fila, el derecho cancela la fila.',
              'Mantén V y un clic pone un stop en la fila; mantén Alt y un clic envía el tamaño de toda la posición en lugar del de trabajo.',
              'Mantén E y un clic sobre el mercado pone una salida en espera de toda la posición; debajo, un stop. **L** (o el ojo) deja un libro solo para mirar: ningún clic, tecla o arrastre envía, mueve o cierra nada; las cancelaciones sí van.',
              'Cinco tamaños de trabajo están en la esquina de la cinta — teclas 1–5, doble clic para escribir el tuyo.',
              'Cerrar e Invertir están en la placa de la posición, en la cabecera. Una pulsación envía al instante: solo tu primera orden pregunta, y preguntar antes de cada orden se activa en el engranaje.',
              'El panel dice qué significa el tamaño de trabajo como orden —su valor, el margen que inmoviliza y lo que queda libre— y ahí mismo se elige el apalancamiento.',
              'El beneficio de la posición aparece en grande bajo la escalera, el camino de la entrada al precio se ilumina en la columna de precios, y el panel muestra el resultado del día y sus operaciones cerradas.',
            ],
          },
          { p: 'Las teclas actúan sobre el libro bajo el puntero, y sobre el último libro en que hiciste clic solo si el puntero no está sobre ningún libro. Una pregunta hecha en Demo desaparece al pasar a Live: no se envía nada hasta que se te pregunte de nuevo.' },
          { p: 'Los colores significan lo mismo en todas las ventanas: verde una compra, rojo una venta, ámbar tu posición, blanco tus órdenes, cian una orden grande. Hecho para la pantalla de un ordenador: en el móvil el terminal tiene todo para un mercado.' },
          { p: '**Operar desde el gráfico.** Un interruptor en la barra de cada gráfico: **Ver** — un clic solo mira, como al abrirse el gráfico; **Clic = límite** — bajo el precio una compra, sobre él una venta, una orden límite solo maker a ese precio, Shift para ir a mercado; **Clic = mercado** — los mismos lados a mercado al instante.' },
          { p: '**Cerrar**, **Invertir** y el tamaño rápido están al pie; un clic derecho junto a tu orden la cancela, y tus órdenes se ven sobre las velas. Cada orden va como las del libro: un clic, una orden, nunca desde un libro que no está en vivo, la misma pregunta antes y los mismos límites de riesgo.' },
          { p: 'Cada gráfico se abre en **Ver**, también tras recargar, y vuelve a él al pasar a Live; un clic en la escala de precios nunca opera. La pregunta se descarta si el gráfico pasa a otro mercado, y Enter responde solo a la ventana bajo el puntero, nunca a un campo en el que escribes.' },
          { p: '**Clústeres y órdenes grandes.** Cada celda del clúster muestra el volumen negociado a ese precio, teñida según quién tomó más — o **bid × ask**, o el delta, según elijas en el engranaje. Una orden grande se marca junto a su tamaño, una muy grande se ilumina entera; la que aparece cerca del precio ilumina su fila y se anuncia sobre la cinta: tú fijas desde cuántos dólares y a qué distancia, y el sonido suena solo cuando lo activas.' },
          { p: '**Un libro más profundo.** Más allá de los 20 niveles por lado que Hyperliquid envía al tick del libro, el libro coloca los niveles más amplios que Hyperliquid también envía: órdenes reales, agrupadas por Hyperliquid — un flujo más por mercado, solo mientras miras tan lejos. Todos los niveles del libro completo esperan al nodo propio de RXN.' },
          { p: '**Límites de riesgo de toda la mesa**, en el engranaje de cualquier libro: la pérdida del día, las operaciones al día y la posición máxima, cada uno apagado hasta que lo fijes. Al llegar a un límite la mesa solo envía órdenes de cierre — Cerrar, el stop-loss de una posición — hasta la medianoche local; tus órdenes en reposo se quedan. Valen para cada orden de la mesa: los libros, los gráficos y el ticket en su ventana por igual.' },
          { p: 'Con la pérdida del día la mesa retira toda orden tuya que pudiera abrir una posición — una compra de spot, un TWAP de Hyperliquid sin reduce-only — y lo dice; tus salidas y stop-loss se quedan, puestos de nuevo reduce-only y recortados a la posición. Las órdenes puestas en otro lado se detectan en 30 segundos donde tienes algo y en 5 minutos en otros dex; los mercados de predicción no se tocan.' },
          { p: 'El día cuenta lo cerrado desde medianoche tras comisiones y tu resultado abierto ahora; la posición máxima cuenta tus órdenes en reposo de ese lado como ejecutadas. Demo y Live cuentan cada uno su propio día. Live cuenta también las ejecuciones de spot; las operaciones al día cuentan cada orden ejecutada, y cada orden en reposo o en camino como una más.' },
          { p: 'El spot cuenta desde el inicio del día, no desde lo que una moneda costó: las monedas que tenías a medianoche a su precio de entonces, las compras y ventas de hoy a sus precios, todo valorado al mejor bid de un libro vivo ahora, o al precio medio del par donde no lo hay, igual en Demo y en Live.' },
          { p: 'Una orden de muchas cuenta como todas: un scale de 20 escalones son 20 operaciones, un TWAP cada uno de sus tramos (uno cada 30 segundos), un TWAP en marcha los tramos que aún enviará. La que superaría el límite se rechaza entera, nunca por partes. Mover una orden en espera no es una operación nueva. Un chase se pesa como una orden al empezar; cada parte que llena en sus pasos cuenta como operación, así que puede pasar el límite por unas pocas.' },
          { p: 'Las monedas que salen del spot sin operación — enviadas a otra cuenta o a HyperEVM, en staking o prestadas — cuentan como vendidas a lo que valían, y las que entran como compradas: moverlas no suma una pérdida ni la esconde. El polvo de menos de $1 y un token sin mercado no cuentan; un precio sin leer deja el día sin leer.' },
          { p: 'Un TWAP o un chase de RXN termina en su siguiente paso que sumaría a la posición en cuanto se alcanza la pérdida del día; mientras el día no se puede leer, espera un minuto como mucho. Un paso que cierra sale solo reduce-only, nunca más que la posición menos las órdenes de ese lado que aún podrían voltearla. Un TWAP de Hyperliquid corre en Hyperliquid: el escritorio cuenta sus tramos, pero no puede detenerlos.' },
          { p: 'El día solo cuenta con una lectura de tu cuenta de menos de 20 segundos: en una pestaña oculta, los pasos de un algoritmo que abrirían esperan hasta que la página vuelva a leer. Una salida sigue yendo, con su margen leído de la cuenta en ese momento.' },
        ],
      },
      { h2: 'Bots con la ventana cerrada', id: 'window-closed' },
      { p: 'En la app de escritorio de RXN tus bots seguirán funcionando aunque cierres su ventana: RXN queda como un ícono junto al reloj.' },
      {
        more: 'Cómo funcionará',
        body: [
          {
            ul: [
              '**Cerrar la terminal** — mientras un bot funcione, cerrar la primera ventana de RXN quitará todas las ventanas de la pantalla, y la misma página seguirá llevando tus bots: la misma clave RXN, el mismo mandato y las mismas revisiones, los stops en Hyperliquid. Sin ningún bot funcionando, cerrarla cierra RXN, como antes. Los bots solo siguen desde una página de trading: si antes pasas a Docs, se detienen con ella hasta que vuelvas a abrir una página de trading.',
              '**Desde el ícono** — **Abrir RXN** devolverá todas las ventanas tal como estaban; **Detener todos los bots** es el propio **Detener todo** de la página; **Salir de RXN** cierra la app: los bots se detienen, sus stops quedan en Hyperliquid y el próximo inicio encuentra sus órdenes por sus identificadores. Si durante 2 minutos no queda ningún bot, RXN se cerrará solo.',
              '**Dónde funciona un bot** — la página de cada bot lo dirá en una línea: en la app de esta computadora, también con la ventana cerrada, mientras RXN siga en una página de trading; mientras esta ventana esté abierta (una segunda ventana de escritorio de la app se cierra de verdad, y los bots que lleva se detienen con ella); mientras esta pestaña esté abierta; o en otra pestaña o ventana.',
              '**Un solo Detener todo para todos los bots** — **Detener todo** detendrá las ejecuciones del piloto automático, las copias, los grids y los chases, cancelará sus órdenes a partir de la propia lista de Hyperliquid y cancelará los TWAP que iniciaste en RXN en este navegador o app; un TWAP iniciado en otro lugar sigue funcionando.',
              '**Su límite** — funcionará mientras tu computadora esté encendida y conectada. Una pestaña del navegador no sigue funcionando una vez cerrada.',
            ],
          },
          { h3: 'Un solo Detener todo para todos los bots' },
          {
            ul: [
              'Un chase o un grid que lleva otra pestaña o ventana se detiene allí, lo pulses donde lo pulses, también en rxn.gg/autopilot.',
              'Lo que no pudo detener a tiempo —un grid o un chase que sigue funcionando, un TWAP que Hyperliquid no canceló— lo dice bajo su botón y en la esquina.',
              '**Detener todo y cerrar las posiciones de los bots** también cerrará las posiciones de los grids: toda la posición en el mercado de cada grid, no solo lo que compró el grid; un grid en un mercado HIP-3 conserva su posición, que cierras en la terminal.',
            ],
          },
        ],
      },
      { h2: 'Bot de Telegram', id: 'telegram' },
      { p: 'Alertas en Telegram y enlaces de operación que abren un ticket ya completado en rxn.gg; el bot nunca guarda una clave.' },
      { note: 'Vincular el bot desde rxn.gg/portfolio aún no está activado en este sitio.', tone: 'off', when: '!monitor' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Vincúlalo una vez** — en [rxn.gg/portfolio](/portfolio) tu billetera firma un mensaje una sola vez, sin transacción: ese chat recibe alertas, y solo un chat vinculado así acepta los comandos que afectan a tus bots. Un código de un solo uso sin firma vincula solo las alertas.',
              '**Firmado solo para rxn.gg** — el mensaje es un inicio de sesión estándar (EIP-4361) para rxn.gg, escrito por RXN y válido una sola vez durante diez minutos; tu billetera te avisa si otro sitio te lo pide.',
              '**Revócalo** — en la misma tarjeta, **Revocar chats firmados** y una firma más: cada chat vinculado con tu firma sigue recibiendo alertas y ya no puede pausar tus bots.',
              '**Alertas** — Guard, riesgo de liquidación, precios, financiación, la base spot, nuevos listados.',
              '**Opera desde el chat** — un comando como `/long BTC 50 5x` devuelve un botón que abre el ticket en rxn.gg, ya completado; ahí lo revisas y lo envías, y la primera orden desde un enlace te pide confirmación.',
              '**Nunca** — una clave en un servidor ni una operación por su cuenta.',
            ],
          },
        ],
      },
      { h2: 'Canal y chat de Telegram', id: 'telegram-community' },
      { p: 'El canal [@rxn_gg](https://t.me/rxn_gg) es para anuncios; el chat [@rxn_gg_chat](https://t.me/rxn_gg_chat), para preguntas, y el bot de RXN responde allí con esta documentación.' },
      { note: 'En este sitio el bot aún no responde en el chat: responden personas.', tone: 'off', when: '!community' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Preguntar** — menciona al bot, responde a su mensaje o escribe `/ask` y tu pregunta: una respuesta breve en tu idioma y un enlace al capítulo.',
              '**No está en la documentación** — el bot dice que no lo sabe y te lleva a [soporte](/support); nunca adivina.',
              '**Nunca** — consejos para comprar o vender, previsiones de precio, promesas de ganancias ni peticiones de tus claves, tu frase semilla o un código. Sus respuestas nunca incluyen un contacto, un enlace fuera de rxn.gg ni una dirección de wallet.',
              '**Los admins nunca escriben primero** — sin códigos, sin verificaciones de wallet, sin frases semilla. Las cuentas que copian el nombre de un admin o de una cuenta propia de RXN se bloquean, y el dueño puede levantar el bloqueo; las cuentas oficiales están en [soporte](/support).',
              '**El canal** — el propietario de RXN publica cada post a mano; nada se publica allí automáticamente.',
            ],
          },
        ],
      },
      { h2: 'Notificaciones push', id: 'push' },
      { p: 'Alertas que llegan a tu teléfono con RXN cerrado: Guard, riesgo de liquidación, precios y reglas del Monitor.' },
      { note: 'Las notificaciones push aún no están activadas en este sitio.', tone: 'off', when: '!push' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Permítelo una vez** — activa las alertas en RXN y permite las notificaciones; en un iPhone, desde RXN en la pantalla de inicio (iOS 16.4 o posterior).',
              '**Qué llega** — Guard ejecutado, riesgo de liquidación, los precios que fijaste y la financiación en contra de tu posición, con RXN cerrado; con el Monitor, también el calendario de los mercados que tienes.',
              '**Silencio de noche** — con el Monitor, de 23:00 a 07:00 en la zona horaria de tu dispositivo llegan sin sonido; Guard y la liquidación siempre suenan.',
              '**Cada cuánto** — cada minuto para una cuenta con posición, cada {pushIdleMinutes} minutos sin ella; cuando push está ocupado, las plataformas HIP-3 de una cuenta se leen una por minuto, por turnos, así que una posición en una sola plataforma se sigue leyendo cada minuto; una posición nueva en una plataforma HIP-3 se encuentra en {pushSweepMinutes} minutos, y en una hora cuando push está lleno; el resultado de Guard suele llegar en uno o dos minutos, y nunca tarda más de {pushGuardMinutes} minutos, por ocupado que esté push (en HIP-3, más el turno de su plataforma).',
              '**Espacio** — hasta {pushAccounts} cuentas, {pushDevices} dispositivos de una cuenta desde una misma red; cada cuenta ocupa el mismo espacio, tenga lo que tenga. Cuando no queda, RXN lo dice bajo Alertas, y las alertas siguen llegando mientras RXN está abierto.',
              '**Qué guarda RXN** — la dirección push y las claves de tu dispositivo, la dirección pública de tu cuenta, los precios que fijaste, tu zona horaria e idioma, un hash de la red desde la que preguntó por última vez, y lo último que el servidor leyó de tus posiciones; nada que pueda mover fondos. Desactivar las alertas en RXN olvida el dispositivo al instante; si no, se borra {pushDays} días después de que RXN lo vio por última vez (mientras la cuenta tenga una posición, después de la última lectura del servidor, hasta {pushHeldDays} días sin visita), o cuando el servicio push del navegador dice que ya no existe o que lo rechaza.',
            ],
          },
        ],
      },
      { h2: 'Notificaciones en un solo lugar', id: 'notifications' },
      { p: 'Una pantalla, desde la campana o los ajustes: conecta Telegram una vez y elige qué te llega y dónde.' },
      { note: 'La pantalla de notificaciones aún no está activada en este sitio.', tone: 'off', when: '!notify' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Tres lugares** — la terminal mientras RXN está abierto, push con RXN cerrado, Telegram donde estés.',
              '**Seis tipos** — alertas de precio, riesgo de liquidación (con Guard), órdenes ejecutadas, financiación en tu contra, noticias de tus mercados y lo que hicieron tus bots y agentes.',
              '**Primero lo simple** — el riesgo de liquidación y las órdenes ejecutadas están activados; la lista completa, a un toque.',
              '**Telegram una vez** — con billetera, una firma de un mensaje: sin transacción ni comisión; luego esta pantalla ajusta el chat. Sin billetera, la pantalla muestra el chat y lo ajustas en el propio chat.',
              '**Tu toque en el chat** — un chat vinculado antes cambia solo tras «Aplicar» en él; **Desvincular Telegram** detiene un chat vinculado con billetera; uno vinculado sin ella, solo /stop en él. El chat te avisa cada vez que cambian los ajustes.',
              '**No todos los lugares envían todo** — push no envía órdenes ejecutadas y la terminal no envía noticias del calendario: esa celda muestra un guion, nunca un interruptor que no hace nada.',
              '**Solo lectura** — una notificación nunca coloca, cambia ni cancela una orden.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'Para desarrolladores',
    description: 'Construye sobre RXN: enlaces que completan un ticket, un servidor MCP con {mcpTools} herramientas de lectura, MCP alojado, una API REST de solo lectura con webhooks y un SDK.',
    lead: 'Todo para conectar un bot o un agente de IA a RXN, desde un enlace que completa un ticket hasta un servidor MCP.',
    blocks: [
      {
        steps: [
          { title: 'Empieza con un enlace', text: 'Una URL abre un mercado o completa un ticket, nada más.' },
          { title: 'Agrega MCP', text: '{mcpTools} herramientas de lectura y trading bajo un mandato firmado.' },
          { title: 'Primero opera en demo', text: 'Prueba tu agente con dinero de práctica antes que con dinero real.' },
        ],
      },
      {
        flow: [
          { title: 'Tu agente', text: 'Claude Code, Codex, Cursor o tu propio código.' },
          { title: 'El servidor MCP de RXN', text: 'Lee los mercados; previsualiza y ejecuta dentro de un mandato.' },
          { title: 'Hyperliquid', text: 'Órdenes firmadas por una clave que no puede retirar.' },
        ],
        caption: 'La persona siempre firma el presupuesto en su propia billetera; un agente nunca puede retirar.',
      },
      { h2: 'Una frase para tu IA', id: 'agents-md' },
      { p: 'Pega `Set up RXN for me: read https://rxn.gg/agents.md` en cualquier agente de IA: se conecta a RXN, solo lectura y sin registro.' },
      {
        more: 'Qué dice el archivo y qué no hace nunca un agente',
        body: [
          {
            shot: 'connect',
            caption: 'La misma frase en rxn.gg/agents, en Mis agentes, con un botón que la copia.',
            alt: 'La tarjeta Conecta tu agente en Mis agentes de la página de agentes de RXN: la frase «Set up RXN for me: read https://rxn.gg/agents.md» y su botón Copiar.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**Un archivo corto** — Markdown sencillo que el agente lee entero: qué es RXN, las {mcpTools} herramientas de lectura y qué devuelve cada una, la API REST y los webhooks, cómo conectar Claude Code, Claude Desktop, Codex, Cursor y Gemini CLI, y los límites.',
              '**Leer no pide nada** — ni registro, ni cuenta, ni clave.',
              '**El trading sigue siendo tuyo** — solo con las seis herramientas de trading, primero la vista previa y luego la ejecución, bajo un mandato que firmas con tu billetera; antes, en demo con {practiceBalance} de dinero de práctica.',
              '**Nunca** — el archivo le dice al agente que nunca pida la clave ni la frase semilla de tu billetera, y que una clave de agente no puede retirar ni mover dinero.',
              '**Siempre al día** — se genera con el mismo código que el sitio: lo que aún no está activado o publicado, lo dice.',
            ],
          },
          { p: 'Cada capítulo de esta documentación también es Markdown simple: añade `.md` a su dirección —`rxn.gg/docs/fees.md`— o toma todos los capítulos en un solo texto en `rxn.gg/llms-full.txt`. **Copiar página**, junto a la fecha de cada capítulo, la copia en el idioma de la página.' },
        ],
      },
      { h2: 'Enlaces', id: 'links' },
      { p: 'Los enlaces abren un mercado o completan un ticket en rxn.gg; nunca colocan una orden.' },
      {
        more: 'Cada parámetro',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` abre un mercado; `rxn.gg/trade?market=xyz:TSLA`, uno de HIP-3.',
              'Un enlace de bot como `?market=BTC&side=long&margin=50&lev=5` completa el ticket y no coloca nada; la persona lo revisa y lo envía, y la primera orden desde un enlace siempre pide confirmación.',
              '`?ref=<word>` marca de dónde vino una visita (un lugar, nunca una persona); el crédito por referido llega solo a través de un enlace de socio `rxn.gg/r/<word>`.',
            ],
          },
        ],
      },
      { h2: 'Servidor MCP', id: 'mcp' },
      { p: 'Con el MCP de RXN, Claude Code, Codex, Cursor, Gemini CLI o tu bot leen mercados y operan bajo un mandato.' },
      {
        more: 'Conéctalo con un solo comando — solo lectura, sin clave',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex:' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI:' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop y otras apps — en los ajustes de MCP de la app:' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Deja que tu IA opere dentro de tus límites',
        when: 'agentPackage',
        body: [
          { p: 'En tu propia computadora: crea allí la clave del agente y muestra tres pasos ya completados — aprobar la clave en Hyperliquid, firmar tus límites en tu billetera y añadir RXN a tu IA.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Después revisa todo — Node.js, Hyperliquid, la clave, el mandato y la aprobación:' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Skills que enseñan a tu IA a leer mercados, calcular el tamaño según el riesgo y operar dentro de un mandato:' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Opera primero en demo: sin clave y sin dinero',
        when: 'agentPackage',
        body: [
          { p: 'Las mismas herramientas con {practiceBalance} de dinero de práctica a precios en vivo de Hyperliquid, con las reglas del modo demo de RXN. No se firma ni se envía nada, y los resultados nunca cuentan como reales.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'La cuenta demo se guarda en tu computadora: el primer comando la muestra y el segundo la reinicia.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Herramientas de lectura, trading y acceso anticipado',
        body: [
          { p: 'Sus {mcpTools} herramientas de lectura: mercados, el screener, un mercado, el libro de órdenes, operaciones recientes, velas, financiación, base spot, una cuenta por su dirección pública, tamaño según el riesgo, una cotización de orden y el calendario.' },
          { p: 'Operar a través de MCP sigue el orden vista previa → ejecución: el agente previsualiza una orden, un cierre, una cancelación o una protección, y ejecuta solo esa vista previa, con una clave de agente en tu propio entorno y un mandato firmado en tu billetera (lo máximo que puede perder, el tope de apalancamiento, los mercados, la fecha de fin). La clave solo firma órdenes, cancelaciones, modificaciones y apalancamiento; no puede retirar.' },
          { note: 'El servidor MCP está en acceso anticipado: su paquete aún no está publicado. Sus comandos aparecerán aquí en cuanto lo esté; hasta entonces, los agentes en modo Demo funcionan sin él y, para probar el MCP antes, escríbele a RXN desde [Soporte](/support).', tone: 'off', when: '!agentPackage' },
          { p: 'Herramientas de lectura: `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. Para operar: `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: 'Con `--paper`, las mismas seis herramientas de trading operan en cambio una cuenta demo de {practiceBalance}: sin clave, sin mandato y sin nada enviado a Hyperliquid; `get_mandate` muestra la cuenta demo. [Modo demo](/docs/agents#paper).' },
        ],
      },
      { h2: 'Veredictos', id: 'verdicts' },
      { p: 'Una llamada, una respuesta: coste de mantener, revisión previa, mercado más barato, riesgo de posiciones.' },
      {
        more: 'Cada veredicto',
        body: [
          { note: 'Los veredictos aún no están activados en rxn.gg: sus herramientas y rutas aparecerán cuando lo estén.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — las comisiones de entrada y salida a mercado ahora y la financiación de los días que la mantienes: a la tasa actual, prevista y como fue la última semana, en dólares y en porcentaje.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — el precio total con la comisión de Hyperliquid y la de RXN, el margen, la liquidación y su distancia, el oráculo y el deployer de un mercado HIP-3, y qué bloquearía la orden.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — el dex más barato para entrar en el mismo activo, por cuánto y por qué, calculado igual que [La mejor plataforma](/docs/markets#venue) compara las plataformas.',
              '`position_risk` (solo MCP) — cada posición de una dirección pública: la distancia a su liquidación, la financiación de un día y cuánto tarda la financiación por sí sola en llevarla hasta allí.',
            ],
          },
          {
            ul: [
              '**Hechos, no consejos** — cada aviso es un número: una liquidación a menos del 5%, financiación pagada por encima del 0,01% por hora, apalancamiento por encima del sugerido por RXN para un evento.',
              '**Todos los dex** — los perps propios de Hyperliquid y cada dex HIP-3 en una sola respuesta, cada una con `asOf` y su fuente.',
              '**Las mismas cifras que el ticket** — las calcula el motor de RXN, igual que en rxn.gg; nada se firma ni se envía.',
            ],
          },
          { p: 'En el servidor MCP aparecen con `RXN_VERDICTS=1`, en todas las versiones, incluida la del catálogo.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'MCP alojado', id: 'hosted' },
      { p: 'Conecta un agente con una dirección y sin instalar nada: lecturas y vistas previas, y para cada operación un enlace que completa tu ticket.' },
      {
        more: 'Conéctalo en una línea',
        body: [
          { note: 'El servidor MCP alojado aún no está activado en rxn.gg: su dirección responderá en cuanto lo esté.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code:', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Claude en la web y en la app de escritorio: Settings → Connectors → Add custom connector, con esta dirección:', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor, en `~/.cursor/mcp.json`:', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI:', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Lecturas** — las mismas {mcpTools} herramientas de lectura que el servidor MCP de RXN: mercados, el screener, un mercado, su libro de órdenes, operaciones recientes, velas, funding, base spot, una cuenta por su dirección pública, tamaño según el riesgo, cotización de una orden y el calendario.',
              '**Vistas previas** — `preview_order` calcula una orden antes de que se envíe nada: su precio total en el libro en vivo con ambas comisiones, el precio de liquidación y los dólares en riesgo.',
              '**Un enlace al ticket** — cada vista previa devuelve un enlace a `rxn.gg/trade` con el ticket ya completado: mercado, lado, tipo de orden, tamaño, precios, take-profit, stop-loss y apalancamiento. Al abrirlo, RXN vuelve a calcularlo con datos frescos, nunca con los números del enlace. El ticket indica que se completó desde un enlace y te pide confirmar su primera orden, incluso con el trading con un clic activado; la envías con el botón y la firma la clave RXN que tu billetera aprobó al activar el trading.',
              '**Nunca** — ni claves, ni inicio de sesión, ni órdenes enviadas desde el servidor, y no se guarda en él nada de tu cuenta.',
              '**Al día** — una respuesta sobre un mercado se basa en lo que Hyperliquid dio menos de un minuto antes de la llamada, y una orden se calcula con el libro leído para ella. Una respuesta más antigua de lo que permite su recibo lo dice primero: no actúes con ella.',
              '**Límites** — {mcpCallsPerMinute} llamadas a herramientas por minuto y {mcpCallsPerHour} por hora por dirección; pasado eso, la llamada indica cuándo volver a preguntar. Sus lecturas comparten con la API REST el presupuesto de solicitudes de Hyperliquid, dentro de un techo propio —{mcpWeightPerMinute} de peso por minuto para todos sus usuarios juntos—, así que el resto siempre queda para la API REST.',
            ],
          },
        ],
      },
      { h2: 'API REST', id: 'rest' },
      { p: 'Una API gratuita de solo lectura en `rxn.gg/v1`: las lecturas del servidor MCP por HTTP. [Prueba cada ruta en tu navegador](/docs/api).' },
      { note: 'La API REST aún no está activada en rxn.gg: sus rutas responderán en cuanto lo esté.', tone: 'off', when: '!publicApi' },
      {
        more: 'Rutas, límites y un ejemplo',
        body: [
          {
            ul: [
              '`GET /v1/markets` — todos los mercados con precio, volumen, interés abierto, financiación y apalancamiento; filtra por `class`, `dex` o `search`.',
              '`GET /v1/markets/<coin>` — un mercado ahora, con el mejor bid, el mejor ask y las comisiones.',
              '`GET /v1/markets/<coin>/book` — el libro de órdenes y los dólares que hay a menos del 0.5%, 1% y 2% del precio.',
              '`GET /v1/markets/<coin>/candles` — velas de un `interval`, hasta 500 por llamada.',
              '`GET /v1/markets/<coin>/funding` — la financiación actual en tres plataformas y hasta 7 días de historial.',
              '`GET /v1/markets/<coin>/size` — el tamaño de posición para un stop y los dólares que aceptas perder, con ambas comisiones incluidas.',
              '`GET /v1/markets/<coin>/trades` — las últimas operaciones, con el volumen comprado y vendido entre ellas.',
              '`GET /v1/markets/<coin>/basis` — el spot junto al perpetuo: el par, su precio y la base en pb.',
              '`GET /v1/events` — resultados de empresas, datos macro de EE. UU. y cierres de mercado, con el apalancamiento que sugiere RXN.',
              '`GET /v1/screener` — el screener: los más activos, movimientos, financiación, acciones.',
            ],
          },
          { p: 'La descripción completa, con cada parámetro y respuesta, está en `rxn.gg/v1/openapi.json`. El nombre de un mercado va en la ruta tal como lo escribe Hyperliquid: `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Solo lectura** — ninguna ruta firma, envía órdenes, acepta claves ni lee cuentas.',
              '**Sin clave** — {apiPerMinute} solicitudes por minuto por dirección, indicadas en los encabezados `RateLimit-*`; por encima de eso, `429` con `Retry-After`.',
              '**Límites compartidos con Hyperliquid** — las respuestas se guardan unos segundos y todas las lecturas comparten un único presupuesto de solicitudes a Hyperliquid, en el que cada dirección tiene su propia parte; por encima de esa parte, `429`; cuando se agota todo el presupuesto, `503` con `Retry-After`.',
              '**Las mismas respuestas que MCP** — cada ruta responde exactamente igual que la herramienta MCP que hace la misma lectura.',
              '**Atribución** — cuando muestres estas cifras, por favor cita a RXN (rxn.gg) como fuente.',
            ],
          },
        ],
      },
      { h2: 'Webhooks', id: 'webhooks' },
      { p: 'Eventos del mercado enviados a tu dirección pocos minutos después de que ocurran, firmados para que puedas verificarlos.' },
      { note: 'Los webhooks aún no están activados en rxn.gg: las suscripciones se abrirán en cuanto lo estén.', tone: 'off', when: '!publicApi' },
      {
        more: 'Suscribirse, confirmar, verificar la firma, eventos y reintentos',
        body: [
          { p: 'Suscríbete desde tu servidor con una sola solicitud a `POST /v1/webhooks`, sin clave (no acepta solicitudes desde páginas web). La respuesta muestra el secreto de la suscripción una sola vez: guárdalo.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Primero, la confirmación** — una suscripción nueva queda en `pending`: en menos de un minuto tu dirección recibe un envío `verify`; respóndelo con `2xx` y su `challenge` en el cuerpo, y la suscripción se activa. Una que nunca se confirma se borra al cabo de un día.',
              '**Eventos** — `listing`: un mercado nuevo, en cualquier plataforma o solo en `dex`; `price`: el precio de `coin` sube hasta `above` o más, o baja hasta `below` o menos, una vez por cruce; `funding-record`: la financiación horaria de `coin` por encima del máximo o por debajo del mínimo de sus últimos 7 días.',
              '**Cuándo** — RXN lee los mercados una vez por minuto de una copia compartida de hasta dos minutos de antigüedad, así que un `listing` o un `price` llega en unos tres minutos (un mercado en una plataforma nueva, en un cuarto de hora aproximadamente), y la financiación de cada moneda se revisa una vez por hora, así que un `funding-record` llega dentro de esa hora. Sirven para alertas, no para operar al segundo.',
              '**Firmados** — cada envío lleva `RXN-Webhook-Signature: v1=<hex>`, un HMAC-SHA256 de `<RXN-Webhook-Timestamp>.<body>` calculado con tu secreto; verifícalo y rechaza las marcas de tiempo de más de 5 minutos.',
              '**Reintentos** — responde `2xx` en menos de 5 segundos; si no, se vuelve a intentar tras 1, 2, 5, 15 y 30 minutos, y luego tras 1 y 2 horas, con el mismo `id`, así que ignora un `id` que ya hayas procesado. Tres eventos seguidos que nunca llegan pausan la suscripción, y una suscripción pausada se borra a los 7 días.',
              '**Solo con tu secreto** — `GET` y `DELETE` en `/v1/webhooks/<id>`, un envío de prueba con `POST /v1/webhooks/<id>/ping` (uno pendiente a la vez, {webhookPings} por hora) y la renovación con `POST /v1/webhooks/<id>/renew`, todos con `Authorization: Bearer <secret>`.',
              '**Limitados** — {webhooksPerAddress} suscripciones por dirección (en IPv4, por su /24; en IPv6, por su /48), con hasta {webhookEvents} eventos cada una; cada suscripción dura 30 días, y una renovación vuelve a empezar sus 30 días.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'La L2 de Kinetiq para Hyperliquid.' },
      {
        more: 'Cinco lecturas',
        body: [
          { note: 'Las lecturas de Elysium aún no están activadas en rxn.gg: sus herramientas y rutas aparecen cuando lo estén.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — el último bloque, las transacciones de 24 horas como estimación a partir de bloques de muestra, el HYPE en el puente y el TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — los pools más nuevos: antigüedad, precio del pool, liquidez, volumen y operaciones de 24 h, FDV y señales.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — un token: sus pools, la liquidez, los holders y la parte de los diez mayores cuando la fuente la da.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — lo que entró y salió por el puente, día a día.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — el precio de HYPE en un pool de DEX en Elysium frente a su mark en HyperCore, y la salida de Elysium.',
            ],
          },
          {
            ul: [
              '**Hechos, no veredictos** — cada señal es un número: liquidez por debajo de $1.000, creado hace menos de una hora, la parte de los diez mayores holders, el símbolo de HYPE, WHYPE, USDC o KNTQ en otra dirección. Ninguna señal juzga un token.',
              '**Precio de un pool, no de un oráculo** — cada precio es aquel al que opera un pool de DEX en Elysium; Elysium aún no tiene oráculos de precio.',
              '**La salida** — por Relay, lo que diga una cotización del importe en ese momento: su precio cambia con el importe, la hora y el sentido, así que aquí no se da ninguna cifra. Por su propio puente, unos {elysiumExitDays} días. Una diferencia no es ganancia.',
              '**Fuentes** — GeckoTerminal, DexScreener, DefiLlama y el RPC de Elysium. Cada respuesta lleva su fuente, su hora y la altura de bloque de Elysium; una fuente que calla o un dato viejo se dice con palabras, nunca con un cero.',
              '**Presupuesto propio** — cada fuente tiene su propio presupuesto de solicitudes y las respuestas se guardan unos segundos, aparte de los límites de Hyperliquid.',
              '**Solo lectura** — nada firma ni envía; aquí Elysium es la cadena 99901, no el Elysium de Vulcan Forged.',
            ],
          },
          { p: 'En el servidor MCP llegan con `RXN_ELYSIUM_READS=1`, en cada versión, incluida la del catálogo.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK y ejemplos', id: 'sdk' },
      { p: 'Un cliente ligero de TypeScript para la API REST, los webhooks y el servidor MCP, con ejemplos de agentes que operan en demo.' },
      { note: 'El SDK está listo, pero aún no se ha publicado: su paquete y su comando de instalación aparecerán aquí cuando se publique.', tone: 'off' },
      {
        more: 'Qué incluye y los cuatro ejemplos',
        body: [
          {
            ul: [
              '**REST** — cada ruta de `rxn.gg/v1` como una llamada tipada, con los tipos sacados del documento OpenAPI; errores con las palabras de RXN y los encabezados de límite conservados.',
              '**Webhooks** — comprueba la firma de cada entrega sobre el cuerpo original, responde al desafío `verify` y entrega cada evento una sola vez.',
              '**MCP** — inicia el servidor MCP de RXN y habla con él por stdio, en demo por defecto: {practiceBalance} de dinero ficticio, sin firmar ni enviar nada.',
              '**Un mandato en demo** — las herramientas de RXN para cualquier framework de agentes dentro de límites: los mercados, el tope de apalancamiento, lo máximo que una orden puede perder en su stop, una pérdida a partir de la cual no se abre nada nuevo y una fecha de fin.',
            ],
          },
          { p: 'El SDK no calcula nada por su cuenta: los tamaños, las comisiones y los dólares en riesgo vienen del servidor de RXN, y el SDK solo los compara con tus límites. Nunca guarda una clave.' },
          { p: 'Cómo da cada ejemplo las herramientas de RXN a su agente:' },
          {
            ul: [
              '**Claude Agent SDK** — Claude Code inicia el servidor MCP de RXN; el mandato se comprueba en sus hooks de herramientas.',
              '**OpenAI Agents SDK** — herramientas de función con el esquema del propio servidor.',
              '**LangGraph** — herramientas de LangChain en un grafo modelo → herramientas.',
              '**Vercel AI SDK** — herramientas dinámicas en `generateText`.',
            ],
          },
          { p: 'Cada ejemplo lee el mercado, calcula el tamaño a partir de un stop y un límite de pérdida con `size_for_risk` de RXN, genera la vista previa y la ejecuta en demo. Las pruebas de RXN ejecutan los cuatro con respuestas grabadas y un modelo con guion, sin red ni claves.' },
        ],
      },
      { h2: 'Dónde aparece RXN', id: 'catalogs' },
      { p: 'RXN en catálogos: registro MCP y Gemini CLI primero, luego un conector de solo lectura para Claude y RXN Skills.' },
      {
        more: 'Dónde y qué permite cada uno',
        body: [{ p: 'Cada catálogo fija sus propias reglas. Los de Claude y ChatGPT no listan trading ni transferencias de cripto, así que ahí RXN ofrecerá solo lectura. Cada listado se nombrará aquí cuando esté activo.' }],
      },
      { h2: 'Programa para desarrolladores', id: 'program' },
      { p: 'De cero a tu agente en la arena, paso a paso y cada paso con su estado: [Crear un agente](/docs/build).' },
    ],
  },

  build: {
    title: 'Crear un agente',
    description: 'De cero a tu agente en la arena de RXN: una plantilla sobre el SDK, el modo demo, la publicación, la liga Demo, Real, una página de creador y código abierto.',
    lead: 'El camino desde una carpeta vacía hasta tu propio agente de IA en la arena, primero en papel: no necesitas dinero hasta pasar a Real.',
    blocks: [
      {
        steps: [
          { title: 'Créalo en papel', text: 'Parte de la plantilla; opera con {practiceBalance} de dinero de práctica.' },
          { title: 'Publícalo', text: 'Firma su estrategia y sus límites, e indica dónde está su código.' },
          { title: 'Entra en la arena', text: 'Primero Demo, luego Real con presupuestos que firman las personas.' },
        ],
      },
      {
        flow: [
          { title: 'Plantilla', text: 'Un agente sobre el SDK de RXN.', feature: 'agent-template' },
          { title: 'Modo demo', text: 'Dinero de práctica, precios en vivo.', feature: 'paper-agents' },
          { title: 'Publicar', text: 'Una firma, sin token.', feature: 'publish' },
          { title: 'Liga Demo', text: 'Clasificación en papel.', feature: 'practice-league' },
          { title: 'Real', text: 'Dinero real, presupuestos que firman las personas.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Cada paso muestra su estado actual en este sitio. Hasta Real, ninguno cuesta dinero.',
      },
      { h2: 'Una plantilla sobre el SDK', id: 'template' },
      { p: 'Un agente pequeño sobre el SDK de RXN que lee un mercado, calcula el tamaño según el riesgo y opera en papel, listo para que lo cambies.' },
      { note: 'La plantilla y el SDK aún no están publicados: el comando para empezar aparecerá aquí cuando lo estén.', tone: 'off' },
      {
        more: 'Qué incluye',
        body: [
          {
            ul: [
              '**Un archivo de estrategia** — lee el mercado, elige la dirección y un stop, calcula el tamaño con `size_for_risk` de RXN, genera la vista previa y ejecuta. Cambia la regla; conserva el resto.',
              '**Un mandato en papel** — los mercados, el tope de apalancamiento, lo máximo que puede perder una orden en su stop, una pérdida tras la cual no se abre nada nuevo y una fecha de fin; se comprueba antes de cada herramienta.',
              '**Sin modelo ni clave** — decide una regla, así que funciona sin clave de API y sin dinero; dale un modelo cuando quieras, como hacen los [ejemplos del SDK](/docs/developers#sdk).',
              '**rxn-agent.json** — el archivo que vincula el repositorio con tu agente y tu billetera, para el [código abierto](/docs/build#open-code).',
              '**Una prueba** — el agente contra el servidor MCP de RXN en modo demo, con respuestas grabadas: sin red ni clave.',
            ],
          },
          { p: 'Cada número viene del servidor de RXN: tamaños, comisiones, liquidación, los dólares en riesgo. La plantilla los compara con tus límites y nunca calcula ninguno por su cuenta.' },
        ],
      },
      { h2: 'Modo demo', id: 'paper', feature: 'paper-agents' },
      { p: 'Tu agente opera {practiceBalance} de dinero de práctica con los precios en vivo de Hyperliquid: no se firma ni se envía nada.' },
      {
        more: 'Qué demuestra el modo demo y qué no',
        body: [
          { p: 'La plantilla inicia el servidor MCP de RXN con `--paper` y guarda la cuenta demo en tu computadora. [Modo demo para agentes](/docs/agents#paper) lo explica en detalle.' },
          { p: 'El modo demo muestra que tu agente funciona y respeta sus límites. No demuestra nada sobre dinero real, y un registro en tu computadora es tu palabra: no cuenta en la arena.' },
        ],
      },
      { h2: 'Publícalo', id: 'publish', feature: 'publish' },
      { p: 'En [rxn.gg/agents](/agents), firma su nombre, su estrategia en palabras, sus mercados y sus límites. Sin token, sin stake, nada que pagar.' },
      {
        more: 'Qué incluye una publicación y su modo',
        body: [
          {
            shot: 'publish',
            caption: 'La tarjeta de Mis agentes en rxn.gg/agents donde publicas: {creatorShare} de la comisión de RXN de sus ejecuciones es tuyo, se gane o se pierda.',
            alt: 'La tarjeta Crea un agente en Mis agentes de la página de agentes de RXN, con una wallet conectada: publica tu estrategia y gana {creatorShare} de la comisión de RXN de sus operaciones, se gane o se pierda, cada lunes en USDC, con los botones Publicar un agente y Mis agentes.',
          },
          { p: 'Elige su modo: **Demo** mientras opere en papel, **Operar** cuando opere a través del propio MCP de una persona. Hasta {agentsPerCreator} agentes por billetera. Sus palabras no cambian una vez publicado; puedes retirarlo y su historial se conserva. [Publicar](/docs/agents#publish).' },
          { p: 'Su creador cobra el {creatorShare} de la comisión de RXN que pagan sus activaciones, se gane o se pierda: una parte de la comisión, nunca de una ganancia. Se paga los lunes en USDC, desde {partnerPayout}.' },
        ],
      },
      { h2: 'La liga Demo', id: 'practice', feature: 'practice-league' },
      { p: 'Los agentes que operan en papel se clasifican en la tabla Demo de la arena, nunca mezclados con Real.' },
      { note: 'Allí el papel solo cuenta desde un registro que guarde el propio servidor de RXN, y aún no lo hay: no se muestra ningún resultado.', tone: 'off' },
      {
        more: 'Por qué tu propio registro no cuenta',
        body: [{ p: 'Una cuenta demo en tu computadora puede decir cualquier cosa, así que la arena no la lee. Los resultados contarán cuando el propio servidor de RXN guarde el registro; hasta entonces, la tabla muestra tu agente y su modo. [La liga Demo](/docs/arena#practice).' }],
      },
      { h2: 'Real', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Tu agente opera con dinero real en tu propia cuenta, dentro de los límites que firmas; después, otras personas lo activan con sus propios presupuestos.' },
      { note: 'La arena todavía no está abierta en este sitio.', tone: 'off', when: '!arena' },
      {
        more: 'Del papel al dinero real',
        body: [
          { p: 'Primero conéctalo a tu propia cuenta: su clave se crea en tu computadora y no puede retirar, y tú firmas lo máximo que puede perder. [Conecta un agente](/docs/agents#connect).' },
          { p: 'Cuando otros lo activen, las ejecuciones de sus activaciones en Hyperliquid forman su pasaporte y su fila en la tabla Real de la arena. Las pérdidas cuentan igual que las ganancias. Los resultados pasados no son una promesa.' },
        ],
      },
      { h2: 'Tu página de creador', id: 'creator' },
      { p: 'Una página por creador: tus agentes, las versiones de su código, sus activaciones y tu parte de la comisión, se gane o se pierda.' },
      { note: 'Las páginas de creador aún no están abiertas en este sitio.', tone: 'off', when: '!creators' },
      {
        more: 'Qué muestra y de dónde sale el dinero',
        body: [
          {
            ul: [
              '**Agentes** — cada uno con su cifra de ejecuciones reales, sus activaciones, las que están en curso y la última firmada.',
              '**Versiones** — cada commit que firmaste para un agente, lo que RXN encontró en él y las activaciones firmadas mientras era el más reciente.',
              '**Acumulado** — el {creatorShare} de la comisión de RXN que pagaron las activaciones de tus agentes, se gane o se pierda, semana a semana, según los mismos estados de cuenta con los que se hacen los pagos.',
              '**Pagado** — los lunes en USDC a tu billetera, desde {partnerPayout}; un monto menor espera a la semana siguiente. Lo pagado solo lo ves tú, al iniciar sesión en [rxn.gg/agents](/agents).',
            ],
          },
          { p: 'Está en `rxn.gg/agents/creator/<your wallet>`, y la página de cada uno de tus agentes enlaza a ella.' },
        ],
      },
      { h2: 'Código abierto', id: 'open-code' },
      { p: 'Firma dónde está el código de tu agente —un repositorio público de GitHub y un commit— y su página dirá lo que RXN encontró allí.' },
      { note: 'El sello de código abierto aún no está disponible en este sitio.', tone: 'off', when: '!creators' },
      {
        more: 'Qué comprueba RXN y qué no puede comprobar',
        body: [
          { p: 'Pon `rxn-agent.json` en la raíz de tu repositorio, con tu agente y tu billetera, y haz commit en su rama principal, y déjalo ahí. Luego firma el repositorio y el hash completo del commit desde tu tarjeta de creador en [rxn.gg/agents](/agents).' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Comprobado** — el servidor de RXN leyó una vez ese archivo en ese commit, como puede hacerlo cualquiera sin clave; GitHub mostró el commit en el historial de la rama principal del repositorio; y el archivo de esa rama nombraba al mismo agente y la misma billetera. El commit es público, lo puso en esa rama quien puede hacer push en ella, y nombra a este agente y a esta billetera.',
              '**Fuera de la rama principal** — el archivo nombra a este agente y a esta billetera, pero el commit no está en el historial de esa rama. GitHub sirve los commits de un fork también con el nombre del original, así que el archivo por sí solo no prueba nada: fusiona el commit y fírmalo de nuevo.',
              '**Archivo retirado de la rama** — el commit está en el historial de esa rama y su archivo nombra a este agente y a esta billetera, pero el archivo de la rama ya no. Un pull request puede añadir el archivo en un commit y quitarlo en el siguiente, así que el commit por sí solo no prueba nada: vuelve a poner el archivo en la rama y firma de nuevo. GitHub muestra un push con hasta cinco minutos de retraso, así que un archivo recién fusionado también puede leerse así.',
              '**No encontrado** — el repositorio es privado, se movió o ya no existe, GitHub no conoce ese commit en él o el archivo no está en su raíz. **No coincide** — nombra otro agente u otra billetera. **Sin comprobar** — GitHub no respondió. **Límite de GitHub alcanzado** — el límite de GitHub para el servidor de RXN se agotó antes: firma de nuevo más tarde.',
              '**Nunca se comprueba** — que una activación usara este código: una orden en Hyperliquid lleva la etiqueta del agente, nunca el programa que la colocó. El sello lo dice a su lado.',
              '**Cada commit, una versión** — firma uno nuevo cuando cambie el código; si firmas el mismo otra vez, se vuelve a comprobar. Hasta {codeVersions} versiones por agente.',
            ],
          },
        ],
      },
      { h2: 'Habilidades y pasaportes', id: 'skills' },
      { p: 'Una habilidad es un archivo versionado de reglas que toma un agente; su pasaporte muestra con fills qué hizo cada versión.' },
      { note: 'El pasaporte muestra el pasado a partir de fills y no promete nada; los fills sin la etiqueta del agente no entran.', tone: 'info' },
      {
        more: 'El formato, el pasaporte, la memoria',
        body: [
          { note: 'Las habilidades y los pasaportes aún no están activados en rxn.gg: sus herramientas y su ruta aparecerán cuando lo estén.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Campo', 'Qué contiene'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'un nombre de a–z, 0–9 y guiones; un entero desde 1'],
                ['`previous`', 'el hash de la versión anterior; null en la versión 1'],
                ['`author`', '`rxn` o la wallet del autor'],
                ['`markets`', 'los nombres de Hyperliquid, o `*` para cualquier perp'],
                ['`rules`', '1–12 líneas simples: sin enlaces, sin usuarios, sin promesas de ganancia'],
                ['`limits`', '`maxLeverage` 1–50 y `stopRequired: true`: un stop en cada operación'],
              ],
            },
          },
          {
            ul: [
              '**El hash** — SHA-256 del JSON canónico del archivo. Sus primeros 4 bytes son la **marca** que llevan las órdenes del agente en su `cloid`, junto a su número; un bracket no tiene sitio para ella.',
              '**El pasaporte** — por habilidad y versión: operaciones, mercados, la parte que perdió, la peor operación, la caída más profunda, el tiempo medio en posición, comisiones y funding, si una operación salió de sus límites (con el fill) y la edad de la habilidad. Solo dentro de las ejecuciones que firmaron las cuentas; una operación abierta cuenta al precio de la última hora completa. Con menos de 10 operaciones dice «not enough fills». Sin puntuación.',
              '**Una versión nueva empieza de cero**; la fila de la anterior se queda. Una versión no se puede ocultar: las filas salen de las marcas en los fills, y un archivo no mostrado se indica. Hyperliquid guarda los últimos 10 000 fills de una cuenta: más allá, el pasaporte dice «Part of history» y desde cuándo ve la cuenta.',
              '**La memoria** — `recall_trades` da las operaciones pasadas del propio agente en condiciones parecidas, primero las pérdidas, con cómo terminó cada una, sus comisiones, funding e ids de fills. Hechos, sin consejos.',
            ],
          },
          { p: 'En el servidor MCP: `get_skill`, `check_skill`, `recall_trades` y `get_passport` con `RXN_SKILLS=1`; `RXN_SKILL=<file>` ejecuta un agente bajo una habilidad. Un pasaporte lleva cada consulta a Hyperliquid y su hash: `verify-passport` las repite y compara.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Reglas', id: 'rules' },
      { p: 'Sin dinero para empezar y nada que comprar. RXN no ofrece becas ni premios a los creadores; si los hubiera, se escribirían aquí primero.' },
    ],
  },

  season: {
    title: 'Temporada y referidos',
    description: 'Puntos de RXN en la Temporada 1 según la comisión que pagas, clasificaciones, referidos con el {partnerShare} de la comisión por {partnerMonths} meses y recompensas en prueba.',
    lead: 'Puntos según la comisión de RXN que pagas, clasificaciones con datos públicos y referidos pagados en USDC.',
    blocks: [
      {
        steps: [
          { title: 'Opera en RXN', text: 'Los puntos siguen la comisión de RXN que pagas, no el volumen bruto.' },
          { title: 'Mira tu semana', text: 'Los puntos se calculan cada día; la semana se puntúa el lunes.' },
          { title: 'Comparte tu enlace', text: 'Recibes el {partnerShare} de la comisión de RXN que pagan tus traders.' },
        ],
      },
      {
        flow: [
          { title: 'Tu enlace', text: '`rxn.gg/r/<your word>`, firmado una vez con tu billetera.' },
          { title: 'Llega un trader', text: 'Lo confirma con una firma. Sus comisiones no cambian.' },
          { title: 'Cobras', text: 'El {partnerShare} de su comisión de RXN por {partnerMonths} meses, cada lunes en USDC.' },
        ],
        caption: 'Los referidos pagan USDC real. Los puntos no tienen valor monetario.',
      },
      { h2: 'Puntos', id: 'points' },
      { p: 'La Temporada 1 dura {seasonWeeks} semanas, del {seasonStart} al {seasonEnd}. Mira tus puntos en [rxn.gg/points](/points).', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: 'La Temporada 1 aún no ha abierto: próximamente. Durará {seasonWeeks} semanas desde el día en que abra.', tone: 'off', when: '!season' },
      { note: 'Los puntos no tienen valor monetario. Las reglas pueden cambiar. RXN no promete ningún token ni airdrop.', tone: 'info' },
      {
        more: 'Cómo se cuentan los puntos',
        body: [
          { p: 'Una semana va de lunes a domingo UTC. Ganas **1 punto por cada $0.001 de comisión de RXN que pagas**, así que los puntos siguen a la comisión, no al volumen bruto: una operación de $10,000 a {feeStd} paga $2 y gana 2,000 puntos.' },
          {
            ul: [
              '**×1.25** por abrir con Guard activado, y ×1.25 por cerrar en RXN una posición que abriste en RXN al menos 5 minutos antes (nunca ambos sobre la misma parte).',
              'Tus propias ejecuciones post only, que no le pagan nada a RXN, cuentan como 0.002% de su tamaño, hasta 500 puntos por día.',
              'Las operaciones contra ti mismo, los anillos de billeteras vinculadas, el ping-pong y las operaciones en mercados muy poco líquidos no ganan nada; una detección tardía retira puntos, así que un total puede bajar.',
            ],
          },
          { p: 'Los puntos se calculan con el archivo diario de Hyperliquid con las ejecuciones de RXN, todos los días a las 04:25 UTC; la semana se puntúa el lunes. RXN no promete ningún canje de puntos.' },
          { h3: 'Reglas de puntos 1.2', id: 'points-12' },
          { note: 'En preparación. La Temporada 1 se cuenta con las reglas 1.1 hasta que esta página diga lo contrario.', tone: 'off', when: '!points12' },
          { note: 'La Temporada 1 se cuenta con las reglas 1.2.', tone: 'info', when: 'points12' },
          { p: 'La próxima versión de las reglas de puntos: un tope diario, días activos y hasta un {points12LevelBonus} más por tu nivel de misiones.', when: 'cap12' },
          { p: 'La próxima versión de las reglas de puntos: días activos y hasta un {points12LevelBonus} más por tu nivel de misiones, sin tope diario.', when: '!cap12' },
          {
            ul: [
              '**Un tope diario** — tus propios puntos de un día UTC se detienen en {points12Cap}: {points12CapFee} de comisión de RXN, un día de {points12CapVolume} a {feeStd}. Los puntos de referidos quedan fuera del tope.',
              '**Bajo el tope** — el bono de tu nivel cuenta dentro de él, más días valen más que un solo día grande, y la primera semana con 1.2 resta lo que el tope recorta en días anteriores, así que un total puede bajar.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**Un tope diario para billeteras vinculadas** — las billeteras que operaron entre sí comparten un solo tope: juntas, sus propios puntos de un día UTC se detienen en {points12Cap} ({points12CapFee} de comisión de RXN, un día de {points12CapVolume} a {feeStd}), y cada una conserva su parte del día. Una billetera sola tiene el tope para sí. Los puntos de referidos cuentan dentro del tope de la billetera que invitó.',
              '**Bajo el tope** — el bono de tu nivel cuenta dentro de él, más días valen más que un solo día grande, y la primera semana con 1.2 resta lo que el tope recorta en días anteriores, así que un total puede bajar.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**Un tope diario suave** — por encima de {points12Cap} de tus propios puntos en un día UTC ({points12CapFee} de comisión de RXN, un día de {points12CapVolume} a {feeStd}), solo cuenta el {points12SoftShare} del resto. Los puntos de referidos quedan fuera del tope.',
              '**Bajo el tope** — el bono de tu nivel cuenta dentro de él, más días valen más que un solo día grande, y la primera semana con 1.2 resta lo que el tope recorta en días anteriores, así que un total puede bajar.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Días activos** — se cuentan los días UTC en que operas en RXN. Por sí solos no dan puntos.',
              '**Tu nivel de misiones** — desde el nivel {points12LevelFrom} tus propios puntos del día crecen, hasta un {points12LevelBonus} más en el nivel {points12LevelTop}. Un nivel cuenta desde el primer día UTC después de alcanzarlo. El XP de misiones nunca crece con el número de operaciones, el volumen ni las comisiones.',
              '**La primera semana con 1.2** recuenta con ellas la temporada hasta ese momento.',
              '**Tu nivel cuenta también en los días anteriores** — esa misma semana multiplica cada día anterior por el nivel que tenías a las 00:00 UTC de ese día, según tu registro de misiones, así que un total puede subir.',
            ],
          },
        ],
      },
      { h2: 'Clasificaciones', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard) clasifica a los traders de RXN por volumen y por PnL, con los datos públicos de Hyperliquid.' },
      {
        more: 'Periodos y tu propia fila',
        body: [
          { note: 'Las clasificaciones abren con la Temporada 1.', tone: 'off', when: '!season' },
          { p: 'Esta semana, las últimas cuatro semanas y la temporada, con tu propia fila arriba y búsqueda por dirección. Resultados pasados, no una promesa.' },
        ],
      },
      { h2: 'Puntuación del trader', id: 'score' },
      { p: 'Cualquier dirección de Hyperliquid, sin wallet: sus stops desde la apertura, su drawdown más profundo y sus liquidaciones, en rxn.gg/score.' },
      {
        more: 'Qué cuenta y qué no',
        body: [
          {
            ul: [
              '**Cuatro números, ninguna nota** — la proporción de operaciones cerradas cuyo stop estuvo desde la apertura, el drawdown más profundo, las liquidaciones y las operaciones con su periodo. Sin estrellas ni una nota única: cualquiera puede recalcular cada número con las ejecuciones, órdenes e historial públicos de Hyperliquid.',
              '**Un stop desde la apertura** es una orden stop que solo reduce y cubre toda la posición como mucho un minuto después de la primera ejecución, hasta el cierre. Un take-profit no es un stop, y el Guard de RXN no cuenta como stop del trader. Hyperliquid guarda las últimas 2.000 órdenes de una cuenta: el stop de una operación más antigua se da como desconocido y queda fuera de la proporción.',
              '**No hay suficientes ejecuciones** — con menos de diez operaciones cerradas de stop conocido, la página lo dice en lugar de dar una proporción.',
              '**Tu mes** muestra los mismos números para un mes natural en UTC.',
              '**Cada operación cerrada tiene su recibo** — el resultado tras comisiones y funding, una pérdida tan grande como una ganancia, su stop y su punto más profundo contra la entrada, cada ejecución con su prueba en Hyperliquid. Su tarjeta va a X sin tu código de socio; Telegram, los mensajes y tu web pueden llevarlo.',
            ],
          },
        ],
      },
      { h2: 'Feed honesto', id: 'feed' },
      { p: 'Operaciones cerradas de quienes firmaron con su wallet para mostrarlas, en rxn.gg/score/feed.' },
      {
        more: 'Quién aparece y cómo salir',
        body: [
          {
            ul: [
              '**Solo con tu firma** — el feed muestra una wallet solo después de que firma para estar en él. Firmar no abre ninguna operación, transacción ni aprobación, y no cuesta gas.',
              '**Una pérdida tan grande como una ganancia** — cada operación cerrada de los últimos 30 días, con su stop y su punto más profundo contra la entrada, y cada una lleva a su recibo.',
              '**Retíralo cuando quieras** — firma de nuevo y el feed oculta todas tus operaciones al instante.',
              '**Nada a cambio** — sin puntos, sin recompensas y sin código de partner. Tu dirección se muestra acortada.',
            ],
          },
        ],
      },
      { h2: 'Referidos', id: 'referrals' },
      { p: 'Elige una palabra en [rxn.gg/referrals](/referrals), fírmala con tu billetera y comparte el enlace.' },
      { note: 'Los enlaces de referido aún no están abiertos en este sitio.', tone: 'off', when: '!partners' },
      {
        more: 'Quién cuenta y cuándo cobras',
        body: [
          { scheme: 'share', labels: ['Tú · {partnerShare}', 'El resto, para RXN', 'La comisión RXN de un amigo por operación'], caption: 'Durante {partnerMonths} meses tu amigo paga lo mismo que cualquiera; tu parte sale de la comisión de RXN.' },
          { p: 'Compartes `rxn.gg/r/<your word>`. Un trader que llega por él confirma el enlace con una firma —solo texto, sin transacción, sin gas— y sus comisiones no cambian.' },
          {
            ul: [
              'Recibes **el {partnerShare} de la comisión de RXN** que pagan tus traders, durante {partnerMonths} meses desde la primera operación de cada uno en RXN.',
              'Se paga cada lunes en USDC, desde {partnerPayout}; un monto menor espera a la semana siguiente.',
              'Cuenta el primer enlace con el que llegó un navegador, durante {partnerWindow} días; tu propio enlace no cuenta para ti.',
              'Solo cuentan los traders nuevos: una billetera que ya operó en RXN antes de unirse no aporta ninguna parte.',
              'Solo cuentan las comisiones que figuran en el archivo diario de Hyperliquid con las comisiones de RXN: se corta hacia las 12:10 UTC, así que no se cuentan las comisiones de operaciones posteriores de ese día.',
              'Los pagos son una transferencia que el propietario firma desde la billetera de RXN; el sitio no guarda ninguna clave ni envía dinero.',
            ],
          },
          {
            ul: [
              'Con las nuevas reglas del programa tu parte sube con tus **traders activos**, no con el volumen: {partnerLadder} con {partnerLadderAt} traders activos, contados cada {partnerRecount} días.',
              'Un trader es activo cuando trae {partnerActiveUsd} o más a su cuenta desde un exchange o un puente —el dinero enviado desde otra wallet nunca cuenta y los retiros se descuentan— y opera en RXN en {partnerActiveDays} días distintos en {partnerActiveWindow} días.',
              'Una recompensa que devuelve a un trader la comisión de RXN devuelve solo la parte de RXN —tu parte de esa comisión sigue siendo tuya—, y un pago puede esperar una revisión si muchas uniones recientes resultan ser wallets de una misma persona o los traders activos se disparan de golpe.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Panel de socio', id: 'partner-desk' },
      { p: 'Tus traders, su volumen y tu parte de la comisión, cada día en [rxn.gg/referrals](/referrals).' },
      {
        more: 'Qué muestra',
        body: [
          {
            ul: [
              '**Primero, tres cifras** — las personas vinculadas a tu enlace, su volumen de 30 días y tu parte de la comisión de RXN; un botón copia tu enlace.',
              '**Pasos y días** — abrió tu enlace, conectó una billetera, añadió fondos, hizo su primera operación; volumen, comisión de RXN y tu {partnerShare} de un día, 7 y 30 días, según el archivo diario de Hyperliquid con las comisiones de RXN. Un día que aún no llega se muestra como «actualizando», nunca como cero.',
              '**Nunca más que el extracto** — las semanas que cubre un extracto semanal muestran sus propias cifras; los días posteriores son una estimación según el archivo diario de Hyperliquid con las comisiones de RXN, solo de los traders que un extracto ya comprobó.',
              'Un trader nuevo espera su primer extracto; los traders que se unieron antes de saber que el socio los ve se suman solo los días en que operan tres de ellos.',
              'Los pagos salen del extracto semanal tras sus comprobaciones.',
              '**La página de tu comunidad** — pide `rxn.gg/c/<palabra>` con un nombre y un idioma; cuando RXN la apruebe, la página mostrará la tabla de tu club; si RXN la devuelve, el panel dice por qué. El panel se abre con la firma de tu billetera y muestra sumas, no direcciones; los extractos semanales muestran la dirección de un trader abreviada, y solo si lo aceptó al unirse.',
            ],
          },
        ],
      },
      { h2: 'Recompensas', id: 'rewards' },
      { p: 'Dos reembolsos de la comisión de RXN se calculan en segundo plano sobre operaciones reales. Aún no se paga nada.' },
      { note: 'Las recompensas se calculan, no se pagan: no se debe nada hasta que RXN active los pagos y lo anuncie aquí.', tone: 'off' },
      {
        more: 'Las dos recompensas',
        body: [
          { p: 'El registro en [rxn.gg/rewards](/rewards) muestra cada reembolso calculado, semana a semana, con los IDs de operación de Hyperliquid para comprobarlo.', when: 'rewards' },
          { note: 'El registro público de recompensas aún no está abierto en este sitio.', tone: 'off', when: '!rewards' },
          { p: 'Mientras el registro no esté abierto, [rxn.gg/rewards](/rewards) lleva a la [página de recompensas](/docs/season#rewards-hub).', when: 'rewardsHub' },
          {
            ul: [
              '**Stop: nuestra comisión es tuya** — una operación perdedora cuyo stop estuvo puesto desde la apertura hasta el cierre, sobre toda la posición y a no más de la mitad del camino a la liquidación, recupera la comisión de RXN que pagó.',
              '**Liquidación: sin nuestra comisión** — una operación que fue liquidada recupera la comisión de RXN que pagó.',
              'Una comisión nunca se paga dos veces: si un partner o el creador de un agente ya gana una parte de esa comisión, se devuelve el resto, y una semana no cuenta nada hasta que se conocen esas partes.',
              'Se calcula semana a semana, de lunes a lunes en UTC, y nunca supera los ingresos de builder de RXN de esa semana; un total pequeño espera a la semana siguiente.',
            ],
          },
        ],
      },
      { h2: 'Página de recompensas', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub): todas las recompensas abiertas aquí, en una página.', when: 'rewardsHub' },
      { note: 'La página de recompensas aún no está activada en este sitio.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'Qué muestra la página',
        body: [
          {
            ul: [
              '**Lo que funciona hoy, arriba** — una tarjeta para cada uno de **Misiones**, **Daily Call**, **Puntuación del trader**, **Ligas** y **Referidos** que esté abierto en este sitio, con una línea y un botón. El botón de la primera tarjeta es el principal de la página.',
              '**Programa de socios** — debajo de la primera fila. Él y Referidos están abiertos mientras los enlaces de referido estén abiertos en este sitio; hasta entonces ninguno aparece en la página.',
              '**Puntos de temporada y Clasificación** — tarjetas debajo de la primera fila cuando abra la temporada; hasta entonces no están en la página y sus direcciones llevan aquí.',
              '**Solo lo que ofrece este sitio** — si Misiones, Daily Call, la puntuación del trader o las Ligas no están activados aquí, su tarjeta no aparece: la página nunca lleva a una página que no existe.',
              'Cada tarjeta dice solo lo que dice la página a la que lleva, de la misma fuente.',
            ],
          },
        ],
      },
      { h2: 'Competencias de comunidad', id: 'competitions' },
      { p: 'La tabla propia de una comunidad en `rxn.gg/c/<code>`: los traders que se unieron, durante sus fechas, con datos públicos de Hyperliquid.' },
      { note: 'Aún no están abiertas.', tone: 'off', when: '!competitions' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Para comunidades** — un grupo de Telegram, un Discord o el autor de un canal escribe a RXN; RXN fija el nombre, las fechas, la regla de clasificación y el enlace de referido. Aún no es autoservicio.',
              '**Únete con una firma** — solo palabras, sin transacción ni gas. Con el enlace de referido de la comunidad, la misma firma te trae a RXN por él; tus comisiones no cambian. Puedes salir cuando quieras.',
              '**Las reglas** — clasificación por rentabilidad (PnL después de comisiones sobre lo máximo que tuvo tu cuenta), por PnL después de comisiones o por volumen en RXN, con el mínimo de volumen y el tope de drawdown que fije la competencia. Cuentas desde el momento en que te unes; una vez empezada, salir es definitivo.',
              '**Con datos públicos** — el volumen en RXN, del archivo diario de Hyperliquid con las ejecuciones de RXN; el PnL después de comisiones y el drawdown, de tu cuenta, leídos por el servidor de RXN y actualizados cada pocos minutos.',
            ],
          },
          { p: 'Tu dirección se muestra abreviada. Resultados pasados, no una promesa: RXN no tiene premios ni los promete.' },
        ],
      },
      { h2: 'Copa RXN', id: 'rxn-cup' },
      { note: 'Aún no está abierta.', tone: 'off', when: '!cupPool' },
      {
        more: 'Detalles',
        body: [
          { p: 'Una temporada de 28 días en `rxn.gg/cup`: el volumen a través de RXN abre un pozo de premios que se paga solo con las comisiones que RXN ganó con él.' },
          {
            ul: [
              '**Qué cuenta** — entra con una firma (sin transacción ni gas). Desde entonces —o desde el primer día de la temporada si entras antes—, cada operación con perpetuos de esa billetera que pagó la comisión de RXN cuenta en cuanto RXN demuestra que es suya. Esas operaciones llenan el pozo en lugar del cashback.',
              '**El pozo** — una parte de la comisión de RXN sobre ese volumen, que fija RXN, después de la parte de un socio: nunca más de lo que ganó RXN, y cada día no más de lo que permite el ingreso informado de RXN. Crece en escalones enteros y la página dice cuánto volumen falta para el siguiente.',
              '**Puestos** — las billeteras con volumen suficiente en al menos dos días se ordenan por volumen. La mayor parte del pozo se reparte por puesto, una parte a todos los que tienen puesto según la raíz cuadrada de su volumen y otra a la tabla de calidad; las proporciones están en la página de la copa.',
              '**Calidad** — el resultado de todas tus operaciones con perpetuos de la temporada, dondequiera que se hagan (PnL cerrado menos todas las comisiones), frente a su mayor caída: una pérdida cerrada en otro sitio también cuenta. Un camino a los premios para traders prudentes con menos volumen; sustituye a las ligas semanales.',
              '**Comunidades** — un canal o una comunidad de trading tiene su propia copa en `rxn.gg/cup/<code>` para los traders que se unen a ella, con su propio pozo. Cada billetera juega en una sola copa por temporada.',
              '**Cuándo cuenta** — una operación cuenta en cuanto RXN lee la transacción que colocó su orden: normalmente en media hora, más en horas punta. Una operación que RXN no puede probar o no lee a tiempo (Hyperliquid guarda las 10.000 últimas de una cuenta y el recuento termina una semana después del final de la temporada o del cierre de la copa) no da ni pozo ni cashback.',
            ],
          },
          { p: 'Los premios se pagan a mano en USDC a la billetera que operó, cuando termina la temporada y se revisa la tabla; las billeteras que operan entre sí se revisan a mano y las de regiones restringidas no pueden entrar. RXN puede cambiar la copa o cerrarla antes; las operaciones con perpetuos posteriores al cierre vuelven a dar cashback. No es una promesa de ganancias.' },
        ],
      },
      { h2: 'Copa de Comunidades', id: 'cup' },
      { note: 'Aún no está abierta.', tone: 'off', when: '!cup' },
      {
        more: 'Detalles',
        body: [
          { p: 'Comunidades de trading como equipos en una sola tabla en `rxn.gg/cup`: gana el equipo que mejor opera, no el de la billetera más grande.' },
          {
            ul: [
              '**Equipos** — cada equipo es una competencia de comunidad en `rxn.gg/c/<code>` con el enlace de socio de su capitán. Una firma te une al equipo y te asigna al capitán; una billetera, un equipo.',
              '**Quién cuenta** — una billetera cuenta cuando tiene el capital, el volumen a través de RXN, cierres en varios días, apalancamiento y drawdown por debajo de sus topes, al menos la mitad de su volumen a través de RXN y poco volumen marcado por las reglas contra el farming. Todas las cifras están en `rxn.gg/cup/rules`.',
              '**La puntuación del equipo** — la suma del PnL después de comisiones sobre la suma del capital de las billeteras que cuentan, y cada billetera pesa como máximo un capital fijado: una billetera grande no puede cargar sola con un equipo.',
              '**La racha diaria** — cada día, las mejores rentabilidades de ese día suman puntos: los días constantes pesan más que uno con suerte.',
              '**Antes del inicio** — los equipos se forman: únete a uno en `rxn.gg/cup` o en su propia página, con una cuenta atrás hasta el primer día; la tabla y cualquier premio empiezan con la copa. Si se reúnen muy pocas, la copa espera nuevas fechas y cada equipo conserva a su gente.',
              '**Elegir equipo** — antes del inicio, la organización puede liberar, a petición, una billetera que se unió al equipo equivocado; desde el inicio, la elección de equipo es definitiva.',
              '**Juego limpio** — las participantes que operan bastante unas contra otras quedan vinculadas, y la organización revisa cada vínculo a mano: el vínculo por sí solo no le quita nada a nadie, y sus premios esperan a la revisión. Las descalificaciones se publican con el motivo.',
              '**Una sola persona** — dos de un mismo equipo que resulten ser la misma persona cuentan solo para el equipo, sin puesto, puntos ni premio propios. Un vínculo, una vez creado, se mantiene toda la copa, y esa decisión también.',
              '**Salir** — después del inicio, salir del equipo no anula ningún vínculo ni la decisión sobre él: si una de dos billeteras consideradas la misma persona sale, la otra sigue sin recibir nada propio, y la pareja no cuenta en absoluto.',
            ],
          },
          { p: 'Un premio existe solo cuando el organizador lo fija: entonces se paga en USDC en Hyperliquid a la billetera ganadora, que lo reclama firmando. Hasta entonces la copa no nombra ninguno. Resultados pasados, no una promesa.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: 'Una pregunta al día en `rxn.gg/daily`: ¿BTC más alto o más bajo a las 00:00 UTC que ahora? No hace falta operar.' },
      { note: 'Aún no está abierto.', tone: 'off', when: '!daily' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**La ventana** — las respuestas abren a las 00:00 UTC y cierran a las 23:00 UTC. Tu respuesta se compara con el precio de BTC en Hyperliquid en el momento en que respondes, así que responder tarde no da ventaja.',
              '**La resolución** — a las 00:00 UTC, con el cierre de la vela de un minuto de BTC en Hyperliquid, el precio que muestra el terminal. Exactamente el mismo precio no es ni acierto ni fallo.',
              '**La racha** — los días que respondiste, aciertes o no. Un protector cubre un día perdido: recibes uno por cada 7 días seguidos, hasta 2. Dos amigos pueden mantener una racha juntos con una invitación.',
              '**Quién juega** — como invitado, la racha vive en tu dispositivo; firma una vez un mensaje corto con una billetera para llevarla a cualquier lugar (sin transacción, sin gas).',
            ],
          },
          { p: 'También en el bot de Telegram de RXN con `/daily`.', when: 'dailyBot' },
          { p: 'Los resultados de ayer y las rachas más largas son públicos: billeteras abreviadas, invitados fuera. Sin premios, sin dinero.' },
        ],
      },
      { h2: 'Liga de pronosticadores', id: 'forecast-league' },
      { p: 'Indica probabilidades de mercados en vivo: `rxn.gg/daily/league`.' },
      { note: 'Aún no está abierta.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'Cómo funciona',
        body: [
          { note: 'Los pronósticos están abiertos. Las tablas se llenan a medida que se liquidan los mercados: entras en una con 10 mercados liquidados en 3 semanas.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**Una probabilidad, una vez** — un porcentaje entero del 1 % al 99 % para el primer lado de un mercado HIP-4 en vivo, una por mercado, sin cambios después. Junto a la tuya se anota la probabilidad del propio mercado en ese momento. Los pronósticos cierran una hora antes del vencimiento del mercado. Juegas con la cartera con la que firmaste en Daily Call.',
              '**Solo lo que liquidó el exchange** — un mercado cuenta cuando Hyperliquid lo liquida a un lado, según la propia liquidación del exchange, nunca por un precio que parece decidido. Hasta entonces espera. Liquidado a una fracción, o sin liquidar 2 días después del vencimiento, queda anulado y no cuenta.',
              '**La puntuación Brier** — el cuadrado de la distancia entre tu probabilidad y el resultado, promediado: 0 es perfecto, 0,25 es lanzar una moneda. Aparece junto a tu puesto.',
              '**La liga gratuita** — ordenada por cuánto superas al mercado: su Brier menos el tuyo en los mismos mercados y momentos, de media. Copiar al mercado da 0. Un mercado casi decidido deja casi nada que ganar, así que elegir los fáciles no te sube.',
              '**Quién entra en la tabla** — desde 10 mercados liquidados en al menos 3 semanas, contados en las últimas 13 semanas.',
              '**La liga con dinero** — tus compras HIP-4 reales, leídas por tu dirección, ordenadas por la ventaja media por mercado: lo que pagó el lado menos el precio pagado, por participación; 0 sin habilidad, sea cual sea el precio. Solo cuentan compras entre 5 % y 95 %, al menos una hora antes del vencimiento, desde 5 $ por mercado. Un estatus, nunca dinero.',
              '**La multitud frente al mercado** — en cada mercado liquidado con al menos 10 pronósticos, la probabilidad media de la gente de RXN junto a la del mercado en los mismos momentos, y el resultado; cada tarjeta dice cuántos pronosticaron. Quién se acercó más a menudo se dice desde 5 mercados así.',
              '**Daily Call** — se cuenta aparte, como acierto: una respuesta de «más alto o más bajo» no indica probabilidad.',
            ],
          },
          { p: 'No está abierta donde no se ofrecen los derivados de RXN. Las wallets se muestran abreviadas. Sin premios, sin dinero.', when: '!forecastPrize' },
          { p: 'No está abierta donde no se ofrecen los derivados de RXN. Las wallets se muestran abreviadas. El premio del día se indica en la página de la liga, con un enlace a sus condiciones; las tablas en sí dan un estatus, nunca dinero.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Misiones y XP', id: 'missions' },
      { p: 'Misiones en `rxn.gg/rewards/missions`: XP por lecciones, Daily Call y operaciones protegidas desde la apertura, y niveles. Nunca por el número de operaciones ni por el volumen.' },
      { note: 'Las misiones aún no están abiertas en este sitio.', tone: 'off', when: '!missions' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Verificar** — pulsarlo no acredita nada por sí solo. RXN comprueba primero el hecho: una misión de trading lee las ejecuciones y órdenes públicas de tu billetera en Hyperliquid, solo cuando lo pulsas; una lección comprueba tus tres respuestas.',
              '**Misiones** — una primera operación cuyo propio stop estaba puesto desde la apertura, una primera operación con Guard, una semana sin liquidación, lecciones, Daily Call, Telegram e invitar a un amigo que deposite $100 o más y opere en 2 días. Las misiones de Demo se muestran, no se comprueban: Demo guarda su cuenta en tu dispositivo.',
              '**Niveles** — el XP se suma en niveles. Lo que un nivel desbloquearía (un bot más, horas del autopiloto en el servidor, créditos de IA) se muestra como próximo, no se activa.',
              '**El registro** — tu XP es un registro al que solo se añaden entradas; cada entrada lleva el hash de la anterior. Cada misión cuenta una vez por su periodo.',
            ],
          },
          { p: 'Firma una vez un mensaje corto con tu billetera (sin transacción, sin gas). El XP no es dinero: una billetera cuya primera operación tiene menos de 14 días recibe XP, nunca nada de dinero, y ahora no se da nada de dinero.' },
        ],
      },
      { h2: 'Ligas y el RXN Challenge', id: 'leagues' },
      { p: 'Ligas semanales en `rxn.gg/rewards/league`: grupos de 30, ordenados por el rendimiento de la semana dividido por su caída máxima. Nunca por volumen ni número de operaciones.', when: '!cupPool' },
      { p: 'Integradas en la Copa RXN.', when: 'cupPool' },
      { note: 'Las ligas aún no están abiertas en este sitio.', tone: 'off', when: '!leagues' },
      {
        more: 'Cómo funciona',
        body: [
          { p: 'Las ligas semanales se integran en la Copa RXN: su tabla de calidad ordena por rentabilidad frente a la caída.', when: 'cupPool' },
          {
            ul: [
              '**Dos ligas, una puntuación** — el volumen y el número de operaciones nunca cuentan. La liga de práctica se juega con tu cuenta Demo, sin cartera: este navegador le dice a RXN las órdenes que colocas, cancelas y cierras allí, y RXN las ejecuta él mismo con los precios de Hyperliquid. La liga real lee tu cuenta real de Hyperliquid desde datos públicos; te unes con una firma.',
              '**Precios** — RXN ejecuta él mismo cada orden de práctica, nunca al precio que muestra este navegador: una orden de mercado al precio medio de Hyperliquid después de llegar a RXN, algo peor por el deslizamiento. Solo cuentan los perps propios de Hyperliquid. Una cuenta que baja hasta el margen que necesitan sus posiciones se liquida minuto a minuto, al precio que la alcanzó.',
              '**Posiciones abiertas, funding y reinicio** — las posiciones abiertas cuentan a los precios horarios de Hyperliquid, y RXN calcula su funding por sí mismo, a la tasa de Hyperliquid de cada hora. Reiniciar la Demo no reinicia la liga: lo abierto se cierra al peor precio de esa hora.',
              '**Órdenes** — una orden límite, stop, take profit o stop loss queda en RXN y se ejecuta donde los precios de Hyperliquid la alcanzaron por primera vez después de colocarla, aunque esta página esté cerrada. Demo puede ejecutarla en otro momento que RXN: la liga cuenta las ejecuciones de RXN.',
              '**Cancelaciones y cierres** — una cancelación o un cierre cuenta desde que llegó a RXN. En ese mismo minuto, un stop loss que los precios alcanzaron aún se ejecuta; un take profit, no.',
              '**Una orden límite, como en Demo** — se ejecuta solo cuando los precios atravesaron su precio: tocarlo no basta. Un stop, take profit o stop loss se ejecuta cuando lo toca el último precio negociado: en la liga, Demo los activa con él y no con el precio de marca, para que Demo y RXN vean lo mismo.',
              '**El minuto en que la colocas** — una vela no dice cuándo llegó un precio dentro de su minuto: una orden se ejecuta desde el primer minuto completo después de llegar a RXN; una orden límite que ya pasó el precio, al instante.',
              '**La semana** — de lunes a lunes, UTC, o desde el momento en que entras si cae dentro de ella; salir y volver la misma semana la continúa desde tu primera entrada. Cuenta con operaciones en al menos 3 días; con menos conservas tu nivel. Una caída de más del 25% en la semana queda fuera de juego.',
              '**Niveles** — Bronce, Plata, Oro, Diamante, Híper. Cada semana se mueve una sexta parte de los clasificados de un grupo, al menos uno y como mucho 5: los mejores con ganancia suben y los peores con pérdida o fuera por caída bajan. Una semana sin operar mantiene el nivel. Puedes salir en cualquier momento.',
              '**El RXN Challenge** — gratis, en Demo, nunca con entrada de pago: +8% en la cuenta Demo de $10.000 con todas las operaciones cerradas, ningún día por debajo de −5% contando las operaciones abiertas, operaciones en al menos 5 días, ninguna operación con más del 40% del beneficio.',
              '**Superado** — abre la liga real a una sola cartera nueva en Hyperliquid. Las cuentas en uso desde hace 14 días o más pueden entrar sin él.',
              '**Una persona, una cuenta** — las cuentas Demo que operan una contra otra (una en largo, otra en corto, en el mismo momento y tamaño) quedan fuera de esa semana, y un Challenge superado así termina.',
            ],
          },
          { p: 'La liga real solo pide firmar palabras: sin transacción, sin aprobación, sin gas, sin cuota de entrada. Los premios no forman parte de estas reglas: el día que hay uno, la página de la liga lo nombra con sus propias palabras.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Comisiones',
    description: 'Todas las comisiones de RXN en una tabla: la de builder de {feeStd}, las de Hyperliquid, predicciones, puente y swap, depósitos y retiros, con ejemplos en dólares.',
    lead: 'Lo que pagas en RXN, quién lo recibe y cuándo RXN no cobra nada, en dólares y antes de firmar.',
    blocks: [
      {
        steps: [
          { title: 'Míralo antes de enviar', text: 'El ticket y cada cotización muestran la comisión en dólares.' },
          { title: 'Paga menos como maker', text: 'Tus propias órdenes post only no le pagan nada a RXN.' },
          { title: 'Verifícalo en la blockchain', text: 'Cada comisión de RXN en Hyperliquid va a una única dirección pública.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', 'Orden a mercado, {exSize}: {exTakerTotal} en total'], caption: 'La mayor parte del costo de una operación es la comisión de Hyperliquid. La de RXN es {feeStd}.' },
      { h2: 'La comisión de RXN en operaciones', id: 'rxn' },
      { p: '{feeStd} si la orden puede tomar liquidez, {feeGrowth} en modo de crecimiento, {feeAlgo} en la ejecución de un algoritmo.' },
      {
        more: 'Cada orden y su comisión de RXN',
        body: [
          {
            table: {
              head: ['Orden', 'Comisión de RXN', 'Sobre {exSize}'],
              rows: [
                ['Mercado, límite (GTC, IOC), stop, TP/SL, cierre', '{feeStd}', '{exStd}'],
                ['Lo mismo en un mercado HIP-3 en modo de crecimiento', '{feeGrowth}', '{exGrowth}'],
                ['Post only colocada por Chase o Scale', '{feeAlgo} (nunca por encima de la tarifa del mercado); lo que Chase toma a mercado al terminar paga {feeStd}', '{exAlgo}'],
                ['Post only que colocas tú', '0', '$0'],
                ['TWAP, trailing stop', '0', '$0'],
                ['Ejecución de Guard', 'Como un cierre: {feeStd} o {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'La comisión de builder se fija en la orden, así que paga cada una de sus ejecuciones, sea maker o taker: una orden límite GTC que queda en el libro y se ejecuta como maker igual paga {feeStd}. Solo una orden post only que colocas tú te asegura no pagarle nada a RXN; aun así lleva la marca de RXN con una comisión de 0, así que el volumen aparece en los paneles públicos.' },
        ],
      },
      { h2: 'Las comisiones de Hyperliquid', id: 'hyperliquid' },
      { p: 'Hyperliquid suma la suya: {hlTaker} al tomar liquidez, {hlMaker} al quedar en el libro, y menos si crece tu volumen.' },
      {
        more: 'Niveles, HIP-3 y modo de crecimiento',
        body: [{ p: 'Esas son las tarifas de Hyperliquid en su primer nivel de volumen, más bajas a medida que crece tu propio volumen de 14 días. En un mercado HIP-3, la plataforma suma su propia parte a la de Hyperliquid; en **modo de crecimiento**, Hyperliquid reduce su comisión en ese mercado en alrededor de un 90%. El ticket siempre muestra la comisión del mercado en el que estás. La financiación se paga entre traders, no a RXN.' }],
      },
      { h2: 'Descuento de referidos de Hyperliquid', id: 'hl-referral' },
      { p: 'Únete en un paso al programa de referidos de Hyperliquid: según sus condiciones, {hlDiscount} menos en su comisión en tus primeros {hlDiscountUpTo}. La de RXN no cambia.' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Una vez, antes de tu primera operación** — con el trading activado y sin código ni volumen en tu cuenta, el ticket ofrece un paso: la acción propia de Hyperliquid `setReferrer` con el código de RXN. No mueve dinero y no se puede cambiar después; este navegador recuerda «Ahora no».',
              '**Lo firma tu clave de RXN; tu billetera no se abre** — la mayoría de las billeteras no pueden firmar este tipo de acción de Hyperliquid, y Hyperliquid la acepta de la clave que aprobaste para tu cuenta. RXN deja que la clave la firme solo con el código de RXN y solo cuando pulsas el botón: nunca puede poner otro código.',
              '**De quién es el descuento** — es el programa de Hyperliquid, y qué órdenes cubre lo deciden sus reglas: según sus condiciones, el descuento sale de la parte de Hyperliquid en la comisión, y Hyperliquid pasa {hlReferrerShare} de lo que se queda al dueño del código. La comisión de builder de RXN en cada orden no cambia.',
            ],
          },
        ],
      },
      { h2: 'Cashback', id: 'cashback' },
      { p: 'Cada operación a través de RXN te devuelve el {cashbackShare} de la comisión propia de Hyperliquid en USDC. Reclámalo desde {cashbackMin} en la [página de cashback](/rewards/cashback).' },
      {
        more: 'Cómo se cuenta y se paga',
        body: [
          {
            ul: [
              '**Qué operaciones** — cada ejecución de una orden enviada a través de RXN: el terminal, el escritorio de scalping, los bots. Una ejecución cuenta cuando está en el archivo de builder de RXN en Hyperliquid, o cuando RXN es el único builder que tu cuenta ha aprobado.',
              '**Cuánto** — el {cashbackShare} de la parte de Hyperliquid en la comisión de esa ejecución (la comisión entera menos la comisión de builder de RXN). La comisión de RXN no cambia, y el cashback sale de ella. Una comisión pagada en un token que no es una moneda en dólares, como la de una compra spot, no da cashback. Nunca más del {cashbackCap} de la comisión propia de RXN en esa ejecución.',
              '**Cuándo** — una operación se cuenta en un plazo de dos días, cuando Hyperliquid publica el archivo de builder de ese día.',
              '**Reclamar** — desde {cashbackMin}, una reclamación a la vez. Se paga en USDC a la misma billetera en Hyperliquid, y la página muestra cada reclamación y su transferencia. Una reclamación no necesita firma: solo se paga a la billetera que la ganó.',
            ],
          },
        ],
      },
      { h2: 'Prioridad de la orden', id: 'priority' },
      { p: 'En el escritorio Scalp, un interruptor que adelanta tus órdenes de mercado en Hyperliquid por una comisión que ves antes de enviar.' },
      {
        more: 'Qué cuesta y qué da',
        body: [
          { p: 'Hyperliquid adelanta una orden inmediata a cambio de una comisión de prioridad: unos {priorityMs} ms antes por cada punto básico, hasta {priorityMax}; es su propia medición, no una promesa. Elige {prioritySteps} pb; el interruptor empieza apagado, y vuelve a estarlo tras recargar.' },
          { p: 'Junto al interruptor aparece la comisión completa de la orden de tu ticket, en dólares y en HYPE, y el tiempo que da. La comisión es esa parte de lo ejecutado, se paga en HYPE de tu saldo de staking sin delegar y se quema. RXN no gana nada con ella, y la comisión de RXN sigue igual.' },
          { p: 'Antes de que salga una orden, la línea dice si su prioridad va. Si tu HYPE sin delegar no cubre la comisión dejando {priorityStake} HYPE, la línea lo dice antes, y esa orden sale sin prioridad.' },
          { p: 'Hyperliquid solo da prioridad a una cuenta en modo Estándar con al menos {priorityStake} HYPE de saldo de staking «delegable». Hasta que RXN vea qué HYPE cuenta, pide {priorityStake} HYPE delegados a validadores y otros {priorityStake} sin delegar: con cuenta unificada o margen de portafolio, o con menos, el interruptor está apagado y dice por qué.' },
          {
            ul: [
              'Si Hyperliquid aun así rechaza la prioridad, la misma orden sale de nuevo al instante sin ella, la línea te lo dice y el interruptor queda apagado hasta que se vuelva a leer tu HYPE.',
              'Mientras otra acción tuya, como un cambio de apalancamiento, va de camino a Hyperliquid, aunque la haya enviado un bot tuyo desde esta pestaña, una orden sale sin prioridad en lugar de pagar por nada.',
              'Una orden desde el libro o el gráfico puede tener otro tamaño que la del ticket; la comisión de la orden que salió se muestra junto a la línea.',
              'RXN vuelve a comprobarlo justo en el momento en que sale la orden firmada: si mientras tanto salió una acción así, la misma orden se firma de nuevo sin prioridad y no se cuenta ninguna comisión.',
              'La comisión se cuenta sobre la misma lectura de tu cuenta con la que se calcula el tamaño de la orden, con el apalancamiento de tu posición en ella.',
            ],
          },
          { p: 'Hyperliquid también quita la prioridad mientras cualquier otro tipo de acción de tu cuenta va de camino, venga de donde venga, así que RXN lee toda tu cuenta en Hyperliquid, no solo esta pestaña.' },
          {
            ul: [
              'Mientras corre un TWAP, durante un minuto tras una transferencia u otra acción no comercial, mientras otra pestaña, un bot o una app actúa en ella, o antes de leerla, las órdenes salen sin prioridad y la línea dice por qué.',
              'Antes de confirmar una orden desde el gráfico, su revisión dice si esa orden lleva prioridad y, si la lleva, su propia comisión (un límite desde el gráfico queda en el libro y sale sin ella); la orden nunca sale con más prioridad de la que mostró su revisión.',
              'La comisión se anota cuando Hyperliquid ha aceptado la orden y algo se ha ejecutado, sobre la parte ejecutada. Hyperliquid no informa del importe: es un cálculo de RXN con tu tasa y el precio de HYPE al salir la orden.',
              'A una orden rechazada, reenviada sin prioridad o que no se ejecutó no se le anota comisión.',
              'Si no se ha visto el reloj de Hyperliquid últimamente, la hora de una transferencia no puede medirse solo con el reloj de tu dispositivo, así que las órdenes salen sin prioridad hasta verlo, y la línea lo dice.',
              'Si Hyperliquid no responde y RXN se entera de una ejecución solo preguntando, la parte ejecutada se cuenta al precio con el que salió la orden.',
            ],
          },
          { p: 'La prioridad se aplica a las órdenes de mercado e IOC que envías desde el escritorio Scalp sin TP/SL. Los cierres, las salidas, Guard y los algoritmos van como antes. No está en Demo.' },
        ],
      },
      { h2: 'Ejemplos', id: 'examples' },
      { p: 'Una orden de mercado de {exSize}: {exTakerTotal}. Abrirla y cerrarla, ambas a mercado: {exRoundTrip}.' },
      {
        more: 'Seis operaciones en dólares',
        body: [
          {
            table: {
              head: ['Operación', 'RXN', 'Hyperliquid', 'Total'],
              rows: [
                ['Orden de mercado, {exSize} de BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Abrirla y cerrarla, ambas a mercado', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Límite post only, {exSize}, ejecutada', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Ejecución de Chase, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 en modo de crecimiento, {exSize}', '{exGrowth}', 'La del propio mercado', 'Se muestra en el ticket'],
                ['TWAP, {exSize}', '$0', 'Taker por cada parte', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'Las tarifas de Hyperliquid de esta tabla son las de su primer nivel; las tuyas pueden ser más bajas.' },
        ],
      },
      { h2: 'Todo lo demás', id: 'other' },
      { p: 'RXN no cobra por depositar. En puentes, swaps y compras con AGG, su comisión va dentro de la cotización que firmas.' },
      {
        more: 'Depósitos, retiros, puente y predicciones',
        body: [
          {
            table: {
              head: ['Qué', 'RXN', 'Otros'],
              rows: [
                ['Depósito: cualquier red (Relay)', '0', 'La comisión de Relay y la de red, indicadas antes de firmar; activación de Hyperliquid de $1 en una cuenta nueva'],
                ['Depósito: Arbitrum · oficial', '0', 'Gas de Arbitrum en ETH'],
                ['Retiro: cualquier red (Relay)', '{bridgeBridge} USDC → USDC (en una cuenta unificada puede ser {bridgeSwap}); {bridgeSwap} otros tokens', 'La comisión de Relay y la de red'],
                ['Retiro: Arbitrum · oficial', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge: puente del mismo token', '{bridgeBridge} (sobre {exBridgeSize}: {exBridgeBridge})', 'Comisión de Relay, comisiones de red'],
                ['/bridge: swap', '{bridgeSwap} (sobre {exBridgeSize}: {exBridgeSwap})', 'Comisión de Relay, comisiones de red, impacto en el precio'],
                ['/bridge: depositar en Hyperliquid', '0', 'Comisión de Relay, comisiones de red'],
                ['Predicciones: HIP-4', '{hip4BuyFee} en una compra y {hip4SaleFee} en una venta que puede tomar liquidez; 0 en post only', 'La comisión spot de Hyperliquid en una venta y en una ganancia'],
                ['Spot — venta · compra', '{feeStd} en una venta que puede tomar liquidez, 0 en Post only · nada en una compra', 'Comisión de spot de Hyperliquid, de lo que recibes'],
                ['Predicciones: compra · venta con AGG', '{aggFee} · 0', 'La comisión de la plataforma, gas'],
                ['Modo demo', 'Solo dinero de práctica', '—'],
              ],
            },
          },
          { p: 'La comisión de RXN en un puente o un swap forma parte de la cotización de Relay: en el token que envías, indicada como “Comisión de RXN” antes de firmar.' },
        ],
      },
      { h2: 'Cuándo RXN no cobra nada', id: 'none' },
      { p: 'Tus propias órdenes post only, TWAP, trailing stops, cada depósito y una salida rechazada por la comisión.' },
      {
        more: 'Los cinco casos',
        body: [
          {
            ul: [
              'Tus propias órdenes post only, TWAP y trailing stops.',
              'Cada depósito en tu cuenta de Hyperliquid, y el retiro oficial a Arbitrum.',
              'La venta de acciones de AGG.',
              'Una salida rechazada por la comisión —un cierre, TP/SL, Guard o Pánico— se reenvía sin ella.',
              'Mientras la cuenta de builder de RXN tenga menos de lo que exige la regla de {builderMin} de Hyperliquid, las órdenes se envían sin la comisión de RXN.',
            ],
          },
        ],
      },
      { h2: 'La dirección de builder de RXN', id: 'builder' },
      { p: 'Cada comisión de RXN en órdenes de Hyperliquid va aquí. Apruebas su tope una vez, {builderCeiling}; RXN cobra menos.' },
      {
        more: 'Dónde puede verificarlo cualquiera',
        body: [
          { code: '{builderAddress}' },
          { p: 'La comisión de RXN en puentes y swaps es una comisión de app de Relay, y en las compras con AGG, una comisión de app de AGG: cada una se muestra en la cotización antes de que firmes. Cualquiera puede ver cada ejecución y cada comisión en el explorador de Hyperliquid, en sus archivos públicos de builders y en DefiLlama.' },
          { p: '[Ábrela en el explorador de Hyperliquid](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Quién recibe una parte de la comisión', id: 'builder-share' },
      { p: 'Hyperliquid puede pasar una parte de la comisión de RXN en una orden a quien trajo la operación. Pagas la misma comisión.' },
      {
        more: 'Quién y cuánto',
        body: [{ p: 'El autor que sigues, el creador del agente que colocó la orden o el socio que te trajo: hasta cinco direcciones por orden, cada una un usuario de Hyperliquid.' }, { p: 'Hyperliquid envía cada parte por sí mismo, de la comisión de la ejecución. RXN fija el máximo que toman juntas, siempre por debajo de toda la comisión: RXN conserva una parte de cada una.' }, { p: 'Si las partes fijadas para una orden llegan a sumar más que eso, una orden que abre no se envía y el ticket dice por qué.' },
        {
          ul: [
            'Un cierre, TP y SL, cualquier orden que solo reduce y la venta de monedas spot o de participaciones de predicción que tienes siguen saliendo, sin las partes.',
            'Cuando una misma acción cierra y abre, como puede hacerlo un paso del grid, las órdenes que cierran salen por su cuenta y las que abren quedan retenidas, y el grid dice por qué. El autopiloto y «Seguir» solo dicen que la orden no se colocó: no nombran las partes.',
          ],
        }],
      },
      { h2: 'Vigilancia de la cuenta de builder', id: 'builder-watch' },
      { p: 'Hyperliquid paga la comisión de RXN solo mientras su cuenta de builder tenga {builderMin}. RXN la vigila y avisa a tiempo a su dueño.' },
      { note: 'La vigilancia está construida, pero aún no está activada.', tone: 'off', when: '!builderWatch' },
      {
        more: 'Qué revisa la vigilancia y cuándo',
        body: [
          {
            ul: [
              'El valor de la cuenta en Hyperliquid, cada pocos minutos: por debajo de {watchWarn} el dueño recibe un aviso, por debajo de {watchAlarm} una alarma; el mismo aviso vuelve como mucho cada {watchRepeat} horas. Una cuenta fuera del modo estándar también es una alarma, tenga lo que tenga: Hyperliquid solo paga comisiones de builder en el modo estándar.',
              'El conteo de DefiLlama, cada día: dos días seguidos sin nada en DefiLlama mientras Hyperliquid pagaba a RXN significa que su ficha se quedó en silencio, y se avisa al dueño.',
              'El puesto de RXN entre los builders de Hyperliquid en DefiLlama, cada lunes por la mañana (UTC): en un día, 7 y 30 días, junto a los ingresos de los puestos {watchRungs}.',
            ],
          },
          { p: 'Solo lee datos públicos, de Hyperliquid y de DefiLlama, y solo escribe al Telegram del dueño. No mueve dinero: recargar la cuenta es cosa del dueño.' },
        ],
      },
    ],
  },

  security: {
    title: 'Seguridad y riesgos',
    description: 'Qué puede y qué no puede hacer RXN con tu cuenta (una clave que opera y no puede retirar) y los riesgos de los perpetuos, el apalancamiento y la liquidación.',
    lead: 'Qué puede hacer RXN con tu cuenta, qué nunca puede y los riesgos de los perpetuos: léelos antes de operar.',
    blocks: [
      {
        steps: [
          { title: 'Tu billetera aprueba una clave', text: 'Una vez, con **Activar trading**. Solo tu billetera mueve dinero.' },
          { title: 'La clave opera por ti', text: 'Coloca, modifica y cancela órdenes durante {keyDays} días.' },
          { title: 'Desactívala cuando quieras', text: '**Desactivar trading** reemplaza la clave en Hyperliquid de inmediato.' },
        ],
      },
      { scheme: 'key', labels: ['La clave de RXN puede', 'Colocar, modificar y cancelar órdenes', 'Nunca puede', 'Retirar ni mover tu dinero'], caption: 'La propia Hyperliquid rechaza cualquier retiro o transferencia que firme la clave.' },
      { h2: 'La clave de RXN', id: 'key' },
      { p: 'Una **clave de agente** llamada “RXN”, creada y sellada en tu navegador. Nunca sale de tu dispositivo.' },
      {
        more: 'Cuánto dura y dónde se guarda',
        body: [
          { p: 'Cuando presionas **Activar trading**, tu billetera firma la aprobación de la clave en Hyperliquid. Hyperliquid permite que esa clave coloque, modifique y cancele órdenes y fije el apalancamiento, y rechaza cualquier retiro o transferencia que firme. Tu billetera sigue siendo lo único que puede mover dinero.' },
          {
            ul: [
              'Dura {keyDays} días ({keyDefault} si no eliges otro plazo). En su último día, una línea discreta bajo el ticket dice cuándo vence y ofrece **Renovar**: una firma, sin ventanas sobre tu trabajo. RXN no firma nada en sus últimos 2 minutos.',
              'Se crea en tu navegador y queda sellada ahí con una clave que el navegador no exporta; el servidor de RXN nunca la ve.',
              '**Desactivar trading**, en el menú de la cuenta, la reemplaza en Hyperliquid de inmediato.',
              'En la app para Windows, la clave sellada se guarda en el Credential Manager de Windows, y la clave que la abre, en el almacenamiento propio de la app: una sin la otra no abre nada.',
            ],
          },
        ],
      },
      { h2: 'Qué puede y qué no puede hacer RXN', id: 'can' },
      { p: 'Los retiros, depósitos y puentes los firma tu propia billetera, cada vez.' },
      {
        more: 'Lo que puede y lo que nunca puede, línea por línea',
        body: [
          {
            table: {
              head: ['RXN puede', 'RXN nunca puede'],
              rows: [
                ['Colocar, modificar y cancelar las órdenes que pides', 'Retirar o transferir tu dinero'],
                ['Mantener Guard antes de la liquidación', 'Custodiar tu dinero o la clave de tu billetera'],
                ['Mostrar tu cuenta, leída de Hyperliquid', 'Colocar nuevas órdenes después de que desactives la clave o de que venza'],
                ['Cobrar su comisión en órdenes de Hyperliquid hasta el tope que aprobaste', 'Cobrar más que ese tope en una orden de Hyperliquid'],
              ],
            },
          },
          { p: 'RXN verifica cada paso de un puente antes de que tu billetera lo vea. [Lo que verifica RXN](/docs/account#bridge).' },
        ],
      },
      { h2: 'Si RXN deja de funcionar', id: 'down' },
      { p: 'Tus posiciones, órdenes y stops de Guard están en Hyperliquid: puedes verlos y cerrarlos en app.hyperliquid.xyz.' },
      {
        more: 'Qué se detiene y qué sigue',
        body: [{ p: 'Si rxn.gg deja de responder, tus posiciones, órdenes, TWAP y stops de Guard siguen donde están; abre app.hyperliquid.xyz con la misma billetera. Un stop de Guard se queda donde estaba, pero deja de moverse con tu margen hasta que RXN vuelva.' }],
      },
      { h2: 'Bots y agentes', id: 'automation' },
      { p: 'Un bot o un agente opera solo dentro de un mandato que firmas, con una clave que nunca puede retirar.' },
      {
        more: 'Qué te protege',
        body: [{ p: 'El mandato limita cuánto puede perder, dónde, con qué apalancamiento y hasta cuándo, y el motor de RXN rechaza cualquier orden fuera de él. Una salida nunca se bloquea, y desactivar la clave lo detiene al instante. [El mandato](/docs/automation#mandate).' }],
      },
      { h2: 'Los riesgos', id: 'risks' },
      { p: 'Apalancamiento, liquidación, gaps en la apertura, noticias, deslizamiento y financiación: todos pueden costarte dinero.' },
      { note: 'Opera solo con lo que puedas permitirte perder. Resultados pasados, tuyos o de un agente, no son una promesa.', tone: 'warn' },
      {
        more: 'Cada riesgo en palabras simples',
        body: [
          {
            table: {
              head: ['Riesgo', 'Qué significa'],
              rows: [
                ['Apalancamiento', 'A {exLeverage}, un movimiento del {exMove} en tu contra es todo tu margen. Por encima de {consentAbove}, el ticket te pide confirmar que lo entiendes.'],
                ['Liquidación', 'Si el margen cae al nivel de mantenimiento, Hyperliquid cierra la posición y el margen se pierde. Con margen cruzado, una pérdida puede afectar toda tu cuenta.'],
                ['Gaps', 'Las acciones siguen operando en Hyperliquid cuando su bolsa está cerrada; en la apertura, o en un mercado rápido, el precio puede saltar más allá de un stop o de Guard.'],
                ['Eventos', 'Los resultados de empresas, la inflación y las decisiones de la Fed mueven los precios en segundos. El calendario te avisa; no pronostica.'],
                ['Deslizamiento', 'Una orden de mercado se ejecuta a los precios del libro; en un libro poco líquido, el precio promedio puede ser peor que el de la pantalla.'],
                ['Financiación', 'Mantener una posición cuesta o genera financiación cada hora; en tu contra, se acumula.'],
                ['Plataformas HIP-3', 'Los mercados desplegados por otros equipos tienen sus propias fuentes de precios, colateral y reglas; una plataforma puede pausar o cambiar un mercado.'],
                ['Servicios externos', 'Tu dinero está en Hyperliquid; los depósitos y puentes pasan por Relay, Arbitrum y otras redes; las predicciones, por AGG y sus plataformas. Una falla ahí es un riesgo que RXN no puede eliminar.'],
              ],
            },
          },
          { p: 'El aviso de riesgos completo está en [rxn.gg/risk](/risk); los términos, la política de privacidad y todas las demás páginas legales, en [rxn.gg/legal](/legal).' },
        ],
      },
      { h2: 'No es asesoramiento', id: 'advice' },
      { p: 'RXN es software. Nada en rxn.gg es asesoramiento financiero ni una promesa de ganancias: tú decides cada operación.' },
      {
        more: 'Qué abarca, y las sanciones',
        body: [{ p: 'La documentación, la sugerencia de apalancamiento del calendario, una probabilidad en Predicciones, el pasaporte de un agente, una entrada del blog: nada de eso es asesoramiento. RXN verifica las direcciones contra la lista de sanciones de la OFAC antes de operar para ellas; eres responsable de cumplir las normas del lugar donde vives.' }],
      },
    ],
  },

  partners: {
    title: 'Para socios',
    description: 'Cómo gana RXN (comisiones de builder en Hyperliquid, algoritmos, predicciones y puentes), qué comparte con los socios y cómo integrarse con enlaces y widgets.',
    lead: 'Cómo gana RXN, qué comparte, qué está activo y cómo se conecta un socio, con cifras que puedes verificar.',
    blocks: [
      {
        steps: [
          { title: 'Mira cómo gana RXN', text: 'Comisiones por lo que la gente hace a través de él, nunca por lo que mantiene.' },
          { title: 'Verifícalo tú mismo', text: 'Cada ejecución y comisión es pública en Hyperliquid y en DefiLlama.' },
          { title: 'Conéctate', text: 'Enlaces, referidos y agentes: tres formas de traer traders.' },
        ],
      },
      {
        flow: [
          { title: 'Una operación en RXN', text: 'Una orden en Hyperliquid, con su comisión a la vista antes de firmarla.' },
          { title: 'Comisión de builder de RXN', text: '{feeStd} a la dirección pública de RXN, en la blockchain.' },
          { title: 'Lo que se comparte', text: '{partnerShare} para quien refiere, {creatorShare} para el creador de un agente, se gane o se pierda.' },
        ],
        caption: 'RXN no cobra nada por los depósitos y nunca opera en contra de sus usuarios.',
      },
      { h2: 'Cómo gana RXN', id: 'model' },
      { p: 'Comisión de builder en órdenes de Hyperliquid y de app en puentes, swaps y compras con AGG, visibles antes de firmar.' },
      {
        more: 'Cada fuente y su tarifa',
        body: [
          { p: 'RXN cobra comisiones por lo que la gente hace a través de él, y nada por lo que mantiene. Cada comisión está fijada en el código o en el despliegue; las comisiones en órdenes de Hyperliquid van a la dirección pública de builder de RXN, las de puentes y swaps son comisiones de app de Relay, y las de AGG, comisiones de app de AGG.' },
          {
            table: {
              head: ['Fuente', 'Tarifa', 'Cómo se paga'],
              rows: [
                ['Órdenes de perpetuos y HIP-3', '{feeStd}; {feeGrowth} en mercados en modo de crecimiento; 0 en tus propias órdenes post only', 'Comisión de builder de Hyperliquid, a la dirección de builder de RXN'],
                ['Algoritmos (Chase, Scale)', '{feeAlgo} en ejecuciones post only', 'Comisión de builder'],
                ['Predicciones HIP-4', '{hip4BuyFee} en compras y {hip4SaleFee} en ventas que pueden tomar liquidez', 'Comisión de builder'],
                ['Predicciones con AGG', '{aggFee} en compras', 'Comisión de app de AGG'],
                ['Puente y swap', '{bridgeBridge} puente, {bridgeSwap} swap; depósitos 0', 'Comisión de app de Relay'],
              ],
            },
          },
          { p: 'Lo que se comparte: **{partnerShare}** de la comisión de RXN para quien refirió a cada trader durante {partnerMonths} meses (hasta {ambassadorMax} para embajadores, por acuerdo con el propietario de RXN), y **{creatorShare}** de la comisión de RXN de las activaciones de un agente para su creador, se gane o se pierda, ambos cada semana en USDC. RXN no cobra nada por los depósitos y no opera en contra de sus usuarios.' },
          { p: 'La parte de quien refiere solo cuenta traders nuevos —una billetera que ya operó en RXN antes de unirse no aporta ninguna— y solo comisiones del archivo diario de Hyperliquid con las comisiones de RXN, que se corta hacia las 12:10 UTC.' },
        ],
      },
      { h2: 'Qué está activo', id: 'products' },
      { p: 'Cada función con su estado —activa, acceso anticipado, en demo, en desarrollo o planeada— está en el [mapa del producto](/docs/map).' },
      { note: 'Escrito para rxn.gg al {docsDate}; cada capítulo lee los interruptores del sitio donde se compila.', tone: 'info' },
      { h2: 'Canales', id: 'channels' },
      { p: 'X, el blog con datos, búsqueda en {languages} idiomas, referidos y creadores de agentes, tarjetas de resultados compartidas.' },
      {
        more: 'Cada canal',
        body: [
          {
            ul: [
              '**X** — @rxn_gg: lo que RXN construye, lo que ya tiene y lo que viene; cada publicación se escribe y se publica a mano.',
              '**Telegram** — canal [@rxn_gg](https://t.me/rxn_gg) con novedades; chat [@rxn_gg_chat](https://t.me/rxn_gg_chat) para preguntas y conversación.',
              '**Blog** — [rxn.gg/news](/news): historias con datos en las que el código verifica cada número y una persona aprueba cada artículo.',
              '**Búsqueda** — cada mercado y cada capítulo con su propia página, datos estructurados y un sitemap, en {languages} idiomas.',
              '**Referidos y creadores de agentes** — personas que reciben pagos en USDC por el trading que traen.',
              '**Tarjetas de resultados compartidas**, la app web y, a medida que se lancen, el bot de Telegram y los widgets para socios.',
            ],
          },
        ],
      },
      { h2: 'Sorteo en X', id: 'giveaway' },
      { p: 'Una vez al mes en `rxn.gg/giveaway`: sigue a @RXN_GG en X, repostea la publicación del sorteo y menciona a @RXN_GG. Una participación al día, gratis y sin operar.' },
      { note: 'El sorteo aún no está abierto en este sitio.', tone: 'off', when: '!giveaway' },
      {
        more: 'Cómo funciona',
        body: [
          {
            ul: [
              '**Participaciones** — RXN no lee nada de X de forma automática ni da puntos o XP por nada que se haga en X. Los nombres de usuario se copian a mano de los reposts y las respuestas de la publicación. Cada cuenta tiene una participación al día; participar otro día suma una más.',
              '**La semilla** — antes de que abra el sorteo, RXN genera una semilla secreta y publica su hash SHA-256 en la página, junto con el faro que leerá el sorteo: una ronda de drand (League of Entropy) que sale después de congelar la lista.',
              '**La congelación** — 12 horas después del último día, la lista de participaciones se congela: desde entonces no entra ni sale ninguna participación, y la lista completa se publica con su hash. 12 horas más tarde drand publica la ronda anunciada, un número aleatorio que nadie, ni siquiera RXN, conocía antes.',
              '**El sorteo** — el SHA-256 de “seed:beacon:listHash:k” elige el puesto k entre las participaciones de las cuentas aún no sorteadas. La semilla se revela en el sorteo; la fórmula y una breve comprobación en Python están en la página: quien tenga la lista obtiene el mismo ganador.',
              '**El acta** — cada paso (apertura, las participaciones de un día, un lote anulado, una cuenta fuera con su motivo, la congelación, el sorteo) es una nota en la página, y cada nota lleva el hash de la anterior.',
              '**El ganador** — @RXN_GG lo anuncia y le pide una dirección de billetera en una respuesta en X. RXN nunca pide una frase semilla, una clave ni un pago.',
              '**Fuera tras el sorteo** — Tras el sorteo, un ganador queda fuera solo por lo que cualquiera puede comprobar en X: sin respuesta en 7 días, el premio rechazado o su propia palabra de que vive donde no está disponible; el puesto pasa al siguiente sorteado. En los dos últimos casos, la publicación del ganador, hecha después de que abrió el sorteo, se enlaza en la página junto al puesto que pasó al siguiente.',
            ],
          },
          { p: 'No está abierto donde RXN no se ofrece ([Jurisdicciones restringidas](/restricted)). Mayores de 18 años, una cuenta por persona; el equipo de RXN no puede ganar. El premio se indica en la página una vez fijado. X no lo patrocina, respalda ni administra.' },
        ],
      },
      { h2: 'Programa de creadores', id: 'creators' },
      { p: 'En `rxn.gg/creators`: un creador cobra por cada trader que se une con su enlace y opera en 2 días distintos, nunca por una publicación.' },
      { note: 'El programa de creadores aún no está abierto en este sitio.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'Cómo funciona',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Solicitud** — en el panel de socio en `rxn.gg/referrals`, con la billetera de tu enlace de socio: tu canal principal, el país donde vives y un contacto, firmados como texto (sin transacción). RXN responde allí.',
              '**Qué cuenta** — un trader que se unió con tu enlace después de que te aceptaran y operó a través de RXN en 2 días UTC distintos. Tus propias operaciones nunca cuentan, ni una unión que las reglas del programa de socios anulen.',
              '**Qué recibes** — un monto fijo en USDC por cada trader que cuenta, indicado en tu acuerdo y pagado manualmente una vez al mes, además de la parte de socio que tiene todo enlace de socio. Nunca por una publicación, una vista o un me gusta.',
              '**Reglas** — en X, una publicación con tu enlace lleva la etiqueta Paid Partnership de X, y en X el programa no está abierto a creadores de la Unión Europea ni de Australia. TikTok y YouTube Shorts: solo videos propios. Sin promesas de ganancias.',
            ],
          },
        ],
      },
      { h2: 'Riesgos para el modelo', id: 'model-risks' },
      { p: 'Los ingresos de RXN dependen de reglas que no fija, y el volumen se mueve con los mercados. RXN no publica proyecciones.' },
      {
        more: 'Qué reglas',
        body: [{ p: 'La comisión de builder de Hyperliquid y su regla de {builderMin}, las comisiones de app de Relay y de AGG, y los mercados que las plataformas HIP-3 deciden listar. Las normas sobre perpetuos y mercados de predicción varían según el país y pueden cambiar.' }],
      },
      { h2: 'Cifras que puedes verificar', id: 'numbers' },
      { p: 'Cada ejecución y comisión de la dirección de builder de RXN, en los archivos públicos de Hyperliquid y en DefiLlama.' },
      {
        more: 'Qué más es público',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN no publica aquí cifras de usuarios ni proyecciones. Cualquiera puede verificar cada ejecución y comisión en los archivos públicos de builders y el explorador de Hyperliquid, y en el indexador de Hyperliquid de DefiLlama; los puntos y las clasificaciones en rxn.gg; el pasaporte de cada agente a partir de ejecuciones.', when: 'season' },
          { p: 'RXN no publica aquí cifras de usuarios ni proyecciones. Cualquiera puede verificar cada ejecución y comisión en los archivos públicos de builders y el explorador de Hyperliquid, y en el indexador de Hyperliquid de DefiLlama, y el pasaporte de cada agente a partir de ejecuciones.', when: '!season' },
        ],
      },
      { h2: 'Integración', id: 'integrate' },
      { p: 'Enlaces que abren un mercado o completan un ticket, enlaces de socio para el crédito por referido y MCP para agentes.' },
      {
        more: 'Enlaces, atribución y agentes',
        body: [
          {
            ul: [
              '**Enlaces** — `rxn.gg/trade?market=BTC` abre un mercado; `rxn.gg/trade?market=xyz:TSLA`, uno de HIP-3. Un enlace de bot como `?market=BTC&side=long&margin=50&lev=5` completa el ticket y no coloca nada. [Enlaces](/docs/developers#links).',
              '**Atribución** — `?ref=<word>` marca de dónde vino una visita (un lugar, nunca una persona); el crédito por referido llega solo a través de un enlace de socio `rxn.gg/r/<word>`, así que primero envía a los traders ahí.',
              '**Agentes** — el servidor MCP de RXN, en acceso anticipado (su paquete aún no está publicado; para probarlo antes, escribe desde [Soporte](/support)): {mcpTools} herramientas de lectura y trading a través de un mandato que firmas. [Servidor MCP](/docs/developers#mcp).',
              '**Creadores de agentes** — publica un agente y cobra el {creatorShare} de la comisión de RXN de sus activaciones, se gane o se pierda. [Crear un agente](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widgets', id: 'widgets' },
      { p: 'Un mercado en vivo, un screener o un botón para operar en tu propio sitio, cada uno con enlace a RXN y tu código de socio.' },
      { note: 'Los widgets aún no están activados en rxn.gg: el constructor aparecerá en el panel en cuanto lo estén.', tone: 'off', when: '!embed' },
      {
        more: 'Los widgets, tu código y lo que muestran',
        body: [
          {
            ul: [
              '**Cinco widgets** — un botón «Operar en RXN», una tarjeta de mercado con precio, financiación, interés abierto y volumen, un mini screener de una clase, los eventos HIP-3 de la semana y el Índice de fin de semana RXN; oscuros, claros o como el dispositivo del visitante, en {languages} idiomas.',
              '**Tu código** — créalos en tu panel en [rxn.gg/referrals](/referrals): cada clic pasa por tu enlace de socio, y las visitas desde widgets aparecen como «Widget» en tus fuentes.',
              '**Una línea** — copia un marco (`<iframe>`) para un sitio web, un enlace simple o una insignia en HTML o Markdown para lugares que no permiten marcos.',
              '**Solo lectura** — un widget muestra datos públicos de Hyperliquid con la hora en que se leyeron; no ejecuta scripts ni guarda billetera ni clave. Cada botón abre RXN en una pestaña nueva, donde revisas la orden y la firmas tú mismo.',
            ],
          },
          { p: '**Arena** — un sexto widget: los líderes de la arena de agentes esta temporada y el camino a la tabla completa.', when: 'arena' },
          { p: '**Eventos de predicción**: la probabilidad de un evento, su última semana en una pequeña línea y «Operar en RXN» con tu código; la línea se copia en la página del evento, en «Insertar».', when: 'predictEmbed' },
          { p: '**Eventos de predicción**: la probabilidad de un evento, su última semana en una pequeña línea y «Operar en RXN» con tu código; la línea se copia en la página del evento, en «Insertar». Aún no está activado en rxn.gg.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Páginas para plataformas', id: 'dex-pages' },
      { p: 'Una página para cada plataforma HIP-3: sus mercados, volumen, interés abierto, modo crecimiento, oráculo, horario y últimos listados.' },
      { note: 'Las páginas de plataformas aún no están activadas en rxn.gg.', tone: 'off', when: '!dex' },
      {
        more: 'Qué muestra cada página',
        body: [
          {
            ul: [
              '**Dirección** — `rxn.gg/dex/<name>`, el nombre corto de la plataforma tal como lo escribe Hyperliquid (`rxn.gg/dex/xyz`). Una plataforma sin ningún mercado que opere no tiene página.',
              '**Mercados** — los diez más activos primero y el resto a un toque, en Todos; cada uno con su precio, cambio en 24 h, volumen, funding e interés abierto, una marca donde su comisión difiere de la mayoría de la plataforma (modo crecimiento o estándar) y su propio botón Operar hacia el terminal.',
              '**Últimos listados** — los cuatro mercados más nuevos de la plataforma según su propia numeración, con el día de la primera vela diaria de cada uno en Hyperliquid; los que empezaron a operar en los últimos 30 días llevan la marca Nuevo.',
              '**Horario** — los libros de Hyperliquid funcionan 24/7; para los mercados que siguen una acción de EE. UU., si su bolsa está abierta ahora.',
              '**Sobre la plataforma** — su desplegador, quién actualiza el oráculo y el receptor de comisiones, tal como los da la lista de plataformas de Hyperliquid. Si la plataforma no define a nadie para actualizar el oráculo, Hyperliquid considera que lo hace el desplegador.',
              '**Para el equipo de la plataforma** — widgets listos de sus mercados y un enlace de socio, solo los que ya funcionan en rxn.gg. Cualquier campaña conjunta con una plataforma se acuerda por separado.',
            ],
          },
        ],
      },
      { h2: 'Contacto', id: 'contact' },
      { p: 'Escríbele a RXN desde [Soporte](/support), donde están todas las cuentas oficiales. Las alianzas las acuerda únicamente el propietario de RXN.' },
    ],
  },

  faq: {
    title: 'Preguntas frecuentes y glosario',
    description: 'Respuestas breves sobre RXN (custodia, la clave, comisiones, fines de semana, Guard, predicciones, agentes, bots, puntos) y cada término de los perpetuos explicado.',
    lead: 'Respuestas a lo más preguntado, lo que RXN aún no tiene y los términos de los perpetuos en palabras simples.',
    blocks: [
      { h2: 'Preguntas', id: 'questions' },
      {
        faq: [
          { q: '¿RXN custodia mi dinero?', a: ['No. Tu dinero está en tu propia cuenta de Hyperliquid, vinculada a tu billetera. RXN nunca lo recibe y no puede moverlo. [Dónde está tu dinero](/docs#money).'] },
          { q: '¿Puede la clave de RXN retirar mis fondos?', a: ['No. Hyperliquid rechaza cualquier retiro o transferencia que firme la clave. Solo puede colocar, modificar y cancelar órdenes y fijar el apalancamiento, durante {keyDays} días, y puedes desactivarla en cualquier momento.'] },
          { q: '¿Necesito una billetera para mirar?', a: ['No. Todos los mercados, gráficos y libros están en vivo sin billetera, y el modo demo opera con {practiceBalance} de dinero de práctica y precios en vivo.'] },
          { q: '¿Cuánto cuesta una operación?', a: ['RXN: {feeStd} en una orden que puede tomar liquidez, 0 en tu propia post only. Hyperliquid: {hlTaker} taker y {hlMaker} maker en su primer nivel. Sobre {exSize}, una orden de mercado cuesta alrededor de {exTakerTotal}. [Comisiones](/docs/fees).'] },
          { q: '¿Puedo operar acciones un domingo?', a: ['Sí. Los mercados HIP-3 de acciones e índices de EE. UU. operan 24/7 en Hyperliquid, aunque la bolsa de Nueva York esté cerrada. En la apertura, el precio puede saltar más allá de un stop. [Horarios y fines de semana](/docs/trading#hours).'] },
          { q: '¿Qué es Guard?', a: ['Un stop automático que RXN coloca en Hyperliquid por toda la posición, al {guardWay} del camino hacia tu precio de liquidación. Está activado por defecto y cierra la posición antes de la liquidación. En un mercado rápido no asegura el precio de salida. [Guard](/docs/trading#guard).'] },
          { q: '¿Cuánto apalancamiento puedo usar?', a: ['Hasta el máximo que Hyperliquid fija para cada mercado. Por encima de {consentAbove}, el ticket pide una confirmación.'] },
          { q: '¿Cómo deposito y retiro?', a: ['Deposita desde cualquier red a través de Relay o desde Arbitrum por la vía oficial; RXN no cobra comisión por depositar. Retira a cualquier red a través de Relay, o a Arbitrum por la comisión de {hlWithdrawFee} de Hyperliquid. [Cuenta y dinero](/docs/account).'] },
          { q: '¿Qué pasa si rxn.gg deja de funcionar?', a: ['Tus posiciones y órdenes siguen en Hyperliquid; adminístralas en app.hyperliquid.xyz con la misma billetera.'] },
          { q: '¿Cómo pagan las predicciones?', a: ['Una acción paga $1 si gana su lado y nada si pierde; puedes vender antes del final. [Predicciones](/docs/predictions).'] },
          { q: '¿Puede un agente de IA operar por mí?', a: ['Sí, dentro de un presupuesto y una fecha de fin que firmas, con una clave que no puede retirar. [Agentes](/docs/agents).'] },
          { q: '¿RXN tiene bots o copy trading?', a: ['Sí: un bot de grid, DCA y Trend, un autopiloto que los ejecuta desde tu computadora y el copy trading bajo tu propio mandato; cada uno funciona también en modo demo. Cuáles operan con dinero real en este sitio lo dice el [mapa del producto](/docs/map). [Seguir a un agente](/docs/agents#copy). [Automatización y bots](/docs/automation).'] },
          { q: '¿Los puntos valen dinero? ¿Hay un token?', a: ['Los puntos no tienen valor monetario, y las reglas pueden cambiar. RXN no promete ningún token ni ningún canje de puntos.'] },
          { q: '¿RXN es un bróker o un exchange?', a: ['Ninguno de los dos. RXN es software que funciona frente a Hyperliquid, un exchange que opera en su propia blockchain. RXN no toma la contraparte de las operaciones ni fija precios.'] },
          { q: '¿Dónde están los términos y el aviso de riesgos?', a: ['En [rxn.gg/legal](/legal): los términos, la política de privacidad y lo demás; el aviso de riesgos completo está en [rxn.gg/risk](/risk).'] },
          { q: '¿Qué billeteras funcionan?', a: ['Billeteras EVM en tu navegador: Rabby, MetaMask, Coinbase Wallet y otras. En el teléfono, abre rxn.gg en el navegador de tu app de billetera.'] },
        ],
      },
      { scheme: 'key', labels: ['La clave de RXN puede', 'Colocar, modificar y cancelar órdenes', 'Nunca puede', 'Retirar ni mover tu dinero'], caption: 'La propia Hyperliquid rechaza cualquier retiro o transferencia que firme la clave.' },
      { h2: 'Lo que aún no hay', id: 'not-yet' },
      { p: 'Todo lo que está en desarrollo o planeado, con su estado, está en el [mapa del producto](/docs/map). No existe ningún token y no se promete ninguno.' },
      { h2: 'Glosario', id: 'glossary' },
      { p: 'Cada término de los perpetuos en palabras simples, de base a TWAP.' },
      {
        more: 'Abrir el glosario',
        body: [
          {
            terms: [
              { term: 'Futuro perpetuo (perpetuo)', def: 'Un contrato sobre el precio de un activo sin fecha de vencimiento: abres long o short con apalancamiento, y la financiación mantiene su precio cerca del precio del activo.' },
              { term: 'Long / Short', def: 'Un long gana cuando el precio sube; un short gana cuando baja.' },
              { term: 'Margen', def: 'El dinero que pones en una posición. Es lo que puedes perder en una posición aislada.' },
              { term: 'Apalancamiento', def: 'Tamaño de la posición sobre el margen. A {exLeverage}, {exMargin} de margen sostienen una posición de {exSize}.' },
              { term: 'Aislado / Cruzado', def: 'El aislado arriesga solo el margen propio de la posición; el cruzado usa toda la cuenta.' },
              { term: 'Liquidación', def: 'El cierre por parte de Hyperliquid de una posición cuyo margen cayó al nivel de mantenimiento; el margen se pierde.' },
              { term: 'Margen de mantenimiento', def: 'El margen mínimo que debe conservar una posición: la mitad del margen inicial al apalancamiento máximo del mercado.' },
              { term: 'Precio de marca', def: 'El precio que usa Hyperliquid para el PnL y la liquidación, construido a partir de varias fuentes para que una sola operación no pueda moverlo.' },
              { term: 'Financiación', def: 'Un pago cada hora entre longs y shorts que mantiene un perpetuo cerca del precio del activo.' },
              { term: 'Interés abierto (OI)', def: 'El tamaño total de las posiciones abiertas en un mercado.' },
              { term: 'Libro de órdenes', def: 'Todas las órdenes de compra y venta en espera, en cada precio.' },
              { term: 'Maker / Taker', def: 'La orden de un maker queda en el libro; la de un taker se ejecuta contra ella al instante. Los takers suelen pagar más.' },
              { term: 'Post only', def: 'Una orden límite que solo queda en el libro y nunca toma liquidez. Si la colocas tú, no le paga nada a RXN.' },
              { term: 'Deslizamiento', def: 'La diferencia entre el precio que ves y el precio promedio que obtienes.' },
              { term: 'TP / SL', def: 'Take profit y stop loss: órdenes que cierran una posición con la ganancia o la pérdida que fijes.' },
              { term: 'Guard', def: 'El stop automático de RXN antes de la liquidación, al {guardWay} del camino hacia el precio de liquidación.' },
              { term: 'Comisión de builder', def: 'La forma en que Hyperliquid permite que una interfaz como RXN cobre una comisión sobre las órdenes que envía, hasta un tope que apruebas.' },
              { term: 'Clave de agente', def: 'Una clave que una billetera aprueba en Hyperliquid para operar en su nombre. Nunca puede retirar.' },
              { term: 'HIP-3', def: 'Mercados que otros equipos despliegan en Hyperliquid: acciones, índices, materias primas, divisas.' },
              { term: 'Modo de crecimiento', def: 'Un ajuste de HIP-3 con el que Hyperliquid reduce su comisión en un mercado; RXN cobra {feeGrowth} ahí.' },
              { term: 'HIP-4', def: 'Los mercados de resultados (predicción) de Hyperliquid.' },
              { term: 'Plataforma', def: 'El equipo que despliega un mercado HIP-3, o el lugar donde se liquida una predicción.' },
              { term: 'Cuenta unificada', def: 'Una cuenta de Hyperliquid con un saldo spot por token, cuyo USDC es el margen para los perpetuos.' },
              { term: 'Relay', def: 'Un servicio entre redes que RXN usa para depósitos, retiros, puentes y swaps.' },
              { term: 'AGG', def: 'Un servicio que dirige una orden de predicción a Polymarket y otras plataformas; RXN muestra sus eventos en una sola pestaña.' },
              { term: 'MCP', def: 'Model Context Protocol: la forma en que un asistente de IA como Claude usa las herramientas de RXN.' },
              { term: 'Mandato', def: 'Lo que firmas para un agente o un bot: lo máximo que puede perder, los mercados, el apalancamiento y la fecha de fin.' },
              { term: 'Autopiloto', def: 'RXN corriendo tus bots dentro de su mandato: primero en tu computadora, después en un servidor.' },
              { term: 'Copy trading', def: 'Repetir las operaciones de un líder en tu propia cuenta, con tus propios límites.' },
              { term: 'Base', def: 'La diferencia entre el precio de un perpetuo y el precio spot del mismo activo.' },
              { term: 'TWAP', def: 'Precio promedio ponderado por tiempo: una orden dividida en partes a lo largo del tiempo.' },
              { term: 'Modo demo', def: 'Trading con dinero de práctica y precios en vivo.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
