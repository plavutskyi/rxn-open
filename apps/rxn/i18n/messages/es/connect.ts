import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect: conectar tu propio agente. Clave de agente, límites, aprobar, revocar — con las palabras del glosario. */
const connect = {
  metaTitle: 'Conecta tu propio agente a Hyperliquid | RXN',
  metaDescription: 'Conecta tu propio agente de IA a tu cuenta de Hyperliquid. Su clave se queda en tu computadora y nunca puede retirar; tú fijas lo máximo que puede perder, los mercados, el apalancamiento y los días, y el programa de tu agente los respeta. Elimina su clave en Hyperliquid cuando quieras.',
  eyebrow: 'Agentes',
  title: 'Conecta tu agente',
  sub: 'Tu agente opera en tu cuenta de Hyperliquid; su programa respeta los límites que firmas. Su clave se queda en tu computadora y nunca puede retirar.',

  agent: {
    title: 'Tu agente',
    lead: 'Tu agente crea su clave en su propia computadora e imprime un enlace a esta página. Aquí solo llega la dirección de la clave.',
    label: 'Dirección de la clave del agente',
    placeholder: '0x… que imprimió tu agente',
    use: 'Usar esta dirección',
    change: 'Cambiar',
    empty: 'Pega la dirección que imprimió tu agente.',
    key: 'Eso es una clave privada: nunca la pegues en ningún sitio. Aquí va solo la dirección: 0x y 40 caracteres. Crea una clave nueva para tu agente.',
    keyInLink: 'Este enlace llevaba una clave privada. Dala por expuesta: crea una nueva para tu agente.',
    bad: 'Eso no es una dirección: 0x y 40 caracteres.',
    self: 'Esa es la dirección de tu propia billetera. Tu agente necesita una clave propia.',
    check: 'Compara sus últimos {n} caracteres con lo que imprimió tu terminal:',
    mine: 'Esta clave la creé yo, en mi propia computadora',
    warn: 'Los límites los respeta el programa de tu agente, no Hyperliquid. Quien tenga una clave que apruebes puede operar esta cuenta sin ellos: nunca apruebes una dirección que alguien te envió.',
    network: 'Este enlace es para {network}; este sitio opera en {here}. Vuelve a crear el enlace para {here}.',
  },

  wallet: {
    title: 'Tu billetera',
    lead: 'La billetera de la cuenta de Hyperliquid con la que operará tu agente.',
  },

  approve: {
    title: 'Aprueba la clave',
    lead: 'En la página API de Hyperliquid: pega la dirección, ponle cualquier nombre menos RXN (por ejemplo, Claude) y autoriza. Tu billetera firma una vez.',
    open: 'Abrir Hyperliquid',
    copy: 'Copiar dirección',
    copied: 'Copiada',
    waiting: 'Esperando a que Hyperliquid la muestre…',
    check: 'Comprobar de nuevo',
    done: 'Aprobada como «{name}» hasta el {until}.',
    doneUnnamed: 'Aprobada sin nombre hasta el {until}.',
    doneNoEnd: 'Aprobada como «{name}».',
    slots: 'Claves con nombre en tu cuenta: {n} de {max}.',
    full: 'Las {max} claves con nombre están ocupadas. En Hyperliquid, dale a esta clave el nombre de la que reemplaza, o elimina antes una de abajo.',
    rxnName: 'Esta clave está aprobada con el nombre RXN, el de la clave del propio terminal. Ya reemplazó la clave del terminal, y activar el trading allí la reemplazaría a ella. En Hyperliquid, apruébala de nuevo con otro nombre.',
  },

  limits: {
    title: 'Sus límites',
    loss: 'Pérdida máxima',
    other: 'Otra',
    lossBad: 'De {min} a {max}.',
    markets: 'Mercados',
    marketsHint: 'Hasta {max}. Los perpetuos propios de Hyperliquid.',
    leverage: 'Apalancamiento máximo',
    days: 'Durante',
    daysN: '{n, plural, one {# día} many {# días} other {# días}}',
    summary: 'Como máximo {loss} de pérdida — más con un gap o una caída. Hasta {held} en posición, apalancamiento hasta {lev}×, en {markets}, hasta el {until}.',
    sign: 'Firmar los límites',
    busy: 'Esperando a tu billetera…',
    fine: 'Tu billetera firma palabras: no se mueve nada y no cuesta nada.',
    needsApproval: 'Primero aprueba la clave: sus límites terminan con su aprobación.',
    fromLink: 'Límites tomados del enlace: revisa cada uno antes de firmar.',
    refused: 'No se tomó del enlace porque aquí no es una opción: {what, select, loss {pérdida máxima} leverage {apalancamiento máximo} markets {mercados} other {duración}}. En su lugar: {value}.',
  },

  errors: {
    DECLINED: 'Rechazaste la solicitud en tu billetera.',
    ACCOUNT: 'Tu billetera tiene otra cuenta abierta. Cámbiala a {account}.',
    CONTRACT_SIGNER: 'Esta billetera firma como un contrato y un agente no lo aceptaría. Firma con la billetera propia de la cuenta.',
    WALLET: 'Tu billetera no respondió. Inténtalo de nuevo.',
    RULES: 'Estos límites no se pueden firmar. Revísalos e inténtalo de nuevo.',
    READ: 'Hyperliquid no respondió. Reintentando…',
  },

  done: {
    title: 'Dáselo a tu agente',
    lead: 'Firmado. Pega esto donde corre tu agente: comprueba la firma y lo guarda.',
    command: 'Con el servidor MCP de RXN',
    code: 'El código',
    copy: 'Copiar',
    copied: 'Copiado',
    download: 'Descargar {file}',
    file: 'O guarda el archivo en ~/.rxn/mandate.json en la computadora de tu agente.',
    again: 'Firmar otros límites',
  },

  list: {
    title: 'Claves de tu cuenta',
    lead: 'Todas las claves que pueden operar para esta cuenta. Ninguna puede retirar.',
    empty: 'Aún no hay claves.',
    connectFirst: 'Conecta tu billetera para verlas.',
    unnamed: 'Sin nombre',
    mine: 'Este agente',
    rxn: 'RXN en un navegador',
    until: 'hasta el {date}',
    noEnd: 'sin fecha de fin',
    revoke: 'Eliminar en Hyperliquid',
    revokeHow: 'Elimínala en la página API de Hyperliquid: su dirección ya está copiada. Tu billetera firma una vez; esta lista se actualiza sola.',
    rxnOff: 'Desactívala en el terminal.',
  },
} satisfies Messages['connect'];

export default connect;
