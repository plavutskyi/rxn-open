import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Descuento de referidos de Hyperliquid',
    title: 'El descuento de referidos propio de Hyperliquid',
    line: 'Pon el código {code} para unirte al programa de referidos de Hyperliquid: según sus condiciones, {discount} menos en la comisión de trading propia del exchange en tus primeros {upTo} de volumen. La comisión de RXN no cambia.',
    sees: 'Tu billetera no se abrirá: lo firma la clave de trading que aprobaste en este navegador, igual que firma tus órdenes. Solo puede poner este código, ningún otro.',
    whatLabel: 'Qué hace poner el código',
    what: 'Es el programa de referidos de Hyperliquid, no de RXN. Una acción de Hyperliquid asigna el código {code} a tu cuenta. La mayoría de las billeteras no pueden firmar este tipo de acción de Hyperliquid, así que la firma la clave de trading que aprobaste en este navegador: solo con el código {code} y solo cuando pulsas el botón. No mueve dinero y no se puede cambiar después. Qué órdenes cubre el descuento lo deciden las reglas de Hyperliquid, no RXN; según sus condiciones, Hyperliquid pasa una parte de su propia comisión al dueño del código, RXN. La comisión de RXN en cada orden no cambia.',
    set: 'Poner el código',
    later: 'Ahora no',
    busy: 'Poniendo el código…',
    done: 'Código {code} asignado a tu cuenta de Hyperliquid.',
    errors: {
      KEY: 'La clave de trading de este navegador no firmó. No cambió nada: activa el trading y vuelve a intentarlo.',
      REFUSED: 'Hyperliquid lo rechazó: {detail}',
      SILENT: 'Hyperliquid no respondió. Inténtalo de nuevo en un minuto.',
    },
  },
  fund: {
    title: 'Fondo de premios',
    line: 'Una parte de la comisión propia de Hyperliquid en las operaciones de {traders, plural, one {# trader} many {# traders} other {# traders}} que asignaron el código {code}, del programa de referidos de Hyperliquid. La comisión de RXN no está incluida.',
    in: 'Entrado',
    paid: 'Pagado',
    left: 'Restante',
    atLeast: 'al menos {amount}',
    fine: 'Se lee de Hyperliquid cada pocos minutos. Cada pago es una transferencia que hace RXN, y cada uno figura en la lista.',
    pageFine: 'Las recompensas de arriba salen de la propia comisión de RXN; el fondo de premios sale de una parte de la comisión propia de Hyperliquid, por su programa de referidos. Nada aquí es una promesa de ganancias.',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
