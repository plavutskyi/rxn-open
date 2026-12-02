/**
 * The teams Hyperliquid's outcome markets name, each as RXN draws it: a monogram — its short name — in the
 * team's own two colours. No crest: a club's badge is its own, and no public source lets RXN show them all; the colours
 * and the letters a fan reads them by are enough to tell two sides apart at a glance. A team not here gets its letters
 * from its name and a pair of colours from RXN's own (`monogramOf`).
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

/** A team: its letters, its main colour and its second. */
type Team = readonly [abbr: string, main: string, second: string];

const TEAMS: Readonly<Record<string, Team>> = {
  // Football (soccer)
  'AC Milan': ['MIL', '#FB090B', '#000000'],
  'AC Sparta Praha': ['SPA', '#A50021', '#FFD700'],
  'AEK Athens': ['AEK', '#FFD100', '#000000'],
  'AS Roma': ['ROM', '#8E1F2F', '#F0BC42'],
  'AZ Alkmaar': ['AZ', '#DB0021', '#FFFFFF'],
  Arsenal: ['ARS', '#EF0107', '#FFFFFF'],
  'Aston Villa': ['AVL', '#670E36', '#95BFE5'],
  'Atletico Madrid': ['ATM', '#CB3524', '#272E61'],
  Barcelona: ['BAR', '#A50044', '#004D98'],
  'FC Barcelona': ['BAR', '#A50044', '#004D98'],
  'Bayer 04 Leverkusen': ['B04', '#E32221', '#000000'],
  'Bayern Munich': ['FCB', '#DC052D', '#0066B2'],
  'FC Bayern Munich': ['FCB', '#DC052D', '#0066B2'],
  'Besiktas JK': ['BJK', '#000000', '#FFFFFF'],
  'Borussia Dortmund': ['BVB', '#FDE100', '#000000'],
  'Bournemouth AFC': ['BOU', '#DA291C', '#000000'],
  'Celtic FC': ['CEL', '#018749', '#FFFFFF'],
  Chelsea: ['CHE', '#034694', '#FFFFFF'],
  'Club Brugge': ['CLU', '#0072CE', '#000000'],
  Como: ['COM', '#0057A8', '#FFFFFF'],
  'Crystal Palace': ['CRY', '#1B458F', '#C4122E'],
  'Dinamo Zagreb': ['DZG', '#0047AB', '#FFFFFF'],
  'FC Porto': ['POR', '#003893', '#FFFFFF'],
  'FC Shakhtar Donetsk': ['SHA', '#F26522', '#000000'],
  'FK Bodo/Glimt': ['BOD', '#FFE600', '#000000'],
  Fenerbahce: ['FEN', '#002D72', '#FFED00'],
  'Ferencvarosi TC': ['FTC', '#00843D', '#FFFFFF'],
  Feyenoord: ['FEY', '#E4002B', '#FFFFFF'],
  Galatasaray: ['GS', '#A90432', '#FDB912'],
  'Inter Milan': ['INT', '#010E80', '#000000'],
  Juventus: ['JUV', '#000000', '#FFFFFF'],
  'LASK Linz': ['LASK', '#000000', '#FFFFFF'],
  'LOSC Lille': ['LIL', '#E01E13', '#20325F'],
  Liverpool: ['LIV', '#C8102E', '#00B2A9'],
  Lyon: ['OL', '#1D3E8F', '#DA291C'],
  'Manchester City': ['MCI', '#6CABDD', '#1C2C5B'],
  'Manchester United': ['MUN', '#DA291C', '#FBE122'],
  Marseille: ['OM', '#2FAEE0', '#FFFFFF'],
  Napoli: ['NAP', '#12A0D7', '#FFFFFF'],
  'PSV Eindhoven': ['PSV', '#ED1C24', '#FFFFFF'],
  'Paris Saint Germain': ['PSG', '#004170', '#DA291C'],
  'Paris Saint-Germain': ['PSG', '#004170', '#DA291C'],
  'RB Leipzig': ['RBL', '#DD0741', '#FFFFFF'],
  'RC Lens': ['RCL', '#FFE600', '#E2001A'],
  'Real Betis': ['BET', '#00954C', '#FFFFFF'],
  'Real Madrid': ['RMA', '#FEBE10', '#00529F'],
  'Real Sociedad': ['RSO', '#0067B1', '#FFFFFF'],
  'SK Slavia Praha': ['SLA', '#E30613', '#FFFFFF'],
  'Sabah Baku': ['SAB', '#00A3E0', '#FFFFFF'],
  'Slovan Bratislava': ['SLO', '#5BC2E7', '#FFFFFF'],
  'Sporting CP': ['SCP', '#008057', '#FFFFFF'],
  Sunderland: ['SUN', '#EB172B', '#FFFFFF'],
  'TSG Hoffenheim': ['TSG', '#1C63B7', '#FFFFFF'],
  'Tottenham Hotspur': ['TOT', '#132257', '#FFFFFF'],
  'UE Tavernes': ['UET', '#1E5AA8', '#FFFFFF'],
  'Valencia CF': ['VAL', '#EE3524', '#000000'],
  'VfB Stuttgart': ['VFB', '#E32219', '#FFFFFF'],
  Viking: ['VIK', '#00843D', '#FFFFFF'],
  'Villarreal CF': ['VIL', '#FFE667', '#005187'],
  // American football
  'Baltimore Ravens': ['BAL', '#241773', '#9E7C0C'],
  'Buffalo Bills': ['BUF', '#00338D', '#C60C30'],
  'Chicago Bears': ['CHI', '#0B162A', '#C83803'],
  'Dallas Cowboys': ['DAL', '#003594', '#869397'],
  'Kansas City Chiefs': ['KC', '#E31837', '#FFB81C'],
  'Los Angeles Rams': ['LAR', '#003594', '#FFA300'],
  'Seattle Seahawks': ['SEA', '#002244', '#69BE28'],
  'Arizona Cardinals': ['ARI', '#97233F', '#000000'],
  'Atlanta Falcons': ['ATL', '#A71930', '#000000'],
  'Carolina Panthers': ['CAR', '#0085CA', '#101820'],
  'Cincinnati Bengals': ['CIN', '#FB4F14', '#000000'],
  'Cleveland Browns': ['CLE', '#311D00', '#FF3C00'],
  'Denver Broncos': ['DEN', '#FB4F14', '#002244'],
  'Detroit Lions': ['DET', '#0076B6', '#B0B7BC'],
  'Green Bay Packers': ['GB', '#203731', '#FFB612'],
  'Houston Texans': ['HOU', '#03202F', '#A71930'],
  'Indianapolis Colts': ['IND', '#002C5F', '#A2AAAD'],
  'Jacksonville Jaguars': ['JAX', '#006778', '#D7A22A'],
  'Las Vegas Raiders': ['LV', '#000000', '#A5ACAF'],
  'Los Angeles Chargers': ['LAC', '#0080C6', '#FFC20E'],
  'Miami Dolphins': ['MIA', '#008E97', '#FC4C02'],
  'Minnesota Vikings': ['MIN', '#4F2683', '#FFC62F'],
  'New England Patriots': ['NE', '#002244', '#C60C30'],
  'New Orleans Saints': ['NO', '#D3BC8D', '#101820'],
  'New York Giants': ['NYG', '#0B2265', '#A71930'],
  'New York Jets': ['NYJ', '#125740', '#FFFFFF'],
  'Philadelphia Eagles': ['PHI', '#004C54', '#A5ACAF'],
  'Pittsburgh Steelers': ['PIT', '#FFB612', '#101820'],
  'San Francisco 49ers': ['SF', '#AA0000', '#B3995D'],
  'Tampa Bay Buccaneers': ['TB', '#D50A0A', '#34302B'],
  'Tennessee Titans': ['TEN', '#0C2340', '#4B92DB'],
  'Washington Commanders': ['WAS', '#5A1414', '#FFB612'],
  // Basketball
  'Boston Celtics': ['BOS', '#007A33', '#FFFFFF'],
  'Cleveland Cavaliers': ['CLE', '#860038', '#FDBB30'],
  'Miami Heat': ['MIA', '#98002E', '#F9A01B'],
  'Minnesota Timberwolves': ['MIN', '#0C2340', '#78BE20'],
  'New York Knicks': ['NYK', '#006BB6', '#F58426'],
  'Oklahoma City Thunder': ['OKC', '#007AC1', '#EF3B24'],
  'Philadelphia 76ers': ['PHI', '#006BB6', '#ED174C'],
  'San Antonio Spurs': ['SAS', '#000000', '#C4CED4'],
  'Atlanta Hawks': ['ATL', '#E03A3E', '#C1D32F'],
  'Brooklyn Nets': ['BKN', '#000000', '#FFFFFF'],
  'Charlotte Hornets': ['CHA', '#1D1160', '#00788C'],
  'Chicago Bulls': ['CHI', '#CE1141', '#000000'],
  'Dallas Mavericks': ['DAL', '#00538C', '#B8C4CA'],
  'Denver Nuggets': ['DEN', '#0E2240', '#FEC524'],
  'Detroit Pistons': ['DET', '#C8102E', '#1D42BA'],
  'Golden State Warriors': ['GSW', '#1D428A', '#FFC72C'],
  'Houston Rockets': ['HOU', '#CE1141', '#000000'],
  'Indiana Pacers': ['IND', '#002D62', '#FDBB30'],
  'Los Angeles Clippers': ['LAC', '#C8102E', '#1D428A'],
  'Los Angeles Lakers': ['LAL', '#552583', '#FDB927'],
  'Memphis Grizzlies': ['MEM', '#5D76A9', '#12173F'],
  'Milwaukee Bucks': ['MIL', '#00471B', '#EEE1C6'],
  'New Orleans Pelicans': ['NOP', '#0C2340', '#C8102E'],
  'Orlando Magic': ['ORL', '#0077C0', '#C4CED4'],
  'Phoenix Suns': ['PHX', '#1D1160', '#E56020'],
  'Portland Trail Blazers': ['POR', '#E03A3E', '#000000'],
  'Sacramento Kings': ['SAC', '#5A2D81', '#63727A'],
  'Toronto Raptors': ['TOR', '#CE1141', '#000000'],
  'Utah Jazz': ['UTA', '#002B5C', '#F9A01B'],
  'Washington Wizards': ['WAS', '#002B5C', '#E31837'],
  // Baseball
  'Atlanta Braves': ['ATL', '#13274F', '#CE1141'],
  'Boston Red Sox': ['BOS', '#BD3039', '#0C2340'],
  'Chicago Cubs': ['CHC', '#0E3386', '#CC3433'],
  'Los Angeles Dodgers': ['LAD', '#005A9C', '#FFFFFF'],
  'Milwaukee Brewers': ['MIL', '#12284B', '#FFC52F'],
  'New York Yankees': ['NYY', '#0C2340', '#FFFFFF'],
  'Philadelphia Phillies': ['PHI', '#E81828', '#002D72'],
  'Tampa Bay Rays': ['TB', '#092C5C', '#8FBCE6'],
  // Esports
  'Bilibili Gaming': ['BLG', '#00A1D6', '#FFFFFF'],
  'Dplus KIA': ['DK', '#0C1B2A', '#E30613'],
  'Gen.G': ['GEN', '#AA8A00', '#000000'],
  'Invictus Gaming': ['IG', '#000000', '#E4002B'],
  'Karmine Corp': ['KC', '#0F1B4C', '#00C2FF'],
  LYON: ['LYN', '#0D1B3E', '#3BA3FF'],
  T1: ['T1', '#E2012D', '#000000'],
  'Top Esports': ['TES', '#E10600', '#FFFFFF'],
};

