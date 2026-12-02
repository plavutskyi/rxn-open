import type { Messages } from '../index.ts';

/** rxn.gg/creators: el programa de creadores — se paga por traders, no por publicaciones; la solicitud, en el panel de socio. «Paid Partnership» es el nombre de la etiqueta de X, tal cual. */
const creatorProgram = {
  kicker: 'Programa de creadores',
  title: 'Se paga por traders, no por publicaciones',
  description: 'El programa de creadores de RXN: haz tus propios videos y publicaciones sobre trading y cobra por cada trader que se una con tu enlace y opere en 2 días distintos. Nunca por una publicación, una vista o un me gusta.',
  lead: 'Haz tus propios videos, directos y publicaciones sobre trading. RXN paga por cada trader que se une con tu enlace y opera en 2 días distintos.',
  apply: 'Solicítalo en tu panel de socio',
  applyLine: 'Abre Referidos, inicia sesión con la billetera de tu enlace de socio y abre «Programa de creadores».',
  who: {
    title: 'Quién puede ser creador',
    own: 'Haces tus propios videos, directos, publicaciones o boletines sobre trading, al menos una vez al mes.',
    age: 'Tienes 18 años o más y vives donde RXN está disponible.',
    honest: 'Cuenta más la honestidad con la que muestras el trading que tus seguidores: las pérdidas tan claras como las ganancias.',
  },
  get: {
    title: 'Qué recibes',
    perTrader: 'Por cada trader que se une con tu enlace y opera en 2 días distintos: {amount} en USDC.',
    perTraderSoon: 'Por cada trader que se une con tu enlace y opera en 2 días distintos: un monto fijo en USDC, indicado en tu acuerdo.',
    share: 'Tu enlace sigue siendo un enlace de socio: la parte de socio de la comisión de RXN que pagan tus traders, {share} durante {months} meses, como para todo socio.',
    never: 'Nunca por una publicación, una vista o un me gusta. Se paga en USDC de la comisión de RXN, manualmente, una vez al mes, tras una revisión.',
  },
  steps: {
    title: 'Cómo funciona',
    link: 'Obtén tu enlace de socio',
    linkLine: 'En la página Referidos, con tu billetera.',
    apply: 'Solicítalo en tu panel',
    applyLine: 'Tu canal principal, tu país y cómo contactarte, firmado con tu billetera. Sin transacción.',
    agree: 'Firma el acuerdo',
    agreeLine: 'RXN responde en tu panel. Una vez aceptado, el panel muestra los traders que cuentan.',
  },
  rules: {
    title: 'Reglas para creadores',
    label: 'En X, cada publicación con tu enlace lleva la etiqueta Paid Partnership de X.',
    euAu: 'En X, el programa no está abierto a creadores de la Unión Europea ni de Australia. Los demás canales sí.',
    own: 'TikTok y YouTube Shorts: solo videos propios, nunca clips ajenos.',
    honest: 'Sin promesas de ganancias, nada «garantizado», nada «sin riesgo». Muestra las pérdidas tan claras como las ganancias.',
    fake: 'Nada de seguidores, vistas o interacciones compradas, ni sorteos propios en nombre de RXN.',
    self: 'Tus propias operaciones, con tu enlace o desde tus propias billeteras, nunca cuentan.',
  },
  closed: {
    title: 'Dónde no aplica',
    line: 'El programa no está abierto a creadores que viven o tienen residencia en:',
    ukraine: 'las regiones de Ucrania ocupadas por Rusia',
    law: 'La lista se basa en nuestra página de',
    link: 'Jurisdicciones restringidas',
  },
  fine: 'RXN puede terminar un acuerdo cuyas reglas se incumplan. Las reglas del programa de socios se aplican a tu enlace como al de cualquier socio.',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
