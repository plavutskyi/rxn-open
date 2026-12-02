import type { Messages } from '../index.ts';

const meta = {
  home: {
    title: 'RXN — Terminal pro para todo Hyperliquid, 24/7',
    description: 'Futuros perpetuos de acciones, oro, petróleo, divisas y cripto 24/7 en todo Hyperliquid. Ve el costo total antes de operar. Tus fondos son tuyos.',
    alt: 'RXN — Todos los mercados. Un terminal. NVDA un domingo. BTC a las 3 a. m. El terminal de RXN en NVDA con la NYSE cerrada: gráfico, libro de órdenes y ticket.',
  },
  trade: {
    title: 'Terminal RXN | Futuros perpetuos en Hyperliquid',
    description: 'Gráfico en vivo, libro de órdenes, ticket y posiciones en todo Hyperliquid: cripto, acciones, índices, oro, petróleo y divisas. Ábrelo sin billetera.',
    alt: 'Terminal RXN — futuros perpetuos en todos los mercados de Hyperliquid: cripto, acciones, índices, pre-IPO, oro, petróleo y divisas. Ábrelo sin billetera.',
    heading: 'Terminal RXN: futuros perpetuos en todos los mercados de Hyperliquid',
  },
  docs: {
    title: 'Documentación de RXN | Clave, comisiones, Guard, depósitos',
    description: 'Cómo funciona RXN: la clave que opera y no puede retirar, las comisiones, la dirección de builder, Guard, depósitos, agentes y los riesgos de los perpetuos.',
    alt: 'Documentación de RXN — cómo funciona: la clave, las comisiones, Guard, los depósitos y los riesgos de los futuros perpetuos.',
  },
  points: {
    title: 'Puntos de RXN | Clasificación de la Temporada 1',
    description: 'Temporada 1 de RXN: tus puntos, tu puesto y las mejores billeteras, según la comisión de builder pagada en RXN. Los puntos no tienen valor monetario.',
    alt: 'Puntos de RXN, Temporada 1: puntos por la comisión de builder pagada en RXN, tu puesto y las mejores billeteras, 12 semanas. Los puntos no tienen valor monetario.',
  },
  leaderboard: {
    title: 'Clasificación de RXN | Mejores traders por volumen y PnL',
    description: 'Los mejores traders de RXN en la Temporada 1 por volumen y PnL: esta semana, las últimas cuatro semanas y la temporada, con datos públicos de Hyperliquid.',
    alt: 'Clasificación de RXN — los mejores traders de RXN en la Temporada 1 por volumen y PnL: esta semana, las últimas cuatro semanas y la temporada.',
  },
  referrals: {
    title: 'Referidos de RXN | 25% de la comisión, pago cada lunes',
    description: 'Comparte tu enlace de RXN y recibe el 25% de la comisión de RXN que pagan tus traders, durante 12 meses desde su primera operación. Pago cada lunes en USDC.',
    alt: 'Referidos de RXN — comparte tu enlace y gana el 25% de la comisión de RXN que pagan tus traders, durante 12 meses desde su primera operación, con pago cada lunes en USDC.',
  },
  portfolio: {
    title: 'Portafolio de RXN | Tu cuenta de Hyperliquid en una página',
    description: 'Valor de la cuenta y PnL en el tiempo, saldos, posiciones, órdenes abiertas, historial, financiación y depósitos de tu cuenta de Hyperliquid. Solo lectura.',
    alt: 'Portafolio de RXN — tu cuenta de Hyperliquid en una página: valor y PnL en el tiempo, saldos, posiciones, órdenes e historial. Solo lectura.',
  },
  agents: {
    title: 'Agentes de RXN | Elige un agente que opere por ti',
    description: 'Agentes de trading con IA creados por traders, clasificados por ejecuciones reales en Hyperliquid. Activa uno en tu cuenta con tu presupuesto.',
    alt: 'Agentes de RXN: elige un agente y este opera por ti en tu propia cuenta de Hyperliquid. Clasificados por ejecuciones reales; los creadores cobran el 30% de la comisión de RXN, se gane o se pierda.',
  },
  apps: {
    title: 'Descarga RXN | App web, Windows, Android y Telegram',
    description: 'Instala RXN como app web en cualquier teléfono o computadora. Las apps para Windows y Android y el bot de Telegram tendrán aquí su botón al lanzarse.',
    alt: 'Descarga RXN: la app web se instala hoy desde tu navegador; las apps para Windows y Android y el bot de Telegram llegan después.',
  },
  markets: {
    title: 'Mercados de RXN | Todos los perpetuos de Hyperliquid',
    description: 'Precio en vivo, variación 24 h, volumen, interés abierto y financiación de cada perpetuo de Hyperliquid: cripto, acciones, índices, materias primas y divisas.',
  },
} satisfies Messages['meta'];

export default meta;