/** Words that name a club's form, not the club: left out of its letters. */
const FORMS = new Set(['FC', 'CF', 'AFC', 'SC', 'SK', 'AC', 'AS', 'FK', 'JK', 'TC', 'CP', 'RC', 'RB', 'TSG', 'VFB', 'UE', 'CD', 'SV', 'BK', 'IF', 'THE']);

/** RXN's own pairs for a team it has no colours for: deep enough for light letters, none of them a side's green or red. */
const OWN: readonly (readonly [string, string])[] = [
  ['#3A2A6B', '#C9A2FF'],
  ['#14425A', '#5CE1FF'],
  ['#5A2045', '#FF7AC8'],
  ['#3F4A14', '#C8F560'],
  ['#5A3410', '#FFB23F'],
];

export type Monogram = Readonly<{ name: string; text: string; bg: string; ring: string; ink: string }>;

/** Whether a colour is light: dark letters on it, else light. */
function light(hex: string): boolean {
  const n = Number.parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  // Dark letters where they stand out more than light ones: a relative luminance past ~0.2.
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b! > 0.2;
}

/** A name's letters where RXN has none: «Some Club» → «SOM», «New Town Rovers» → «NTR»; a short name as the venue writes it. */
function lettersOf(name: string, short: string | null): string {
  if (short && short.length <= 4) return short.toUpperCase();
  const words = name.replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w && !FORMS.has(w.toUpperCase()));
  if (words.length === 0) return name.slice(0, 3).toUpperCase();
  if (words.length >= 3) return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
  return words[0]!.slice(0, 3).toUpperCase();
}

/** A team's monogram: its own letters and colours where RXN knows them, else letters from its name and a pair of RXN's. */
export function monogramOf(name: string, short: string | null = null): Monogram {
  const team = TEAMS[name.trim()];
  if (team) {
    const [text, main, second] = team;
    return { name, text, bg: main, ring: second, ink: light(main) ? '#0B0A14' : '#FFFFFF' };
  }
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const [bg, ring] = OWN[h % OWN.length]!;
  return { name, text: lettersOf(name, short), bg, ring, ink: '#FFFFFF' };
}

/** Whether RXN has a team's own colours. */
export const knownTeam = (name: string): boolean => name.trim() in TEAMS;
