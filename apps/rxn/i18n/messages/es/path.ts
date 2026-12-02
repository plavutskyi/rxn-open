import type { Messages } from '../index.ts';

/** The newcomer's path in Demo: five short steps, each one action and one line of why. */
const path = {
  label: 'Ruta en demo',
  of: '{n} de {total}',
  // Read aloud when a step changes by itself: «Step 2 of 5: Don’t let a loss grow».
  now: 'Paso {n} de {total}: {title}',
  close: 'Cerrar la ruta en demo para siempre',
  fold: 'Plegar la ruta en demo',
  folded: 'Ruta en demo',
  skip: 'Saltar',
  done: 'hecho',
  skipped: 'saltado',
  steps: {
    trade: 'Operación',
    stop: 'Stop',
    exit: 'Salida',
    plan: 'Tu plan',
    bot: 'Bot',
  },
  trade: {
    title: 'Tu primera operación',
    do: 'Elige un importe y luego Long o Short.',
    why: 'Antes de tocar, el ticket muestra lo máximo que puedes perder y lo que pagas.',
    go: 'Abrir el ticket',
    glow: 'Léelo antes de tocar',
  },
  stop: {
    title: 'Que una pérdida no crezca',
    do: 'Pon un stop en tu posición.',
    why: 'Limita la pérdida cerca de tu precio; en un mercado rápido puede ejecutarse algo peor.',
    at: 'Tu posición se cierra a {price}.',
    none: 'Primero abre una operación: paso 1.',
    go: 'Poner el stop',
    change: 'Cambiar el stop',
    glow: 'Tu stop',
    // On a phone: the position's line, where its stop is set (its positions' TP / SL).
    glowPosition: 'Tu posición',
  },
  exit: {
    title: 'Cómo salir',
    do: 'Cierra la mitad y luego el resto, en tu posición.',
    why: 'Cerrar la mitad fija parte del resultado; el resto sigue abierto.',
    go: 'Abrir mi posición',
    glow: 'Cerrar la mitad o todo',
  },
  plan: {
    title: 'Tu propio plan',
    do: 'Tres líneas antes de la próxima operación.',
    why: 'Decide dónde te equivocas antes de que el mercado lo ponga a prueba.',
    lights: 'Movimiento del precio',
    lightsAbout: 'Hacia dónde fue el precio en 1 hora, 4 horas y un día. Lo que hizo, no un pronóstico.',
    frame: '{frame, select, 1h {1 h} 4h {4 h} other {1 d}}',
    way: '{way, select, up {al alza} down {a la baja} flat {lateral} other {sin leer}}',
    side: 'Lado',
    long: 'Long',
    short: 'Short',
    whyLabel: 'Por qué entro',
    whys: {
      trend: 'Tendencia',
      level: 'Nivel',
      news: 'Noticia',
      other: 'Otro',
    },
    wrong: 'Dónde me equivoco',
    take: 'Dónde recojo',
    // Under the fields while «Where I’m wrong» holds the Guard’s price as it is now, not one the person typed. The Guard
    // closes at the market once the price gets there, and a price that jumps fills past it: the line says whose price it
    // is and that it is no promise of a fill there — never advice to put the stop there.
    wrongGuard: 'Aquí Guard cierra a mercado; un salto puede pasarlo.',
    keep: 'Guardar el plan',
    kept: 'Plan guardado. El stop y el take están en tu posición.',
    // The same, for a plan with no take: only its stop is set.
    keptStop: 'Plan guardado. El stop está en tu posición.',
    keptNoPosition: 'Plan guardado. Tu próxima operación puede usarlo.',
    // The browser kept nothing (private mode, site data off): never «kept».
    notKept: 'Este navegador no guardó el plan: vale solo para esta visita.',
    notKeptOnPosition: 'El stop y el take están en tu posición, pero este navegador no guardó el plan.',
    notKeptOnPositionStop: 'El stop está en tu posición, pero este navegador no guardó el plan.',
    // A price off the market's tick was moved in its field: nothing kept yet.
    moved: 'Los precios se ajustaron al paso del mercado. Revísalos y pulsa otra vez.',
    // From the first part (why) to the second (prices); the summary's button goes back.
    next: 'Siguiente',
    change: 'Cambiar',
    // The engine's figure: the move to the stop, both taker fees and slippage. {usd} for the position held; {pct} of a trade's size.
    loss: 'Si salta el stop, la posición pierde unos {usd}, comisiones incluidas.',
    lossShare: 'Si salta el stop, una operación pierde un {pct} de su tamaño, comisiones incluidas.',
    problems: {
      price: 'Esperando el precio…',
      wrong: 'Para un long, el stop va por debajo del precio; para un short, por encima.',
      // A stop beyond the Guard of the position: the Guard is met first and closes it, so the stop is not taken.
      guard: 'Guard cierra la posición antes de este stop. Pon el stop más cerca del precio.',
      take: 'Para un long, el take va por encima del precio; para un short, por debajo.',
    },
  },
  bot: {
    title: 'Dáselo a un bot',
    do: 'Inicia un bot en demo.',
    doPlanTake: 'Una frase le pasa tu plan, con stop y take, a un bot en demo.',
    // The same, for a plan with no take: its stop only.
    doPlan: 'Una frase le pasa tu plan, con stop, a un bot en demo.',
    why: 'Los bots funcionan con RXN abierto, primero en papel.',
    sentence: 'Bot desde una frase',
    grid: 'Grid en el ticket',
    // On a phone, or a market the desk's ticket does not open in Demo: the Bots section, whose Demo starts a grid.
    bots: 'Abrir Bots',
    say: '{side} {coin}, stop en {wrong}',
    sayTake: '{side} {coin}, stop en {wrong}, take en {take}',
    sayTrend: '{side} {coin} cuando la tendencia acompañe, stop en {wrong}',
    sayTrendTake: '{side} {coin} cuando la tendencia acompañe, stop en {wrong}, take en {take}',
    glow: 'Bots en demo',
  },
  end: {
    title: 'Cinco de cinco',
    line: '¿Listo para dinero real? Conecta una billetera. Tu cuenta demo se queda.',
    wallet: 'Conectar billetera',
    learn: 'Cómo funciona una billetera',
    finish: 'Terminar',
  },
  offer: {
    title: '¿Nuevo en futuros?',
    line: 'Cinco pasos cortos en demo, con {amount} de dinero de práctica.',
    go: 'Empezar en demo',
    close: 'Ahora no',
  },
} satisfies Messages['path'];

export default path;
