import type { Messages } from '../index.ts';

const leaderboard = {
  title: 'Clasificación',
  past: 'Resultados pasados, no una promesa.',
  card: {
    kicker: 'TEMPORADA {season} · {metric, select, volume {VOLUMEN} other {PNL}} · {period, select, week {ESTA SEMANA} month {ÚLTIMAS 4 SEMANAS} other {TEMPORADA}}',
  },
  post: '{metric, select, volume {{figure} operados} other {{figure} de PnL}} en RXN {period, select, week {en la semana {week}} month {en las últimas 4 semanas} other {en lo que va de la temporada {season}}}: puesto #{rank} de {of}.',
  sub: 'Temporada {n} · traders de RXN',
  volume: 'Volumen',
  pnl: 'PnL',
  week: 'Semana',
  month: 'Mes',
  season: 'Temporada',
  table: 'Tabla',
  period: 'Periodo',
  search: 'Buscar billetera 0x…',
  searchLabel: 'Buscar una billetera',
  you: 'Tú',
  notOn: 'Aún no estás en esta tabla',
  share: 'Compartir',
  rank: 'Pos.',
  trader: 'Billetera',
  showMore: 'Ver más',
  noMatch: 'Ninguna billetera de esta tabla coincide.',
  noOne: 'Todavía no hay nadie en esta tabla.',
  ranked: '{n} clasificados',
  top: 'Top {shown} de {of}',
  how: 'Cómo se calcula',
  rule1: 'El volumen es lo que operaste a través de RXN. Una semana en la que las reglas de puntos señalaron una décima parte o más de tus propias ejecuciones no cuenta nada.',
  rule2: 'El PnL suma los dólares de cada semana en la que entras en la tabla semanal de PnL, que pide $1,000 en la cuenta, $25,000 operados en RXN, 5 ejecuciones de cierre en 2 días y un apalancamiento nunca superior a 20×.',
  rule3: 'Mes son las últimas cuatro semanas de la temporada; Temporada, todas las semanas hasta ahora. Se actualiza una vez por semana, después de puntuar la semana.',
  rule4: 'Calculado con los datos públicos de Hyperliquid sobre las ejecuciones de RXN.',
  notYetLine: 'Opera en RXN esta semana para estar en las primeras tablas: volumen y PnL.',
  openTerminal: 'Abrir el terminal',
} satisfies Messages['leaderboard'];

export default leaderboard;
