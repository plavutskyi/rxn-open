import type { Messages } from '../index.ts';

/** Español: la página de un creador — sus agentes, las versiones de su código, sus activaciones y lo que cobró, se gane o se pierda — y el sello de código abierto. */
const creators = {
  metaTitle: 'Creador {who}: agentes de IA en RXN',
  metaDescription: '{n, plural, one {# agente} many {# agentes} other {# agentes}} de {who} en RXN: las versiones de su código, sus activaciones y lo que el creador cobró de la comisión de RXN, se gane o se pierda.',
  missing: 'Aquí no hay ningún creador',
  eyebrow: 'Creador',
  sub: 'Los agentes que publicó esta billetera, el código que firmó para ellos, sus activaciones y su parte de la comisión de RXN, se gane o se pierda.',
  go: 'Ver los agentes',
  build: 'Crear un agente',
  figures: {
    agents: 'Agentes',
    runs: 'Activaciones',
    running: 'En curso',
    earned: 'Acumulado, se gane o se pierda',
  },

  agents: {
    title: 'Agentes',
    count: '{n, plural, one {# agente} many {# agentes} other {# agentes}}',
    runs: '{n, plural, =0 {Aún sin activaciones} one {# activación} many {# activaciones} other {# activaciones}}',
    running: '{n} en curso',
    lastRun: 'última firmada el {day}',
    earned: 'Acumulado: {usd}, se gane o se pierda',
    withdrawn: 'Retirado el {day}',
    removed: 'Retirado por RXN',
    partial: 'Parte de esta página no se pudo leer ahora: puede mostrar menos de lo que hay.',
  },

  code: {
    title: 'Código',
    open: 'Código abierto',
    none: 'Sin código firmado',
    noneLine: 'Su creador no ha indicado dónde está su código.',
    commit: 'Commit {commit}',
    checkedOn: 'Comprobado el {day}',
    asOf: 'A fecha de {day}',
    cannot: 'RXN no puede comprobar que una activación usara este código: una orden en Hyperliquid lleva la etiqueta del agente, nunca el programa que la colocó.',
    versions: '{n, plural, one {# versión} many {# versiones} other {# versiones}}',
    signed: 'Firmado el {day}',
    runs: '{n, plural, =0 {ninguna activación firmada mientras era el más reciente} one {# activación firmada mientras era el más reciente} many {# activaciones firmadas mientras era el más reciente} other {# activaciones firmadas mientras era el más reciente}}',
    before: '{n, plural, one {# activación firmada} many {# activaciones firmadas} other {# activaciones firmadas}} antes de que hubiera código firmado',
    how: 'Cómo funciona la comprobación',
  },
  checks: {
    matches: 'Comprobado',
    mismatch: 'No coincide',
    missing: 'No encontrado',
    outside: 'Fuera de la rama principal',
    dropped: 'Archivo retirado de la rama',
    limited: 'Límite de GitHub alcanzado',
    unread: 'Sin comprobar',
  },
  checkLines: {
    matches: 'Este commit era público y estaba en el historial de la rama principal del repositorio, y su rxn-agent.json, igual que el de esa rama al comprobarlo, nombraba a este agente y a esta billetera.',
    mismatch: 'El rxn-agent.json de este commit nombraba otro agente u otra billetera.',
    missing: 'No había nada en esta dirección: el repositorio es privado, se movió o ya no existe, GitHub no conoce ese commit en él, o rxn-agent.json no está en su raíz.',
    outside: 'Su rxn-agent.json nombra a este agente y a esta billetera, pero el commit no está en el historial de la rama principal del repositorio: puede estar en otra rama o solo en un fork.',
    dropped: 'Este commit está en el historial de la rama principal del repositorio y su rxn-agent.json nombra a este agente y a esta billetera, pero el archivo de esa rama ya no: se quitó, se cambió o se subió hace solo unos minutos. El commit por sí solo no prueba nada.',
    limited: 'Se alcanzó el límite de GitHub para el servidor de RXN, así que este commit no se comprobó. Fírmalo de nuevo más tarde.',
    unread: 'La fuente no respondió, así que no se comprobó nada.',
  },

  earned: {
    title: 'Acumulado',
    line: 'El {share} de la comisión de RXN que pagaron sus activaciones, se gane o se pierda: una parte de la comisión, nunca de una ganancia. Quien activa estos agentes puede perder.',
    week: 'Semana',
    fee: 'Comisión de RXN',
    share: 'Parte del creador',
    total: 'Todas las semanas registradas',
    none: 'Aún no hay nada acumulado: cada semana se cuenta el lunes siguiente, a partir de las ejecuciones de las activaciones.',
    paid: 'Se paga los lunes en USDC a esta billetera cuando se deben {min} o más, desde el mismo registro que los referidos; si es menos, espera a la semana siguiente. Lo pagado lo ve su dueño en rxn.gg/agents.',
  },

  form: {
    open: 'Código',
    title: 'Firma dónde está su código',
    repo: 'Repositorio público de GitHub',
    commit: 'Hash del commit',
    commitHint: 'Los 40 caracteres completos',
    file: 'En ese commit, dentro de la rama principal del repositorio, el rxn-agent.json de la raíz nombra a este agente y a tu billetera, y se queda en esa rama:',
    sign: 'Firmar',
    badRepo: 'Un repositorio de GitHub: github.com/propietario/nombre.',
    badCommit: 'El hash completo del commit: 40 caracteres, 0–9 y a–f.',
    fine: 'Firmas un mensaje. Sin transacción, sin gas. RXN lee ese único archivo una vez, en el commit y en la rama principal, y pregunta a GitHub si el commit está en esa rama; no puede comprobar qué código usó una activación.',
    done: 'Firmado: {check}.',
    page: 'Tu página de creador',
    latest: 'Último: {repo} en {commit} · {check}',
  },

  errors: {
    versions: 'Este agente tiene {n} versiones firmadas: el máximo que puede guardar un agente.',
    notYours: 'Solo la billetera que publicó este agente puede firmar dónde está su código.',
  },
} satisfies Messages['creators'];

export default creators;
