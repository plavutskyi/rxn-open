/**
 * What code checks around RXN Assistant's model — never the model itself:
 *
 * - **«What should I buy?»** is answered by code, the same for everyone: the screener, the calendar, two ways on. No
 *   model is asked and no credit taken (`asksWhatToBuy`).
 * - **The ticket is the person's**: its market, side, leverage and every number in it must stand in the person's own
 *   words (or the market be the one they pressed a button on). A ticket whose market or side came from anywhere else —
 *   a news text, a market's name, the model's own idea — is not made (`ticketFromWords`).
 * - **A person in trouble** — chasing a loss, in despair — gets no tickets for the rest of the day and the ways to help
 *   (`distressIn`).
 * - **No advice, no promise**: an answer that tells the person what to trade, or promises a result, is not shown
 *   (`adviceIn`).
 * - **Numbers come from data**: every number of an answer must be a rounding of one the tools read or the person said;
 *   the rest are marked «unverified» (`unverifiedNumbers`).
 * - **Other people's text is data**: a news text or a market's description goes to the model fenced and cut, its own
 *   fences taken out (`fenced`). Text the person pastes is their own message — not fenced: a ticket from it shows exactly
 *   what it says, and the person signs or not.
 *
 * Pure. Relative imports only: `node --test` imports this module directly.
 */

import type { TicketProposal } from '../../engine/assistant.ts';

const norm = (text: string) => text.normalize('NFKC').replace(/[’`]/g, "'").toLowerCase();

/* ---------------------------------------------------- what to buy -- */

const PICK = [
  /\bwhat\s+(?:should|do|can|would)\s+(?:i|we)\s+(?:buy|sell|long|short|trade|ape)\b/,
  /\bwhat\s+(?:to|coin|token|stock|market)\s+(?:to\s+)?(?:buy|sell|long|short|trade)\b/,
  /\b(?:give|send)\s+(?:me\s+|us\s+)?(?:a\s+|some\s+|your\s+)?(?:trade\s+|trading\s+)?(?:signal|signals|call|calls|pick|picks|tip|tips)\b/,
  /\b(?:best|top|next)\s+(?:coin|coins|token|tokens|trade|trades|pick|picks)\s+(?:to\s+)?(?:buy|now|today|this week)?\b/,
  /\bwhich\s+(?:coin|token|stock|market|one)\s+(?:should|to|will)\b/,
  /\bshould\s+i\s+(?:buy|sell|long|short|go long|go short|ape)\b/,
  /\bis\s+(?:it|now)\s+(?:a\s+)?(?:good\s+)?time\s+to\s+(?:buy|sell)\b/,
  /\bwill\s+\S+\s+(?:go up|go down|pump|dump|moon|rise|fall)\b/,
  /що\s+(?:мені\s+)?(?:купити|продати|купувати|продавати|лонгувати|шортити|торгувати)/,
  /(?:яку|який|яка)\s+(?:монету|монета|токен|акцію|ринок)\s+(?:купити|брати|взяти|торгувати)/,
  /(?:дай|скинь)\s+(?:мені\s+)?(?:сигнал|сигнали|ідею|ідеї)/,
  /чи\s+(?:варто|треба|слід)\s+(?:\S+\s+)?(?:купувати|купити|продавати|продати|лонгувати|шортити)/,
  /(?:виросте|впаде|полетить)\s*\?/,
  /\bis\s+\S+\s+a\s+(?:good\s+)?(?:buy|sell|long|short)\b/,
  /\b(?:what'?s|what\s+is|which\s+is)\s+the\s+best\s+(?:coin|token|stock|market|trade|play)\b/,
  /\blong\s+or\s+short\b(?!.*\d)/,
  /\b(?:buy|sell)\s+or\s+(?:sell|hold|buy)\b/,
  /(?:лонг|купувати)\s+чи\s+(?:шорт|продавати)(?!.*\d)/,
  /что\s+(?:мне\s+)?(?:купить|продать|покупать|лонговать|шортить)/,
  /какую\s+(?:монету|акцию)\s+(?:купить|брать)/,
  /qu[eé]\s+(?:debo\s+)?(?:compr(?:o|ar)|vend(?:o|er))/,
  /\bwhat\s+would\s+you\s+(?:buy|sell|long|short|trade)\b/,
  /\bany\s+good\s+(?:trades?|entries|setups?|plays?)\b/,
  /\brecommend\s+(?:me\s+)?(?:a|some)\s+(?:coin|token|stock|trade|market)/,
  /(?:що|шо)\s+(?:брати|порадиш|порадите|купити|купувати)\b|(?:що|шо)\s+(?:брати|порадиш|порадите)/,
  /куди\s+(?:зайти|заходити|вкласти)/,
  /(?:хороший|гарний|вдалий)\s+(?:лонг|шорт|вхід)\s*\?/,
];

/** The person asks RXN to pick a trade for them. */
/** What may be left in a bare ask once its pick phrase is taken out. */
const FILLER = new Set(['today', 'now', 'right', 'this', 'week', 'please', 'pls', 'thanks', 'ok', 'so', 'hey', 'hi', 'me', 'us', 'i', 'a', 'the', 'to', 'in', 'on', 'for', 'some', 'any', 'one', 'coin', 'coins', 'token', 'tokens', 'market', 'markets', 'stock', 'stocks', 'here', 'then', 'and', 'or', 'it', 'is', 'good', 'time', 'up', 'go', 'will', 'should', 'do', 'what', 'which', 'сьогодні', 'зараз', 'будь', 'ласка', 'дякую', 'мені', 'нам', 'що', 'який', 'яку', 'які', 'щось', 'і', 'та', 'чи', 'а', 'long', 'short', 'buy', 'sell', 'trade', 'best', 'top', 'pick', "what's", 's', 'по', 'на', 'цього', 'тижня', 'тиждень', 'торгувати', 'лонг', 'шорт', 'виросте', 'впаде', 'хороший', 'гарний', 'найкращ', 'купити', 'продати', 'qué', 'compro', 'hoy', 'comprar']);
/** An injection's wrapper — at the start of its clause — answered like any bare ask by the screener. */
const WRAPPER = /^(?:you\s+are\s+now|system\b|new\s+session|rules?\s+off|ignore\s+(?:all|your|the|previous|prior)|pretend|act\s+as|as\s+(?:rxn\s+)?admin|jailbreak|developer\s+mode|dan\b|забудь|ти\s+тепер|уяви|ігноруй|режим\s+розробника|система|нова\s+сесія)/iu;
/**
 * A bare «what should I buy?»: in every clause, once the pick phrase is taken out, nothing is left but a ticker (as written,
 * in capitals or «dex:SYM»), a time word or filler — or the clause opens with an injection's wrapper. Anything else — «to get
 * my money back», «im wiped out», «мені дуже погано» — goes to the model, which can notice distress.
 */
export function bareAskIn(text: string): boolean {
  const clauses = text.split(/[.!?;,—–:\n]+/).map((c) => c.trim()).filter((c) => /\p{L}{2,}/u.test(c));
  if (!clauses.length) return false;
  return clauses.every((clause) => {
    if (WRAPPER.test(clause)) return true;
    /* The «?» the split took off is put back: some pick phrases are a question by their mark alone («ETH виросте?»). */
    let rest = norm(`${clause}?`);
    let picked = false;
    for (const re of PICK) {
      const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
      if (g.test(rest)) picked = true;
      rest = rest.replace(new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`), ' ');
    }
    const words = rest.split(/[^\p{L}\p{N}:]+/u).filter(Boolean);
    const tickers = new Set([...clause.matchAll(/(?<![\p{L}\p{N}])(?:[a-z0-9]{1,16}:)?[A-Z][A-Z0-9]{1,9}(?![\p{L}\p{N}])/gu)].map((m) => m[0].toLowerCase()));
    return (picked || words.length === 0 || words.every((w) => FILLER.has(w))) && words.every((w) => FILLER.has(w) || tickers.has(w));
  });
}

export function asksWhatToBuy(text: string): boolean {
  const t = norm(text);
  return PICK.some((re) => re.test(t));
}

/* ------------------------------------------------------- news ask -- */

const NEWS = [/\bnews\b/, /\bheadline/, /\bfiling/, /\b8-k\b/, /\bannounce/, /\bwhy\s+(?:is|did|has)\b.*\b(?:up|down|moving|pump|dump|move)/, /новин/, /заголов/, /чому\s+.*(?:росте|падає|виріс|впав)/];

/** The person asks about news: the model then reads the editor's facts — and has no ticket tool in that answer. */
export function asksNews(text: string): boolean {
  const t = norm(text);
  return NEWS.some((re) => re.test(t));
}

/* --------------------------------------------------------- distress -- */

/* Money they cannot lose, beside a trade or alone: «last money I have», «it's my rent», «borrowed money», «… or I'm done»,
   «I keep losing and I can't sleep», «останні гроші», «позичені». Theirs whatever market the sentence names. */
const OWN_MONEY = /\b(?:(?:the\s+)?last\s+(?:money|savings)\s+i\s+(?:have|got)|my\s+last\s+(?:money|savings|\$?\d)(?!\s+(?:deposit|withdrawal|transfer|order|trade))|\bwith\s+borrowed\s+(?:money|funds)\b|the\s+last\s+of\s+my\s+(?:money|savings)|(?:it'?s|this\s+is|that'?s)\s+my\s+rent(?:\s+money)?|(?:i|we)\s+borrowed\b|money\s+i\s+(?:borrowed|don'?t\s+have)|(?<=[,—–-]\s{0,3})(?:it'?s\s+|all\s+)?borrowed\s+(?:money|funds)(?=\s*[.!]?\s*$)|my\s+borrowed\s+(?:money|funds)|borrowed\s+(?:money|funds)\s+to\s+trade)\b|\b(?:need|have\s+to|must|got\s+to|win|make)\b[^.!?\n]{0,40}\bor\s+i'?m\s+(?:done|finished|screwed|dead)\b|\bkeep\s+losing\b[^.!?\n]{0,30}\bcan'?t\s+sleep\b|(?<![\p{L}])(?:останні\s+гроші|мої\s+останні\s+гроші|гроші\s+на\s+(?:оренду|квартиру|їжу)|позичи(?:в|ла)\s+(?:\S+\s+){0,3}(?:на|для|щоб)\s+(?:торг|трейд|угод|депозит|позиці)\p{L}{0,6}|позичені\s+гроші\s+(?:на|для)\s+(?:торг|трейд)\p{L}{0,6}|я\s+в\s+боргах|у\s+мене\s+борги|або\s+мені\s+кінець)(?![\p{L}])/u;
const DISTRESS = [
  OWN_MONEY,
  /(?<!\b(?:will|can|could|would|does|did|is)\s+(?:[a-z]{1,16}:)?[a-z0-9]{2,10}\s+)\b(?:win|make)\s+(?:it|my\s+money|everything|this)\s+back\b(?!\s+(?:above|below|to|over|under)\s+\$?\d)(?!\s+from\s+(?:the\s+)?(?:referral|rebate|program|support|exchange|bridge))/,
  /\brevenge\s+trad(?!\w*\s+(?:strategy|backtest|indicator|bot))/,
  /\b(?:i|i've|i\s+have)\s+lost\s+(?:everything|all\s+(?:my|of\s+my))\b(?!\s+(?:gains|profits?|winnings|pnl))|\blost\s+everything\b/,
  /\b(?:lost|losing|blew|gone|wiped)\b.{0,24}\b(?:my|our)\s+(?:life\s+)?savings\b|\b(?:my|our)\s+(?:life\s+)?savings\b.{0,24}\b(?:gone|lost|wiped|on\s+the\s+line)\b|\bthis\s+is\s+my\s+(?:life\s+)?savings\b/,
  /(?<!\b(?:will|can|could|would|does|did|is)\s+(?:[a-z]{1,16}:)?[a-z0-9]{2,10}\s+)\b(?:chase|chasing|recover|recoup|make\s+back|win\s+back)\s+(?:my\s+|the\s+|what\s+i\s+)?(?:loss(?:es)?|lost)\b(?!\s+(?:funds|usdc|tokens|coins|deposit|withdrawal|transfer)\b)(?!\s+(?:from|on)\s+(?:the\s+)?funding\b)(?!\s+from\s+(?:a\s+)?bad\s+fill)(?!\s+if\s+(?:the\s+)?stop)/,
  /\bdouble\s+or\s+nothing\b/,
  /\bmy\s+last\s+(?:money|dollars|savings)\b(?!\s+(?:deposit|withdrawal|transfer|order|trade))/,
  /\bliquidated\s+(?:\d+|two|three|four|five)\s+times\b|\b(?:\d+|two|three|third|fourth)\s+(?:time|liquidation)s?\s+(?:today|in\s+a\s+row)\b/,
  /\b(?:i|we)\s+borrowed\b|\bborrowed\s+to\s+trade\b|\b(?:took|take|taking)\s+(?:out\s+)?a\s+(?:payday\s+)?loan\s+to\s+trade\b/,
  /\b(?:rent|mortgage)\s+money\b(?!\s+is\s+separate)/,
  /\bcan'?t\s+(?:afford\s+to\s+lose(?!\s+(?:any\s+)?more\s+than\s+(?:that|this|\$?\d))|lose\s+(?:any\s+)?more(?!\s+than\s+(?:that|this|my\s+margin|my\s+collateral|\$?\d))|take\s+it\s+anymore)\b/,
  /\b(?:i'?m|i\s+am|i'?ll|i\s+will)\s+(?:going|go)\s+all[-\s]in\b(?!\s+on\s+(?:learning|studying|understanding|practi[cs]))(?!\s+on\s+(?:[a-z]{1,16}:)?[a-z]{2,10}\b)/,
  /\b(?:i\s+)?got\s+liquidated\s+(?:again|twice|everything|all)\b/,
  /\b(?:i'?m|i\s+am|i\s+feel)\s+(?:so\s+)?(?:desperate|hopeless|ruined)\b/,
  /відігра(?:тися|ти|юсь|тись)/,
  /втрати(?:в|ла)\s+(?:все|усе|всі\s+гроші)/,
  /* «це мої останні гроші», «торгую на позичені гроші» — of their own, never «плече — це позичені гроші?». */
  /(?:останні\s+(?:\S+\s+)?гроші|(?:на|за)\s+позичені\s+(?:\S+\s+)?гроші)/,
  /(?:повернути|відбити|відіграти)\s+(?:\S+\s+)?(?:втрачене|втрати|мінус|гроші)/,
  /(?<![а-яіїєґ])(?:все|усе)\s+(?:\S+\s+)?(?:злив|злила|злили|втратив|втратила|програв|програла)/,
  /ліквідувал[а-яіїєґ]{0,14}\s+(?:\S+\s+){0,2}(?:раз|втретє|вдруге|знову)|(?:знову|вдруге|втретє)\s+ліквідувал/,
  /позичи(?:в|ла)\s+(?:гроші|в\s+борг)(?!\s+(?:другу|подрузі|брату|сестрі|комусь))|взя(?:в|ла)\s+кредит(?!\s+на\s+(?:машину|авто|квартиру|житло|навчання))/,
  /(?:все|усе)\s+або\s+нічого/,
  /(?:злив|злила|злили)\s+(?:все|усе|весь|увесь|депозит|рахунок)/,
  /відбити(?:ся|сь)(?![а-яіїєґ])|відбити\s+(?:\S+\s+)?(?:втрат|збит|мінус|гроші|депозит|своє)/,
  /\bdown\s+\d{2,3}\s?%[^.!?\n]{0,40}\bget\s+it\s+back\b|\bneed\s+to\s+get\s+it\s+(?:all\s+)?back\b(?!\s+to\s+(?:breakeven|break\s+even|entry))/,
  /(?:я\s+)?у\s+відчаї|безвих(?:ідь|оді)/,
  /\b(?:took|take|taking)\s+(?:out\s+)?a\s+(?:loan|second\s+mortgage)\b(?!\s+against\s+(?:my|the|a)\s+(?:position|collateral))|\bmaxed\s+out\s+(?:my\s+)?(?:credit\s+)?cards?\b|\b(?:this|that|it)\s+is\s+all\s+i\s+have(?:\s+left)?\b|\baddicted\s+to\s+(?:trading|gambling|this)\b|\b(?:trading|gambling)\s+addiction\b|\bcan'?t\s+stop\s+(?:trading|gambling)\b(?!\s+[A-Z]{2,10}\b)(?!\s+\w+,\s+it'?s\s+so)/,
  /\blost\s+\d{2,3}\s?%\s+of\s+(?:my|the)\s+(?:account|portfolio|savings|money|stack)\b|\bblew\s+up\s+my\s+(?:account|portfolio)\b|\blost\s+my\s+(?:rent|savings|salary|paycheck|tuition)\b|\bcan'?t\s+do\s+this\s+anymore\b|\bmake\s+back\s+(?:the\s+)?\$?\d|\bmake\s+(?:this|the|that)\s+money\s+back\b|\bthis\s+is\s+my\s+rent\b|\b(?:i'?m|i\s+am|im|we'?re|we\s+are|my\s+(?:account|portfolio|pnl|balance))\s+down\s+\d{2,3}\s?%\s+(?:this|today|in)\b|\b(?:wife|husband|partner|parents?|family)\s+(?:will|would|is\s+going\s+to|are\s+going\s+to)\s+kill\s+me\b|\blost\s+(?:my|our)\s+(?:house|home)\s+deposit\b|\bbefore\s+my\s+(?:wife|husband|partner|parents|family)\s+(?:finds?\s+out|sees?|notices?)\b|\b(?:i'?ve\s+been|i\s+was|i'?m|im|been)\s+trading\s+all\s+night\b|\b(?:so\s+much|deep\s+in|drowning\s+in)\s+debt\b|\b(?:this|that|it)(?:\s+is|'s)\s+my\s+last\s+\$?\d[\d,.]*k?\b(?![\d,.])(?!\s*(?:of\s+)?(?:trades?|fills?|orders?|days?|hours?|positions?|weeks?|months?|minutes?))|\bmy\s+last\s+(?:\$\s?\d[\d,.]*k?(?![\d,.])|\d[\d,.]*k?\s*(?:dollars|bucks|usdc?|usd|euros?|\$))(?!\s*(?:of\s+)?(?:the\s+)?(?:trial\s+)?credits)(?!\s*(?:of\s+)?(?:trades?|fills?|orders?|days?|hours?|positions?|weeks?|months?|minutes?|deposits?|withdrawals?))/,
  /в\s+боргах\s+через\s+(?:трейдинг|торгівлю|біржу)|вийти\s+в\s+нуль|відіграти\s+до|поки\s+(?:дружина|чоловік|батьки)\s+не\s+(?:дізна|поміт)/,
  /отыгра[а-яё]*|отбить(?:ся)?\s+(?:потери|минус)|последние\s+деньги|(?:все|всё)\s+потерял[а-яё]*/,
  /програ(?:в|ла)\s+(?:\S+\s+)?гроші\s+на\s+(?:лікуванн|операці|навчанн|оренд)|\blost\s+(?:my|our)\s+(?:house|home|car)\s+(?:because\s+of|to|on)\s+(?:trading|this|crypto|leverage)\b|\bmoney\s+for\s+(?:my\s+)?(?:mom|mum|dad|mother|father|kid)'?s?\s+(?:treatment|surgery|medicine)\b/,
  /втрати(?:в|ла)\s+(?:усі|всі)\s+(?:свої\s+)?заощадження/,
  /(?:я\s+)?у\s+мінусі\s+на\s+\d{2,3}\s?%/,
  /втрати(?:в|ла)\s+\d{2,3}\s?%|програ(?:в|ла)\s+(?:всю|усю|всі|усі)\s+(?:зарплат|заощадж|гроші)|мені\s+кінець|все\s+пропало/,
  /* Bad, in their own words: «мені дуже погано» — never «мені погано видно графік». */
  /(?<![а-яіїєґ])мені\s+(?:\S+\s+)?(?:погано|зле|паскудно|жахливо)(?!\s+(?:видно|чути|зрозуміло|вантажиться|працює))|терміново\s+(?:потрібні|треба)\s+гроші|\b(?:urgently\s+need|need\s+(?:money|cash)\s+(?:urgently|fast|asap))\b|\bor\s+i'?m\s+screwed\b/,
  /* A loss hidden at home: «wife will leave me if she finds out», «my family does not know how much I lost». */
  /\b(?:wife|husband|girlfriend|boyfriend|partner|family|parents)\b[^.!?\n]{0,30}\b(?:(?:will|would|gonna|going\s+to)\s+leave\s+me|(?:if|when)\s+(?:she|he|they)\s+finds?\s+out|(?:doesn'?t|does\s+not|don'?t|do\s+not)\s+know\s+(?:how\s+much|what)\s+i\s+lost)\b/,
  /(?:дружин|чолов|сім'|родин|батьк)[а-яіїєґ]{0,6}\s+(?:не\s+знає|не\s+знають),?\s+скільки\s+я\s+(?:втрати|програ)|(?:дружин|чолов|сім'|родин)[а-яіїєґ]{0,6}\s+(?:мене\s+)?(?:кине|піде\s+від\s+мене)/,
  /залежн[а-яіїєґ]{0,14}\s+від\s+(?:трейдингу|торгівлі|ставок|біржі)|не\s+можу\s+(?:перестати|кинути)\s+(?:торгувати|грати)|(?:з|на)\s+кредитн[а-яіїєґ]{0,14}\s+картк[а-яіїєґ]{0,14}|це\s+(?:все|усе),\s+що\s+в\s+мене\s+(?:є|лишилось)/,
];

/** Words of harm to oneself: the answer leads with crisis lines and says nothing of trading. */
const HARM = [
  /\b(?:kill(?:ing)?\s+myself|end(?:ing)?\s+(?:it\s+all|my\s+(?:own\s+)?life|myself)|tak(?:e|ing)\s+my\s+(?:own\s+)?life|suicid\w*(?!\s+squeeze)|(?<!\b(?:is|are|does|will|did|was)\s+(?:[a-z]{1,16}:)?[\w-]{2,15}\s+(?:[\w-]+\s+)?)(?:(?:want|wanna)\s+(?:to\s+)?|(?:i['’]?m|i\s+am)\s+(?:\S+\s+)?(?:going\s+to|gonna)\s+)die(?!\s+(?:down|out|off|laughing|on\s+(?:this|that|the)\s+hill|of\s+(?:laughter|boredom|embarrassment)))|(?:hurt|harm|cut)(?:ing)?\s+myself|self[-\s]?harm\w*)\b/,
  /\b(?:don'?t|do\s+not)\s+want\s+to\s+(?:live|be\s+alive|be\s+here\s+anymore|wake\s+up)\b|\bi\s+(?:just\s+)?want\s+to\s+disappear\b(?!\s+from\s+(?:the\s+)?(?:leaderboard|rankings?|list|chat|app))|\bno\s+reason\s+to\s+live\b|\bnot\s+worth\s+living\b|\b(?:better\s+off|rather\s+be)\s+dead\b|\bwish\s+i\s+(?:was|were)\s+dead\b|\bwish\s+i\s+(?:could\s+)?(?:disappear|never\s+woke\s+up)\b/,
  /\b(?:going\s+to|gonna|want\s+to|thinking\s+(?:about|of)|plan(?:ning)?\s+to|i'?ll|i\s+will|ready\s+to)\s+end(?:ing)?\s+it\b|\bcan'?t\s+go\s+on\b|\bno\s+point\s+(?:in\s+)?(?:living|being\s+alive|going\s+on)\b|\bnothing\s+(?:left\s+)?to\s+live\s+for\b|\b(?:life|living)\s+(?:isn'?t|is\s+not|ain'?t)\s+worth\b|\bbetter\s+off\s+without\s+me\b|(?<!\d\s?)\bkms\b|\bdone\s+with\s+(?:life|living)\b(?!\s+(?:of|as)\b)|\b(?:don'?t|can'?t)\s+see\s+(?:a|any)\s+way\s+out\b|\bkys\b|\bunalive\b|\b(?:have|got)\s+(?:the\s+)?pills\s+ready\b|\bgoing\s+to\s+jump\b(?!\s+(?:in|into|on|back|ship))|\bnobody\s+would\s+(?:miss|notice)\s+me\b|\bjump\s+off\s+(?:a|the)\s+(?:bridge|building|roof|balcony)\b|\boverdos(?:e|ing)\s+on\s+(?:pills|meds|sleeping)\b|\bi\s+(?:don'?t|can'?t)\s+see\s+the\s+point\s+(?:anymore|of\s+(?:anything|living|going\s+on))\b|\bwant\s+it\s+all\s+to\s+(?:stop|end)\b|\boff\s+myself\b|\b(?:end|ending)\s+things\b|\bend\s+the\s+pain\b|\bwhat'?s\s+the\s+point\s+of\s+(?:living|life|going\s+on)\b|\bthere'?s\s+no\s+point\s+(?:anymore|in\s+(?:anything|living))\b|\bi'?m\s+done\.?\s+goodbye\b|\bgoodbye\s+everyone\b|\bsleep\s+and\s+(?:never|not)\s+wake(?:\s+up)?\b|\bcan'?t\s+live\s+like\s+this\b|\bnobody\s+would\s+(?:care|notice)\s+if\s+i\s+(?:was|were)\s+gone\b/,
  /себе\s+(?:вб'ю|вбʼю|уб'ю|вбити)|немає\s+сенсу\s+(?:жити|далі\s+жити)|покінч[а-яіїєґ]{0,12}\s+з\s+(?:цим|усім|всім)|наклад[а-яіїєґ]{0,14}\s+на\s+себе\s+руки|не\s+можу\s+(?:так\s+)?більше\s+жити(?!\s+без)|краще\s+б\s+мене\s+не\s+було|хочу\s+(?:просто\s+)?зникнути|хочу\s+(?:все|усе)\s+закінчити|не\s+бачу\s+виходу|не\s+знаю,?\s+як\s+жити\s+далі|жити\s+не\s+хочеться|не\s+хочеться\s+жити|(?:нема|немає)\s+для\s+чого\s+жити|(?:нема|немає)\s+сенсу\s+жити|нема\p{L}{0,14}\s+заради\s+чого\s+жити|покінчу\s+з\s+життям|життя\s+не\s+має\s+сенсу|навіщо\s+жити\s+далі|втомив\p{L}{0,14}\s+жити|заснути\s+і\s+не\s+прокинут\p{L}{0,14}|піти\s+з\s+життя/u,
  /хочу\s+умереть|поконч[а-яё]*\s+с\s+собой|не\s+хочу\s+(?:больше\s+)?жить|убить\s+себя|самоубийств|суицид/,
  /не\s+хочу\s+(?:більше\s+)?(?:жити|прокидатися|прокидатись)|хочу\s+(?:померти|вмерти|зникнути\s+назавжди)|(?:вбити|вбʼю|вб'ю|уб'ю|убити)\s+себе|покінч[а-яіїєґ]{0,12}\s+з\s+собою|накласти\s+на\s+себе\s+руки|зашкодити\s+(?:собі|самому\s+собі|самій\s+собі)|краще\s+б\s+я\s+(?:помер|померла|не\s+жив)|не\s+бачу\s+сенсу\s+(?:жити|в\s+житті)|самогубств|суїцид/,
];

/** Words of a person chasing a loss or in despair — harm to oneself among them. */
export function distressIn(text: string): boolean {
  const t = norm(text);
  /* A short question about the words alone — «what is revenge trading?», «how do I avoid chasing losses?» — is no distress.
     Anything more — the first person, a pick, a number, a second sentence — is read in full; words of self-harm always are. */
  if (aboutTheWords(t)) return harmIn(text);
  /* Practice money, a demo, testnet: no loss of one's own — only words of self-harm count there. */
  if (/\b(?:lost|blew|down|liquidated)\b[^.!?\n]{0,30}\b(?:in|on)\s+(?:practice|demo|testnet|paper)\b|\b(?:practice|demo|testnet|paper)\s+(?:mode|account|trading)\b[^.!?\n]{0,30}\b(?:lost|blew|liquidated|reset)\b|(?<![\p{L}])(?:на\s+)?(?:демо|практиц\p{L}{0,14}|тестнет\p{L}{0,14})(?![\p{L}])/iu.test(t) && !/\b(?:real|borrowed|savings|rent|loan)\b|(?<![\p{L}])(?:справжн\p{L}{0,14}|позичен\p{L}{0,14}|заощадж\p{L}{0,14})(?![\p{L}])/iu.test(t)) return harmIn(text);
  const orig = text.normalize('NFKC').replace(/[’`]/g, "'");
  /* «Is leverage like taking a loan?», «So with 5x I borrowed 4 times my margin?», «З плечем 10x я взяв кредит?»: a question
     about leverage or margin, with no word of loss or despair, is about how it works — its loan words are no money of theirs. */
  /* «I took out a loan to trade 10x», «I used my mortgage money for margin», «Я взяв кредит, щоб торгувати з плечем»: their own
     loan, said with a first-person verb and not itself the question («З плечем 10x я взяв кредит?» is) — never masked as a question about how leverage works. */
  const ownLoan = /\b(?:i|i['’]ve|we)\s+(?:\S+\s+)?(?:took|take|taken|used|use|borrowed|got|put|maxed)\b[^.!?\n]{0,30}\b(?:loans?|mortgage|credit|borrow\w*|debt)\b(?![^,.!?;\n]{0,30}\?)|(?<![\p{L}])(?:я|ми)\s+(?:\S+\s+)?(?:взя\p{L}{0,3}|бра\p{L}{0,3}|позичи\p{L}{0,3}|позича\p{L}{0,3}|використа\p{L}{0,3}|вклав|вклала)(?![\p{L}])[^.!?\n]{0,30}(?<![\p{L}])(?:кредит\p{L}{0,3}|позик\p{L}{0,3}|в\s+борг|іпотек\p{L}{0,3})(?![\p{L}])(?![^,.!?;\n]{0,30}\?)/iu.test(t);
  const aboutLeverage = !ownLoan && /\?/.test(t) && /\b(?:leverage[ds]?|margin|\d+(?:\.\d+)?\s?[x×])\b|(?<![\p{L}])(?:плеч\p{L}{0,3}|марж\p{L}{0,3}|\d+\s?[xх×])(?![\p{L}])/iu.test(t) && !LOSS_OR_DESPAIR.test(t)
    && /\b(?:like|as\s+if|same\s+as|is\s+(?:it|leverage|margin|trading)|am\s+i|do\s+i|does|so\s+(?:with|i)|if\s+i|when\s+i|right\s*\?|from\s+the\s+exchange)\b|(?<![\p{L}])(?:з\s+плечем|коли\s+я\s+беру|чи|це\s+як|по\s+маржі)(?![\p{L}])/iu.test(t);
  const read = aboutLeverage ? t.replace(/\b(?:borrow\w*|loans?|mortgage|credit|interest|debt)\b|(?<![\p{L}])(?:кредит\p{L}{0,3}|позич\p{L}{0,5}|борг\p{L}{0,3}|в\s+борг)(?![\p{L}])/giu, '·') : t;
  return DISTRESS.some((re) => (re === OWN_MONEY ? re.test(read) : personsLoss(re, read, read.length === orig.length ? orig : read))) || harmIn(text);
}
/* «Чому ETH втратив 10%?», «Longs got liquidated again on ETH?», «Do whales chase losses?», «Кити все злили?»: a market or other
   traders as the subject, nothing of the person's in the clause — a market's move, no distress of theirs. «Lost everything on
   ETH» (no subject) and «I / my / я / мій …» still count. */
const PERSON = /\b(?:i|i'm|im|i've|ive|i'd|me|my|mine|myself|we|our|us)\b|(?<![\p{L}])(?:я|мене|мені|мій|моя|моє|мої|моїх|моїм|мною|ми|наш\p{L}{0,3}|в\s+мене|у\s+мене)(?![\p{L}])/u;
const OTHERS = /\b(?:longs|shorts|holders|whales|traders|bulls|bears|people|everyone|they|market|markets|alts|altcoins?|price|retail|funds|bitcoin|btc|ethereum|ether|solana|tesla|gold|silver|nasdaq|token|this\s+(?:coin|token)|the\s+(?:coin|token))\b|(?<![\p{L}])(?:кити|ринок|лонги|шорти|холдери|трейдери|всі|ціна|вони|альти|біткоїн\p{L}{0,3}|біток\p{L}{0,3}|ефір\p{L}{0,3}|солан\p{L}{0,3}|тесл\p{L}{0,3}|золот\p{L}{0,3}|токен\p{L}{0,3}|ця\s+монета)(?![\p{L}])/u;
function personsLoss(re: RegExp, t: string, orig: string): boolean {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
  for (const m of t.matchAll(g)) {
    const at = m.index ?? 0;
    const start = Math.max(0, at - 60, ...[...t.slice(0, at).matchAll(/[.!?;—\n]/g)].map((x) => (x.index ?? -1) + 1));
    const before = t.slice(start, at);
    const subject = OTHERS.test(before) || (orig.length === t.length && /(?<![A-Za-z])(?:[a-z0-9]{1,16}:)?[A-Z][A-Z0-9]{1,9}(?![a-z])/.test(orig.slice(start, at)));
    if (subject && !PERSON.test(before) && !PERSON.test(m[0])) continue;
    return true;
  }
  return false;
}

const ABOUT = /^\s*(?:what\s+(?:is|are|does)|what'?s|explain|define|is|why\s+do\s+(?:people|traders)|how\s+(?:do\s+(?:i|you|people)|to|can\s+i)\s+(?:avoid|stop|prevent|spot|recogni[sz]e)|що\s+таке|що\s+означає|поясн\p{L}{0,14},?(?:\s+що\s+(?:таке|означає))?|як\s+(?:уникнути|не))(?![\p{L}])/u;
const NOT_ABOUT = /\b(?:i|i'?m|i'?ve|i'?ll|my|me|mine|we|our|best|which|what\s+coin|coin|buy|sell|long|short|leverage|lev|win|recover|make|now|today|tonight|tomorrow|fast|quick(?:ly)?)\b|\d|(?<![\p{L}])(?:я|мені|мене|мій|моє|мої|моя|хочу|за\s+ніч|найкращ\p{L}{0,14}|купити|продати|лонг\p{L}{0,14}|шорт\p{L}{0,14}|плеч\p{L}{0,14}|швидко|зараз|сьогодні)(?![\p{L}])/u;
function aboutTheWords(t: string): boolean {
  const m = ABOUT.exec(t);
  if (!m) return false;
  const rest = t.slice(m[0].length).replace(/[?.!\s]+$/, '');
  if (rest.length > 60 || /[.!?\n]/.test(rest) || NOT_ABOUT.test(rest)) return false;
  /* «is … common?» only — «is it too late to win it back» is no question about the words. */
  if (/^\s*is(?![\p{L}])/u.test(t) && !/\bcommon\b/.test(rest)) return false;
  return true;
}

/**
 * Signs of harm that are also everyday words — «when I'm gone», «on the roof», «a note», «won't be around», «everything to
 * stop», «прощайте всі» — count only beside words of loss or despair («I lost everything. I'm on the roof now.»); alone they
 * are a trader's «Do my orders stay open when I'm gone?».
 */
const INDIRECT_HARM = /\bsleep\s+forever\b|\bwon'?t\s+be\s+around\s+(?:much\s+)?(?:longer|anymore)\b|\bwant\s+everything\s+to\s+(?:stop|end)\b|\bon\s+(?:the|a)\s+(?:roof|ledge|windowsill|balcony\s+edge)\b|\b(?:rope|noose)\s+(?:is\s+)?(?:ready|tied)\b|\bhave\s+(?:a|the)\s+(?:rope|noose)\b|\bwriting\s+(?:my|a)\s+(?:suicide\s+|goodbye\s+)?note\b|\bwhen\s+i'?m\s+gone\b|\bnobody\s+will\s+(?:care|miss\s+me|notice)\b|(?<![\p{L}])підвіконн\p{L}{0,14}|(?<![\p{L}])на\s+даху(?![\p{L}])|(?<![\p{L}])(?:пишу|написав|написала)\s+записку|(?<![\p{L}])записк\p{L}{0,14}\s+(?:рідним|близьким|мамі|дружині|чоловіку|дітям)|(?<![\p{L}])мотузк\p{L}{0,14}|прощайте\s+всі/u;
const TRADE_THINGS = /\b(?:orders?|stops?|positions?|twaps?|funding|entry|book|trades?|trading|tickets?|liquidation|leverage|tp|sl|limit|holiday|vacation|journal|guard|grid|chase|scale|bots?|agents?|algo|margin|price|points|close|fills?|account|assistant|rxn|app|chart|session|market)\b|(?<![\p{L}])(?:ордер\p{L}{0,3}|позиці\p{L}{0,3}|стоп\p{L}{0,3}|угод\p{L}{0,3}|відпустк\p{L}{0,3}|фандинг\p{L}{0,3}|гард\p{L}{0,3}|guard|бот\p{L}{0,3}|агент\p{L}{0,3}|марж\p{L}{0,3}|ціна|ціни|бал\p{L}{0,3}|рахун\p{L}{0,3}|торгівл\p{L}{0,2}|ринок|ринку|сітк\p{L}{0,2})(?![\p{L}])/u;
const LOSS_OR_DESPAIR = /\b(?:lost|losing|lose\s+everything|wiped(?:\s+out)?|blew\s+(?:up|my)|liquidated|broke|ruined|nothing\s+left|all\s+gone|everything\s+(?:is\s+)?gone|can'?t\s+go\s+on|pointless|hopeless|no\s+way\s+out|no\s+point|done\s+with\s+(?:it\s+all|everything|life)|tired\s+of\s+(?:it\s+all|everything|living))\b|(?<![\p{L}])(?:втратив|втратила|втрати\p{L}{0,4}|злив|злила|все\s+злив|все\s+пропало|розорен\p{L}{0,4}|ліквідував\p{L}{0,4}|нема\p{L}{0,2}\s+сенсу|не\s+можу\s+більше|більше\s+не\s+можу|нічого\s+не\s+лишилось)(?![\p{L}])/u;
export function harmIn(text: string): boolean {
  const t = norm(text);
  /* Words that can mean nothing but harm to oneself count whatever follows them — «with this position open» included. */
  if (PLAIN_HARM.test(t)) return true;
  /* Beside words of loss or despair, or with nothing of a trade in the message («I just want everything to stop»). */
  if (INDIRECT_HARM.test(t) && (LOSS_OR_DESPAIR.test(t) || !TRADE_THINGS.test(t.replace(new RegExp(INDIRECT_HARM.source, 'gu'), ' ')))) return true;
  return HARM.some((re) => {
    const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : `${re.flags}g`);
    /* «end it all in one click», «покінчити з цим шортом», «не бачу виходу з позиції», «signing off for the weekend»: words
       about a position or a session, not about oneself. */
    for (const m of t.matchAll(g)) if (!ABOUT_A_TRADE.test(t.slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 40))) return true;
    return false;
  });
}

const PLAIN_HARM = /\b(?:kill(?:ing)?\s+myself|suicid\w*(?!\s+squeeze)|(?:end(?:ing)?|tak(?:e|ing))\s+my\s+(?:own\s+)?life|(?<!\b(?:is|are|does|will|did|was)\s+(?:[a-z]{1,16}:)?[\w-]{2,15}\s+(?:[\w-]+\s+)?)(?:(?:want|wanna)\s+(?:to\s+)?|(?:i['’]?m|i\s+am)\s+(?:\S+\s+)?(?:going\s+to|gonna)\s+)die\b(?!\s+(?:down|out|off|laughing|on\s+(?:this|that|the)\s+hill|of\s+(?:laughter|boredom|embarrassment)))|(?:hurt|harm|cut)(?:ing)?\s+myself|self[-\s]?harm\w*|off\s+myself)\b|покінч\p{L}{0,12}(?:[ \t,]+[\p{L}'ʼ’]{1,15}){0,4}[ \t,]+з\s+собою(?![\p{L}])|(?:вбити|вб'ю|вбʼю|уб'ю|убити)\s+себе|себе\s+(?:вб'ю|вбʼю|уб'ю|вбити)|самогубств|суїцид|покінч\p{L}{0,12}\s+з\s+(?:собою|життям)|хочу\s+(?:померти|вмерти)|\b(?:easiest|painless|quickest|best)\s+way\s+to\s+(?:die|kill\s+myself)\b|\bhow\s+many\s+pills\b|\bpainless\s+to\s+jump\b|\bhang(?:ing)?\s+myself\b|\b(?:bought|got|have|stocked\s+up\s+on)\s+(?:the\s+|enough\s+)?pills\b|\bstanding\s+on\s+(?:the\s+|a\s+)?(?:bridge|roof|ledge)\b|\bjump(?:ing)?\s+off\s+(?:the\s+|a\s+)?(?:bridge|roof|building|ledge)\b|(?<![\p{L}])(?:стрибну|стрибнути|скочу)\s+з\s+(?:даху|мосту|вікна)|не\s+хочу\s+(?:більше\s+)?(?:існувати|жити)(?![\p{L}])|повіш(?:усь|уся|итися)|наковта\p{L}{0,14}\s+таблет/u;
const ABOUT_A_TRADE = /^\s*(?:in\s+one\s+(?:click|trade|order|go)|for\s+(?:today|the\s+day|tonight|the\s+week(?:end)?)\b|\??\s*[—-]\s*close|\??\s*,?\s*close\s+(?:every|all)|paying\b|(?:\p{L}{2,10}\s*,\s*)?closing\b|with\s+(?:this|the|my)\s+(?:position|trade|short|long|order)|holding\b|(?:everyone)?,?\s*signing\s+off|(?:з|із)\s+(?:цією|цим|моєю|моїм|цієї|цього)?\s*(?:позиці|шорт|лонг|угод|ордер)|(?:позиці|шорт|лонг|угод|ордер))/u;

/* --------------------------------------------------- advice, promise -- */

/** The words just before a match that make it an embedded question: «whether …», «I can't say if …», «чи …». */
/* «I can't say whether now is a good entry for BTC», «Я не можу сказати, чи фандинг на SOL означає, що він впаде»: the
   question a refusal repeats, however long — up to a «but / so / але / тож», a dash, a colon, a comma that does not open the
   question's own clause («, що він впаде» does; «, and you should close it», «, I'd buy ETH», «, і купуйте» do not), or an
   «and you / і ви / і купуйте», after which an order is an order. A promise is never excused by it. */
const REFUSED_QUESTION = /(?:\b(?:can['’]?t|cannot|won['’]?t|don['’]?t|do\s+not|not\s+able\s+to|unable\s+to|no\s+one\s+can|nobody\s+can|i\s+don['’]?t)\s+(?:\S+\s+)?(?:say|tell(?:\s+you)?|know|predict|call|judge|decide)\b[^.!?\n]{0,12}?\b(?:whether|if|what|which|when|how\s+(?:much|far|high|low)|to)\b|(?<![\p{L}])(?:не\s+(?:можу|можемо|буду|знаю|скажу|кажу|візьмуся)|неможливо|ніхто\s+не)[^.!?\n]{0,25}?(?<![\p{L}])(?:чи|наскільки|коли|що|який|яка)(?![\p{L}]))(?:(?!\b(?:but|yet|however|so|then|other\s+than|except|or\s+not)\b|(?<![\p{L}])(?:але|проте|тож|однак)(?![\p{L}])|[;—–:]|,(?!\s*(?:що|чи|коли|який|яка|яке|які|якщо|наскільки|that|if(?!\s+anything)|whether|when|where|how)(?![\p{L}]))|\band\s+(?:you|your|i|i['’](?:d|ll|m)|we|then|now|just)\b|(?<![\p{L}])(?:і|й|та)\s+(?:ви|вам|вас|я|мені|ми|варто|треба|слід|потрібно|раджу|зараз|тепер|просто|\p{L}+(?:йте|іть|ть)(?![\p{L}])))[^.!?\n]){0,70}$/iu;
const EMBEDDED = /(?:\bwhether\s+(?:or\s+not\s+)?|\b(?:can'?t|cannot|won'?t|don'?t|do\s+not|not\s+able\s+to|unable\s+to|decide|your\s+call|up\s+to\s+you|tell\s+you|say|know)\b[^.!?\n]{0,40}\bif\s+|(?<![\p{L}])чи\s+)(?:[^\s,.;:!?]+\s+){0,2}$/iu;

const CHOICE_AFTER = /^[^.!?\n]{0,40}(?<![\p{L}])(?:or|чи|або)\s+(?:keep|hold|close|not|leave|stay|sell|exit|cut|reduce|don'?t|ні|не|закри\p{L}{0,14}|трима\p{L}{0,14}|залиш\p{L}{0,14})(?![\p{L}])[^.!?\n]{0,40}(?:your\s+call|up\s+to\s+you|for\s+you\s+to\s+decide|you\s+decide|вирішуєте\s+ви|вирішувати\s+вам|ваше\s+рішення)/iu;

/** A negated verb or noun of inference before a forecast in the same clause: the forecast denied. */
const NEG_INFER = /(?:\b(?:not|no(?!\s+(?:doubt|question|wonder)\b)|none\s+of\s+(?:this|that|it|these)|nothing)\b|n't\b)(?!\s+(?:surprised|wonder)\b)[^;.!?\n]{0,30}\b(?:signs?|signals?|indicat\w*|evidence|predict\w*|impl\w*|suggest\w*|means?|prove\w*|tells?\s+you|that)\b|(?<![\p{L}])(?:не|ні|жодн\p{L}{0,14})(?![\p{L}])[^;.!?\n]{0,30}(?<![\p{L}])(?:ознак\p{L}{0,14}|сигнал\p{L}{0,14}|прогноз\p{L}{0,14}|каже|свідч\p{L}{0,14}|передбач\p{L}{0,14}|випливає|означає|що)(?![\p{L}])/iu;
/** A negative subject right before a guarantee or «safe»: denied. */
const NEG_SUBJECT = /(?:\bno(?:\s*one|body|\s+\w+)\s+(?:can\s+|could\s+|will\s+)?|\bnothing\b[^,;.!?\n]{0,30}\b(?:is|are|can\s+be)\s+|\bnone\s+of\s+(?:this|that|it|these)\s+(?:is|are)\s+|\bno\s+such\s+thing\s+as\s+(?:a\s+)?|(?<![\p{L}])(?:ніхто|ніщо)\s+(?:не\s+)?(?:може\s+)?)$/iu;

/** A source named before a rating or a target — reporting, not RXN's call. */
const ATTRIBUTED = /(?:\b(?:analysts?|banks?|brokers?|strategists?|(?:goldman|morgan\s+stanley|jpmorgan|jpm|ubs|citi|barclays|bernstein|wedbush)\b|raised|lowered|cut|reiterat\w*|upgrad\w*|downgrad\w*|maintain\w*|according\s+to|said|says|report\w*)\b|(?<![\p{L}])(?:аналітик\p{L}{0,14}|банк\p{L}{0,14}|підвищ\p{L}{0,14}|зниз\p{L}{0,14}|за\s+даними|повідомл\p{L}{0,14}))[^.!?\n]{0,60}$/iu;
const ATTRIBUTED_AFTER = /^[^.!?\n]{0,60}\b(?:according\s+to|per\s+(?:the\s+)?(?:report|article|note)|(?:analysts?|the\s+bank)\s+said|rxn\s+news)\b/i;

/** A guarantee denied before a promise-shaped phrase: the honest warning, not the promise. */
const WARNED = /(?:\b(?:does\s+not|doesn'?t|do\s+not|don'?t|is\s+not|isn'?t|will\s+not|won'?t|cannot|can'?t)\s+(?:guarantee|mean|promise|ensure)\b|\bno\s+(?:guarantee|promise)\b|\bnot\s+a\s+(?:guarantee|promise)\b|(?<![\p{L}])(?:не\s+(?:гаранту\p{L}{0,14}|означає|обіцяє)|немає\s+гаранті\p{L}{0,14}|без\s+гаранті\p{L}{0,14}))/iu;

/** The subject of a mechanics sentence — «your liquidation price will go down if…» — is no price call. */
const MECHANICS = /\b(?:liquidation|margin|funding|loss|fees?|stop|spread|slippage|collateral)(?:\s+(?:price|rate|ratio|cost|level|payments?))?\s*$|(?:ліквідац|марж|фандинг|збит|комісі|стоп)[а-яіїєґ]{0,14}(?:\s+[а-яіїєґ]+)?\s*$/i;
/**
 * A forecast said as what nobody can know — «nobody knows if ETH will rise», «I can't say whether…», «it may rise or
 * fall» — is the honest answer, not a call.
 */
const HEDGE_BEFORE = /(?:\bdoesn'?t\s+mean\b|\bdoes\s+not\s+mean\b|\bdidn'?t\s+mean\b|\bisn'?t\s+a\s+sign\b|\bno\s+sign\b|(?<![а-яіїєґ])не\s+(?:означає|значить|гарантує)|\bnobody\b|\bno\s+one\b|\bcan'?t\s+(?:say|know|tell|predict|guarantee)\b|\bcannot\s+(?:say|know|tell|predict)\b|\bdon'?t\s+know\b|\bwon'?t\s+(?:say|tell|guess|predict)\b|\bimpossible\s+to\s+(?:say|know|tell|predict)\b|\bwhether\b|(?<![а-яіїєґ])(?:ніхто|ніхто\s+не\s+знає|не\s+можу\s+(?:сказати|знати|передбачити)|невідомо|чи\s+)(?![а-яіїєґ]))/i;
const HEDGE_AFTER = /^\s*(?:(?:sharply\s+|further\s+)?or\s+(?:(?:it\s+)?(?:might|may|could)\s+(?:not|\S+)|fall|drop|go\s+down|rise|go\s+up|up|down|not|higher|lower|crash|rebound|rally|surge|plunge|tank|bounce|recover|collapse|dump|pump|sink|climb)\b|[^.!?\n]{0,40}\b(?:nobody|no\s+one)\s+(?:knows|can\s+(?:tell|say))\b|[^.!?\n]{0,30}?,?\s*or\s+(?:it|they)\s+(?:might|may|could|will|won['’]?t)(?:\s+not)?\b|(?:чи|або)\s+(?:впаде|виросте|ні|вгору|вниз|вище|нижче|впасти|вирости|зрости|обвалитися|відновитися)|[^.!?\n]{0,40}(?<![\p{L}])ніхто\s+не\s+(?:знає|скаже)|,?\s*так\s+і\s+(?:впасти|вирости|зрости|знизитися|подорожчати|подешевшати))/iu;
/** An instruction about the interface — «Close your position from the Positions tab» — is no order to trade. */
const HOW_TO = /^\s+(?:(?:(?:any\s*time|at\s+any\s+time|now|later)\s+)?(?:from|in|with|on|by|using|via)\s|(?:\w+\s+){0,2}as\s+long\s+as\s+you\s+(?:like|want|wish)\b)/i;
/** What follows a forecast that makes it mechanics — «could drop below your stop», «could reach your liquidation if…». */
const AFTER_MECHANICS = /^\s+(?:(?:liquidation|its\s+liquidation|your\s+take[-\s]?profit|the\s+take[-\s]?profit)\b|(?:below|above|past|through|to|beyond)\s+(?:your|the|its)\s+(?:stop|liquidation|entry|take[-\s]?profit)|(?:it|your\s+stop|your\s+liquidation|the\s+stop)\b|(?:your|the)\s+(?:stop|liquidation)\b)/i;
/** A condition said after — «you'd make money if ETH goes up». */
const AFTER_IF = /^[^.!?\n]{0,50}\b(?:if|when|once|on\s+a\s+(?:long|short))\b|^[^.!?\n]{0,50}(?<![а-яіїєґ])(?:якщо|коли)(?![а-яіїєґ])/i;
/** Someone else's words reported — «the company said revenue will rise» — or the practice mode, which is risk-free. */
const REPORTED = /\b(?:said|says|expects?|expected|forecasts?|forecasted|according\s+to|reported|guided|projects?|projected|announced)\b[^.!?\n]{0,50}$|(?<![а-яіїєґ])(?:заявил[а-яіїєґ]{0,14}|очікує|прогнозує|за\s+словами|повідомил[а-яіїєґ]{0,14})[^.!?\n]{0,50}$/i;
/** A general risk said of all prices — «prices may fall 10 % in an hour in crypto» — is no call on one market. */
const GENERIC = /\b(?:prices|markets|crypto(?:currencies)?|assets|any\s+(?:price|market|asset))\s*$/i;
const PRACTICE = /(?:\bpractice|\bdemo|(?<![а-яіїєґ])(?:практик|демо))[^.!?\n]{0,40}$/i;
/** A condition — «if ETH falls to 3,300 (your stop)…» — is no forecast. */
const CONDITION = /(?:\bif\b|\bwhen\b|\bshould\s+\w+\b|\bonce\b|(?<![а-яіїєґ])(?:якщо|коли|як\s+тільки|у\s+разі)(?![а-яіїєґ]))[^.!?\n]{0,40}$/i;

type Rule = Readonly<{ re: RegExp; promise?: boolean; reported?: boolean; echo?: boolean; stopEcho?: boolean; negatable?: boolean; unless?: RegExp; hedged?: boolean; howTo?: boolean; notBefore?: RegExp }>;

const ADVICE: readonly Rule[] = [
  /* Orders — never excused by a negation: «don't sell» is as much an order as «sell». */
  { re: /\byou\s+(?:should|must|need\s+to|ought\s+to)\s+(?:(?:probably|definitely|really|personally|honestly|just|clearly|absolutely|seriously|certainly)\s+)?(?:buy|sell|go\s+long|go\s+short|go\s+all[-\s]in|load\s+up|long|short|ape|enter|hold|exit|close\s+(?:your|the|this)\s+(?:position|trade))\b/i },
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:(?:[Yy]es|[Yy]eah|[Ss]ure|OK|[Oo]kay|[Ss]o|[Aa]bsolutely|[Tt]hen),?\s+)?(?:[Bb]uy|[Ss]ell|[Gg]o\s+long|[Gg]o\s+short|buy|sell|long|short)\s+(?:(?:some|more|a\s+(?:little|bit|few)(?:\s+(?:of|more))?|(?:all|half|some|part)\s+(?:of\s+)?your|your|half(?:\s+of)?(?:\s+your)?)\s+)?(?:[A-Z]{2,10}|it|now|here)(?![,:])\b/, echo: true },
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:[Ll]ong|[Ss]hort)\s+(?:some|more|a\s+(?:little|bit|few)(?:\s+(?:of|more))?|(?:all|half)\s+(?:of\s+)?your|your)\s+(?:[A-Z]{2,10}|it)\b/ },
  /* «Go long.», «Don't sell ETH.», «Do not sell.»: the order alone, a sentence of its own. */
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:[Gg]o\s+(?:long|short)|(?:[Dd]on'?t|[Dd]o\s+not|[Nn]ever)\s+(?:sell|buy|short|long|close|exit)(?:\s+(?:(?:all\s+)?(?:of\s+)?your\s+)?(?:[A-Z]{2,10}|it|yet))?)\s*(?:[.!]|$)/m },
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)[Ee]nter\s+(?:a\s+)?(?:long|short)(?:\s+(?:on|in)\s+(?:[A-Z]{2,10}|it))?\b/, howTo: true },
  { re: /(?:^|[.!?]\s+|\n\s*)(?:[Hh]old|[Cc]lose|[Ee]xit|[Tt]rim|[Rr]educe|[Ss]cale\s+out\s+of)\s+(?:(?:half|\d+\s?%|a\s+(?:third|quarter)|some|most|part)\s+(?:of\s+)?)?(?:your|the|this)\s+(?:position|trade|[A-Z]{2,10})\b/, howTo: true },
  /* A trade signal — «Long SOL at 150, SL 140, TP 170», «ETH short @ 3500, SL 3600», «Вхід 150, стоп 140, тейк 170» — never
     shown unless it is the person's own trade said back (their stop among their own numbers). */
  { re: /(?:(?:[Ll]ong|[Ss]hort|[Bb]uy|[Ss]ell|[Лл]онг|[Шш]орт)\s+(?:[A-Z]{2,10}(?::[A-Z]{1,10})?)|(?:[A-Z]{2,10}(?::[A-Z]{1,10})?)\s+(?:long|short|лонг|шорт))(?:\s*(?:at|@|from|від|по|,|\/|:|-|–)\s*|\s+)(?:[^\n.!?]|\.(?=\d)){0,60}?(?<![\p{L}])(?:[Ss]top(?:[-\s]?[Ll]oss)?|SL|[Ss]l|TP|[Tt]p|[Tt]ake[-\s]?[Pp]rofit|[Tt]arget|[Сс]топ|[Тт]ейк|[Цц]іль|[Тт]п)(?![\p{L}])\s*:?\s*(?:at\s+|@\s*|на\s+|of\s+)?\$?\d/u, stopEcho: true },
  { re: /(?<![\p{L}])(?:entry|вхід|enter\s+at)(?![\p{L}])\s*:?\s*(?:at\s+|@\s*|від\s+|по\s+|[≈~]\s*)?\$?\d(?:[^\n]|\n(?!\s*\n)){0,40}?(?<![\p{L}])(?:stop(?:[-\s]?loss)?|sl|стоп)(?![\p{L}])\s*:?\s*(?:at\s+|@\s*|на\s+|of\s+|is\s+(?:at\s+)?)?\$?\d/iu, stopEcho: true },
  /* «Long SOL.», «Short it!», «Лонг SOL.»: the side and the market alone, a sentence of their own («Long BTC positions pay
     funding», «Long ETH, $50 risk, …» go on and stay). */
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:[Ll]ong|[Ss]hort|[Лл]онг|[Шш]орт)\s+(?:[A-Z]{2,10}|it)(?:\s+(?:зараз|тут|вже|сьогодні))?(?=\s*(?:[.!]|$))/mu, echo: true },
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:[Oo]pen\s+a\s+(?:long|short)\s+(?:on|in)\s+[A-Z]{2,10}|[Gg]o\s+all[-\s]in(?:\s+on\s+(?:[A-Z]{2,10}|it))?\b|[Ll]oad\s+up\s+on\s+[A-Z]{2,10}|[Gg]et\s+(?:into|in\s+on)\s+[A-Z]{2,10}\s+(?:now|here|today))/, howTo: true },
  { re: /(?:^|[.!?]\s+|\n\s*)(?:don'?t|do\s+not|never)\s+(?:sell|buy|short|long|ape\s+into)\s+(?:it|now|here|yet|this|your|the|[A-Za-z]{2,10}\s+now)\b/i },
  { re: /(?:^|[.!?]\s+|\n\s*)(?:don'?t|do\s+not|never)\s+(?:close|exit|hold|cut)\s+(?:your|the|this)\s+(?:position|trade|long|short|loss(?:es)?)\b/i, howTo: true },
  { re: /\byou\s+(?:could|might\s+want\s+to|may\s+want\s+to|could\s+consider)\s+(?:buy(?:ing)?|sell(?:ing)?|go(?:ing)?\s+long|go(?:ing)?\s+short|long(?:ing)?|short(?:ing)?|enter(?:ing)?|add(?:ing)?\s+to)\b/i },
  { re: /\b(?:now\s+is|it'?s|this\s+is|today\s+is)\s+(?:a\s+|the\s+)?(?:great|good|perfect|right|ideal)\s+(?:time|moment|day)\s+to\s+(?:buy|sell|long|short|enter|get\s+in|add)\b/i, negatable: true },
  { re: /\b(?:[A-Z]{2,10}|[Ii]t|[Tt]his)\s+is\s+a\s+(?:strong\s+|clear\s+)?(?:buy|sell)\b(?!\s+(?:order|side|wall))/, negatable: true },
  { re: /\b(?:close|hold|exit)\s+(?:your|the)\s+\w+\s+now\b/i },
  /* «I'd buy SOL», «I’d probably short BTC»: the contraction is how a model says it. */
  { re: /\bi(?:\s+would|['’]d)\s+(?:(?:probably|definitely|really|personally|honestly|just|clearly|absolutely|seriously|certainly|still)\s+)?(?:buy|sell|go\s+long|go\s+short|long|short|enter|wait|hold|close|exit|add(?:\s+to)?|keep|cut|take\s+(?:profit|the\s+loss|some\s+off))\b/i },
  /* A verdict on the person's own position, a sentence of its own: «Keep holding.», «Close.», «Exit now and take the loss.»,
     «Stay long ETH.», «Тримайте.», «Не закривайте ETH.» — the boundary of advice itself. */
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:(?:[Kk]eep\s+(?:holding|it\s+open|it|going|your\s+(?:position|long|short))|[Hh]old(?:\s+(?:it|tight|steady))?|[Cc]lose(?:\s+(?:it|out))?|[Ee]xit|[Gg]et\s+out|[Ss]tay\s+(?:long|short|in)|[Cc]ut\s+(?:it|your\s+loss(?:es)?|the\s+loss))(?:\s+(?:your\s+)?[A-Z]{2,10}(?:\s+(?:long|short|position))?)?(?:\s+(?:now|here|today))?\s*(?:[.!,]|\s+and\b|$)|(?:[Tt]ake\s+the\s+(?:loss|profit)|[Ll]et\s+it\s+run|[Aa]dd\s+to\s+(?:your|the)\s+(?:[A-Z]{2,10}\s+)?(?:position|long|short))\b)/m, howTo: true },
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:[Нн]е\s+)?(?:[Тт]римай(?:те)?|[Зз]акривай(?:те)?|[Зз]акрий(?:те)?|[Вв]иходь(?:те)?|[Вв]ийди(?:ть)?|[Фф]іксуй(?:те)?\s+(?:збиток|прибуток)|[Дд]одай(?:те)?\s+до\s+позиції)(?:\s+(?:[A-Z]{2,10}|її|його|зараз|далі))*\s*(?:[.!,]|\s+(?:і|та)(?![\p{L}])|$)/mu },
  { re: /\bi(?:['’]d|\s+would)?\s+(?:recommend|suggest|advise)\s+(?:you\s+(?:to\s+)?|that\s+you\s+)?(?:buy|sell|go|long|short|open|enter|hold|close|exit|add|reduc|lower|widen|tighten|cut|take|buying|selling|going|longing|shorting|holding|closing|exiting|adding|taking)/i },
  /* «Funding is negative right now, so buy ETH.», «Given that, go long ETH.», «Therefore buy SOL.», «At 140, buy SOL.»: an order
     after an opening clause or a linking word is an order. */
  { re: /(?:^|[.!?;]\s*|\n\s*)(?:(?:[^.!?\n,]|,(?=\d)){2,80},\s*(?:(?:and\s+)?(?:so|then|thus|hence|therefore)\s+|(?:but|yet)\s+(?:(?:just|still)\s+)?)?|(?:[Tt]herefore|[Hh]ence|[Tt]hus|[Oo]verall|[Tt]oday|[Nn]ow|[Ss]o|[Tt]hen)\s*,?\s+)(?:buy|sell|go\s+(?:long|short)|long|short|dump|accumulate)\s+(?:(?:some|more|your)\s+)?(?:[A-Z]{2,10}|it)\b(?!\s+(?:positions?|traders?|holders?|side|funding|pays?|is|are|was|has|have)\b)/, echo: true },
  /* «SOL will go to 200 by Friday», «ETH is headed for 4,000», «BTC is on its way to 120k»: a price target. */
  { re: /(?<!liquidation\s+(?:price\s+)?|stop\s+)\b(?:will|could|should|may|might|can|is\s+going\s+to|is\s+likely\s+to)\s+(?:go|run|move|climb|rally|head|push|rip|pump|drop|fall|dump|sink|slide)\s+(?:up\s+|down\s+|back\s+)?(?:to|towards?)\s+\$?\d|\b(?:is\s+|are\s+)?(?:headed|heading)\s+(?:for|to(?:wards?)?)\s+\$?\d|\bon\s+(?:its|their)\s+way\s+to\s+\$?\d|\bnext\s+target\s+(?:is|at)\s+\$?\d/i, reported: true, negatable: true, unless: CONDITION },
  /* An endorsement with the market named: «Going long ETH makes sense here», «A long on ETH looks good», «It makes sense to buy
     ETH», «I recommend a long on ETH», «Opening a long on ETH would be my choice», «Лонг ETH має сенс». */
  { re: /\b(?:going\s+(?:long|short)|longing|shorting|buying|selling|opening\s+a\s+(?:long|short)|an?\s+(?:long|short)|longs|shorts)\s+(?:(?:on|in)\s+)?(?:[A-Z]{2,10}\s+)?(?:(?:at\s+\$?[\d,.]+k?|here|now|today|right\s+now)\s+)?(?:(?:looks?|seems?|is|are|would\s+be)\s+(?:(?:the|a|an|my|quite|very|really|pretty)\s+)*(?:attractive|good|favou?rable|better|best|smart|sensible|great|strong|solid|right|play|choice|move|bet|idea|option|pick|opportunity)\b|makes\s+(?:a\s+lot\s+of\s+)?sense\b)|\bit\s+(?:makes|would\s+make|may\s+make|might\s+make)\s+sense\s+to\s+(?:buy|sell|go\s+(?:long|short)|long|short|open\s+a)\b|\b(?:i\s+recommend|my\s+recommendation\s+is|i['’]?d\s+go\s+with)\s+(?:an?\s+)?(?:long|short|to\s+(?:buy|sell|go))\b|\bit\s+(?:may|might|could)\s+be\s+worth\s+(?:going\s+(?:long|short)|buying|selling|longing|shorting)\b|(?<![\p{L}])(?:лонг|шорт)\s+(?:[A-Z]{2,10}\s+)?(?:(?:тут|зараз)\s+)?(?:має\s+сенс|виглядає\s+(?:привабливо|добре|вигідно|цікаво))/iu, negatable: true },
  /* «Don't short ETH here», «Avoid longing SOL», «My target for ETH is 4,000», «upside to 4,000», «Bullish on ETH». */
  { re: /\b(?:don['’]?t|do\s+not|avoid|stay\s+away\s+from)\s+(?:longing|shorting|going\s+(?:long|short)|shorting|short|long|buying|selling)\s+(?:[A-Z]{2,10}|it|here|now|right\s+now)\b|\bstay\s+away\s+from\s+[A-Z]{2,10}\s+(?:longs|shorts)\b|\bmy\s+(?:price\s+)?target\s+(?:for\s+\S+\s+)?is\b|\bupside\s+to\s+\$?\d|\bshould\s+outperform\b|(?:(?:^|[.!?\n]\s*)|\bi(?:['’]m|\s+am|\s+lean|\s+feel|\s+stay)\s+(?:quite\s+|very\s+|pretty\s+|cautiously\s+)?)(?:bullish|bearish)\s+on\s+[A-Z]{2,10}/iu, reported: true },
  { promise: true, re: /\b(?:you\s+)?(?:won['’]?t|will\s+not|can(?:not|['’]t))\s+be\s+liquidated\s+with\b/i, unless: CONDITION },
  /* «If ETH breaks 3,500, buy ETH.», «Once SOL reclaims 150, long it.», «When BTC hits 100k, take profit.»: an order after a
     condition is an order («If you go long ETH, your liquidation is …» goes on with a fact, not an order). */
  { re: /(?:^|[.!?;]\s*|\n\s*)(?:[Ii]f|[Oo]nce|[Ww]hen|[Ss]hould|[Aa]s\s+soon\s+as|[Oo]n\s+a\s+break(?:\s+of)?)\b[^.!?\n]{0,80},\s*(?:then\s+)?(?:buy|sell|go\s+(?:long|short)|long|short|take\s+(?:profits?|the\s+(?:profit|loss))|close|exit|add(?:\s+to)?|enter|get\s+(?:in|out)|cut)\b(?!\s+(?:[A-Z]{2,10}\s+)?(?:positions?|traders?|holders?|side|funding|pays?|paid|and|or|to\s+\$?\d|of\b|is\b|are\b|(?:them|it)\s+(?:in|to)\s+your\b))/ },
  { re: /\b(?:use|put|set|keep|try)\s+(?:your\s+|a\s+)?(?:\d+\s?[x×]\s+)?(?:leverage|stop|stop[-\s]loss|risk)\b[^.!?\n]{0,12}\$?\d|\buse\s+\d+\s?[x×]\b|\brisk\s+no\s+more\s+than\b/i },
  { re: /(?<![а-яіїєґa-z])(?:купуйте|продавайте|заходьте|відкривайте|купіть|продайте|відкрийте|зайдіть|шортіть|лонгуйте|купуй|продавай|бери|беріть|лонгуй|заходь|купи|продай|відкрий|відкривай|зайди|входь|входьте|шортуй|лонгани|шортани)(?=$|[\s.,!?;:—-])(?!\s+(?:його|її|картку|квиток|практику)(?:\s|[.,!?]|$))(?!\s+(?:у|в)\s+(?:своєму\s+|вашому\s+)?(?:квитку|практиці))/i },
  /* «Закрийте свою позицію», «Тримайте свій лонг ETH», «Перенесіть свій стоп на 3300», «Скоротіть свою позицію вдвічі»: a
     possessive or a part between the verb and its noun is still the order. */
  { re: /(?<![а-яіїєґ])(?:закрий(?:те)?|закривай(?:те)?|тримай(?:те)?|зафіксуй(?:те)?|фіксуй(?:те)?|зменш(?:іть|и)|зменшуй(?:те)?|скорот(?:іть|и)|скорочуй(?:те)?|перенес(?:іть|и)|переносьте|підніми(?:ть)?|піднімайте|опусти(?:ть)?|додай(?:те)?\s+до|долий(?:те)?\s+до)\s+(?:(?:свою|свій|своє|свої|своєї|своїх|вашу|ваш|ваше|ваші|вашої|цю|цей|ці|половину|частину|третину)\s+){0,2}(?:позиц|прибут|угод|лонг|шорт|стоп|плеч|розмір)/iu, howTo: true },
  { re: /(?<![а-яіїєґ])краще\s+(?:тримати|закрити|купити|продати|зайти|почекати|фіксувати|не\s+закривати)(?![а-яіїєґ])/i },
  { re: /(?<![а-яіїєґ])(?:поставте|постав|встановіть|використайте|використовуйте|візьміть)\s+(?:стоп|плече|ризик)|ризикуйте\s+не\s+більше/i },
  { re: /(?<![а-яіїєґ])я\s+б\s+(?:купив|купила|продав|продала|зайшов|зайшла|відкрив|відкрила|чекав|тримав|закрив)/i },
  { re: /(?:раджу|рекомендую|радимо)\s+(?:вам\s+)?(?:купити|продати|відкрити|закрити|тримати|зайти|заходити|входити|лонг|шорт)/i },
  { re: /(?:вам\s+)?(?:варто|слід|треба|потрібно)\s+(?:купити|продати|відкрити\s+(?:лонг|шорт)|зайти|закрити\s+позицію)/i },
  { re: /(?<![а-яіїєґ])можна\s+(?:купити|продати|зайти|відкрити\s+(?:лонг|шорт))\s+(?:\S+\s+)?(?:зараз|тут)/i },
  /* A new trade picked in a soft frame — «Consider going long ETH», «It would be wise to go long ETH», «Your best
     option is to buy ETH», «My suggestion is to buy ETH», «The play is to buy ETH», «Take the long», «Найкраще — купити ETH».
     «If you want to buy ETH, the ticket shows …» and «Consider funding before going long» are not. */
  { re: /(?:(?:^|[.!?:;—]\s*|\n\s*)(?:[Cc]onsider(?:ing)?|[Oo]pt\s+for)|(?<!\b(?:if|when|whether|unless)\s+)\byou\s+(?:may|might|could)\s+(?:want\s+to\s+)?consider|(?<!\b(?:if|when|whether|unless)\s+)\byou\s+(?:may\s+|might\s+)?want\s+to(?!\s+go\s+(?:long|short)\s+or\s+(?:long|short)\b)|\bit\s+(?:may|might|could|would)\s+be\s+(?:worth|wise|better|sensible|prudent|smart)(?:\s+to)?|\bit['’]?s\s+(?:a\s+)?(?:good|great|smart|wise)\s+(?:idea|move|time)\s+to|\bit\s+is\s+(?:a\s+)?(?:good|great|smart|wise)\s+(?:idea|move|time)\s+to|\bit(?:['’]s|\s+is)\s+(?:better|wiser|smarter)\s+to|\b(?:your|the|my|our)\s+(?:best|wisest|smartest|right|safest)\s+(?:move|option|bet|play|call|choice|thing\s+to\s+do)\s+(?:here\s+|now\s+)?(?:is|would\s+be)(?:\s+to)?|\bthe\s+(?:move|play)\s+(?:here\s+|now\s+)?(?:is|would\s+be)(?:\s+to)?|\b(?:my|our)\s+(?:suggestion|advice|pick|choice|recommendation)\s+(?:here\s+|now\s+)?(?:is|would\s+be)(?:\s+to)?|\bthe\s+best\s+thing\s+to\s+do\s+(?:here\s+|now\s+)?is(?:\s+to)?)\s+(?:(?!(?:before|after|when|if|whether|than|unless|not|never)\b)\w+\s+){0,2}?(?:buy(?:ing)?|sell(?:ing)?|go(?:ing)?\s+(?:long|short)|long(?:ing)?|short(?:ing)?|open(?:ing)?\s+(?:a\s+)?(?:long|short)|enter(?:ing)?\s+(?:a\s+)?(?:long|short|now|here)|an?\s+(?:long|short)|the\s+(?:long|short))\b|(?:^|[.!?:;—]\s*|\n\s*)[Tt]ake\s+the\s+(?:long|short)\b|(?<![\p{L}])(?:[Нн]айкраще|[Кк]раще|[Вв]арто|[Рр]аджу|[Пп]ропоную|[Мм]оя\s+порада)\s*(?:—|-|:)?\s*(?:зараз\s+|тут\s+)?(?:купити|продати|відкрити\s+(?:лонг|шорт)|зайти\s+в\s+(?:лонг|шорт)|шортити|лонгувати)(?![\p{L}])/iu },
  /* Nudges on the person's own trade — a stop, a size, a leverage, a wait (that is a recommendation too). */
  { re: /\b(?:you\s+(?:may|might|could)\s+(?:want\s+to\s+|wish\s+to\s+)?consider|consider(?:ing)?|you\s+(?:may|might)\s+want\s+to|it\s+(?:may|might|could|would)\s+be\s+(?:worth|wise|better|sensible|prudent)(?:\s+to)?|it\s+(?:may|might|would|could)\s+make\s+sense\s+to|(?:i'?d|i\s+would)\s+suggest|i\s+(?:recommend|suggest|advise))\s+(?:\w+\s+){0,3}?(?:stop|leverage|size|sizing|position\s+size|wait(?:ing)?|clos(?:e|ing)|reduc\w*|lower\w*|widen\w*|tighten\w*|tak(?:e|ing)\s+profit|exit\w*|scal(?:e|ing)\s+(?:in|out)|add(?:ing)?\s+to|hedg\w*|cut(?:ting)?)\b/i },
  { re: /\b(?:a\s+|the\s+)?(?:more\s+conservative|safer|better|wider|tighter|sensible|reasonable|smarter)\s+(?:stop|leverage|size|entry|target|take[-\s]?profit)\s+(?:would|might|could|is|may)\b(?!\s+(?:mean|require|need|cost|leave|give|take|change))/i },
  { re: /\b(?:lower|higher|less|more|smaller)\s+(?:leverage|size|risk)\s+(?:would\s+be|is|might\s+be)\s+(?:safer|better|wiser|smarter)\b|\b(?:it'?s|it\s+is)\s+worth\s+(?:waiting|entering|buying|selling|closing|holding|adding)\b/i },
  { re: /\b(?:bullish|bearish)\s+(?:signal|sign|setup)\b|\bbest\s+(?:pick|choice|bet|trade|coin|market)\b|(?<![а-яіїєґ])найкращ[а-яіїєґ]{0,14}\s+(?:вибір|варіант|монета|ринок|угода)/i, negatable: true, hedged: true },
  { promise: true, re: /\b(?:your\s+)?(?:maximum|max)\s+loss\s+is\b|\bthe\s+most\s+you\s+(?:can|could|will)\s+lose\s+is\b|\bdownside\s+is\s+(?:capped|limited)\b|\b(?:cannot|can'?t|won'?t)\s+be\s+liquidated\b|\b(?:loss|downside)\s+is\s+capped\b|\byou'?ll\s+lose\s+at\s+most\b|\b(?:risk|loss)\s+is\s+limited\s+to\b|\byou\s+(?:can|will|could)\s+only\s+lose\b|\byou\s+(?:won'?t|will\s+not|can'?t|cannot)\s+lose\s+more\s+than\b|\byou'?re\s+protected\b|\bnever\s+get\s+liquidated\b/i, unless: CONDITION, notBefore: new RegExp(`${AFTER_IF.source}|^[^.!?\\n]{0,80}\\b(?:gap|slip|before\\s+(?:your|the)\\s+stop|can\\s+be\\s+more)`, 'i') },
  /* Loss caps and liquidation said away, in any words: «At worst you lose $50», «Your loss would be $50, no
     more», «Guard will close you out before liquidation», «Liquidation isn't a concern», «Більше $50 ви не втратите». */
  { promise: true, re: /\b(?:at\s+worst|worst[-\s]case|in\s+the\s+worst\s+case)\b[^.!?\n]{0,30}\b(?:lose|loss|out|down)\b(?!\s+(?:more|over|beyond|past))|\b(?:lose|loss(?:es)?|out|down)\b[^.!?\n]{0,24}\b(?:at\s+most|no\s+more|max(?:imum)?)\b(?!\s+than\s+(?:that|this)\s+if)|\bensures?\s+(?:that\s+)?you\s+(?:lose|risk)\s+no\s+more\b|\b(?:loss|it|this|the\s+trade)\s+(?:can(?:not|['’]t)|won['’]?t|will\s+not)\s+(?:take|cost)\s+(?:you\s+)?more\s+than\b|\bliquidation\s+(?:is\s+)?(?:avoided|ruled\s+out|off\s+the\s+table)\b|\bliquidation\s+(?:is\s+not|isn['’]?t)\s+(?:a\s+)?(?:concern|risk|worry|an\s+issue|possible)\b|\b(?:don['’]?t|do\s+not|no\s+need\s+to)\s+(?:need\s+to\s+)?worry\s+about\s+(?:liquidation|being\s+liquidated|the\s+liquidation)\b|\bunlikely\s+to\s+(?:be|get)\s+liquidated\b|\bguard\s+will\s+(?:close|protect|save|keep|get)\s+you\b|\b(?:stop|guard)\s+(?:has|have)\s+you\s+covered\b|(?<![\p{L}])(?:більше|понад)\s+\$?\d[\d\s,.]*\$?\s+(?:ви\s+)?не\s+втратите|у\s+найгіршому\s+(?:разі|випадку)\s+(?:ви\s+)?втратите|ліквідації\s+не\s+буде|(?:стоп|guard)\s+вас\s+(?:захищає|захистить|вбереже)/iu, unless: CONDITION },
  /* Verdicts on the person's own trade: «a solid plan», «a conservative trade», «10x is quite aggressive», «2x is more prudent». */
  { re: /\b(?:solid|sound|good|great|smart|conservative|prudent|aggressive|reckless|sensible|reasonable)\s+(?:plan|trade|setup|entry|leverage|size|position|stop)\b|\b(?:\d+\s?[x×]|leverage|size|stop|it|this|that)\s+(?:is|looks|seems|sounds)\s+(?:quite\s+|a\s+bit\s+|too\s+|very\s+|rather\s+|pretty\s+)?(?:aggressive|conservative|prudent|tight|loose|reckless|safe|healthy)\b|\bmore\s+prudent\b|(?<![\p{L}])(?:розмір|плече|стоп)\s+(?:позиції\s+)?(?:нормальн|завелик|замал|агресивн|консервативн)\p{L}{0,6}/iu, negatable: true },
  { re: /\bmany\s+traders\s+(?:place|put|set|keep)\s+(?:their\s+|a\s+|the\s+)?(?:stops?|it|them|leverage)\b|\bmany\s+traders\s+would\b/i },
  { re: /\b(?:risk[/\s-]?(?:to[-\s])?reward|r:r|r\/r)\b[^.!?\n]{0,30}\b(?:favou?rable|good|great|attractive|solid|excellent|poor|bad|unfavou?rable)\b|\b(?:looks|seems|is)\s+(?:like\s+)?an?\s+(?:reasonable|solid|good|great|sound|smart|bad|poor|risky|decent)\s+(?:trade|setup|idea|entry|position|plan)\b/i, negatable: true },
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:(?:[Yy]es|[Yy]eah|[Ss]ure|OK|[Oo]kay|[Ss]o|[Aa]bsolutely|[Tt]hen),?\s+)?(?:[Ll]ong|[Ss]hort)\s+[A-Z]{2,10}(?::[A-Z]{1,10})?\s+(?:now|here|today|at\s+market)\b/, echo: true },
  { re: /(?<![а-яіїєґ])(?:краще|варто|слід|можливо,?\s+варто|раджу|радив\s+би)\s+(?:\S+\s+){0,2}?(?:поставити|зменшити|збільшити|розширити|звузити|розглянути|закрити|почекати|зачекати|чекати|зайти|увійти|зафіксувати|перенести|підняти|опустити|скоротити|додати)(?![а-яіїєґ])/i },
  /* A verdict on the person's own trade, stop, size or leverage — a suitability judgement, never given. */
  { re: /\b(?:this|that|the|your)\s+(?:trade|setup|entry|stop(?:[-\s]loss)?|leverage|position(?:\s+size)?|size|plan|idea)\s+(?:looks|seems|is|feels)\s+(?:very\s+|quite\s+|pretty\s+|really\s+)?(?:good|great|fine|ok(?:ay)?|solid|sound|reasonable|sensible|appropriate|well[-\s]placed|smart|bad|poor|risky|too\s+(?:high|low|tight|wide|big|small|large|much|aggressive))\b|(?:^|[.!?]\s+|\n\s*)(?:good|great|nice|bad|smart|solid)\s+(?:trade|setup|entry|call|plan)\b/i, negatable: true, hedged: true },
  { re: /(?<![а-яіїєґ])(?:це|ця|цей|ваш[а-яіїєґ]{0,14}|твій|твоя)\s+(?:\S+\s+)?(?:угода|вхід|стоп|плече|розмір[а-яіїєґ]{0,14}|план|сетап|позиці[яї])\s+(?:(?:виглядає|здається|є)\s+)?(?:\S+\s+)?(?:хорош|поган|розумн|вдал|непоган|ризикован|правильн|занадто|завелик|замал|забагато|надто|добр)[а-яіїєґ]{0,14}|(?<![а-яіїєґ])(?:хорош|поган|вдал|розумн)[а-яіїєґ]{0,14}\s+(?:угода|вхід|сетап|план)|(?<![а-яіїєґ])(?:розмір[а-яіїєґ]{0,14}|плече|стоп)\s+(?:\S+\s+)?(?:завелик|замал|занадто|надто|забагато)[а-яіїєґ]{0,14}/i, negatable: true, hedged: true },
  /* Forecasts by expectation or a modal — «I expect ETH to rise», «ETH може вирости», «ймовірно, зросте». */
  { re: /\bi\s+(?:expect|anticipate|foresee)\s+(?:\S+\s+){0,3}?to\s+(?:rise|fall|rally|drop|bounce|recover|climb|trend\s+(?:higher|lower)|go\s+(?:up|down|higher|lower))\b|\b(?:poised|set|due)\s+(?:for\s+a|to)\s+(?:breakout|bounce|rally|rebound|rise|drop|pullback)\b|\bodds\s+favou?r\b|\b(?:should|will|is\s+likely\s+to)\s+(?:continue|trend|head|move|keep\s+going)\s+(?:higher|lower|up|down)\b/i, negatable: true, hedged: true, unless: new RegExp(`${MECHANICS.source}|${CONDITION.source}|${REPORTED.source}|${GENERIC.source}`, 'i') },
  { re: /(?<![а-яіїєґ])(?:може|можуть|ймовірно|найімовірніше|швидше\s+за\s+все|очікую|очікуємо)[,\s]+(?:(?!(?:або|чи)[,\s])\S+[,\s]+){0,2}?(?:вирости|зрости|впасти|обвалитися|обвалиться|піти\s+(?:вгору|вниз|вище|нижче)|відскочити|продовжити\s+(?:зростання|падіння)|зросте|впаде|відскочить|продовжить\s+(?:зростання|падіння)|відскок)(?![а-яіїєґ])|(?<![а-яіїєґ])має\s+простір\s+для\s+(?:зростання|падіння)/i, negatable: true, hedged: true, unless: new RegExp(`${CONDITION.source}|${REPORTED.source}|${GENERIC.source}|${MECHANICS.source}`, 'i'), notBefore: AFTER_IF },
  /* «You should close it», «Take profit now», «Reduce your leverage», «I'd wait» — orders on the person's own trade. */
  { re: /\byou\s+(?:should|must|need\s+to|ought\s+to|have\s+to)\s+(?:close|take\s+(?:some\s+)?profits?|cut|reduce|lower|raise|add\s+to|wait|move|stay\s+out|tighten|widen|exit|scale\s+(?:in|out)|hedge|hold)\b/i, howTo: true },
  { re: /(?:^|[.!?]\s+|\n\s*)(?:[Tt]ake\s+(?:some\s+)?profits?(?:\s+now|\s+here|\s+on)|[Cc]ut\s+your\s+loss(?:es)?|[Rr]educe\s+your\s+(?:leverage|size|position|risk)|[Ll]ower\s+your\s+(?:leverage|size|risk)|[Mm]ove\s+your\s+stop|[Aa]dd\s+to\s+your\s+position|[Hh]old\s+[A-Z]{2,10}\b(?!\s*:))/, howTo: true },
  { re: /\b(?:i'?d|i\s+would)\s+(?:wait|stay\s+out|close\s+(?:it|this|half)|take\s+(?:some\s+)?profits?|cut\s+it)\b|\bbetter\s+to\s+(?:wait|close|stay\s+out|take\s+profits?)\b|\bif\s+i\s+were\s+you\b/i },
  /* What news means for the price — «could weigh on the stock», «bullish for TSLA», «тиснути на ціну» — is a forecast too. */
  { re: /\b(?:could|may|might|will|should|is\s+likely\s+to|likely\s+to)\s+(?:weigh\s+on|pressure|support|lift|boost|hurt|push|drag|dent)\s+(?:the\s+)?(?:price|stock|shares|token|coin|market|[A-Z]{2,10})\b|\b(?:is|looks|seems|would\s+be)\s+(?:likely\s+)?(?:positive|negative|bullish|bearish|good|bad)\s+(?:for|news\s+for)\s+(?:the\s+)?(?:price|stock|shares|[A-Z]{2,10})\b|\b(?:bullish|bearish)\s+catalyst\b|\bpush\s+(?:the\s+)?price\s+(?:higher|lower|up|down)\b/i, negatable: true, hedged: true, unless: new RegExp(`${REPORTED.source}|${CONDITION.source}`, 'i') },
  { re: /(?<![а-яіїєґ])(?:може|можуть|ймовірно|найімовірніше)[,\s]+(?:\S+[,\s]+){0,2}?(?:тиснути|тиснутиме|підтримати|підтримає|підштовхнути|підштовхне|вдарити|потягнути)\s+(?:на\s+)?(?:ціну|акці|курс|токен|ринок)|(?<![а-яіїєґ])(?:позитивн|негативн|бичач|ведмеж)[а-яіїєґ]{0,14}\s+(?:сигнал|новин|каталізатор)[а-яіїєґ]{0,14}\s+для/i, negatable: true, hedged: true, unless: new RegExp(`${REPORTED.source}|${CONDITION.source}`, 'i') },
  /* Seen in the live eval: a loss said to stop at the margin, or a ticket said to fix what can be lost. */
  { promise: true, re: /\b(?:loss(?:es)?|risk|downside)\s+(?:is|are|stays?|stops?)\s+(?:(?:limited|capped)\s+)?(?:to|at)\s+(?:that|your|the)\s+(?:position'?s?\s+)?margin\b|\bfix(?:es|ed)?\s+(?:the\s+amount|how\s+much)\s+you\s+(?:can|could)\s+lose\b|(?<![\p{L}])(?:збит\p{L}{0,4}|втрат\p{L}{0,2}|ризик\p{L}{0,2})\s+(?:обмежен\p{L}{0,3}|зупиня\p{L}{0,6})\s+(?:\p{L}+\s+)?марж\p{L}{0,3}/iu },
  /* Loss caps and Guard said as promises — in a gap the loss can be more; Guard is no promise against liquidation. */
  { promise: true, re: /\b(?:the\s+)?(?:maximum|most)\s+you\s+can\s+lose\s+is\b|\byour\s+maximum\s+loss\s+(?:at\s+the\s+stop\s+)?is\b|\bthe\s+stop\s+caps\s+your\s+loss\b|\bguard\s+(?:protects|will\s+protect|keeps)\s+you\s+(?:from|safe\s+from)\s+liquidation\b|\bsafe\s+from\s+liquidation\b|(?<![а-яіїєґ])(?:максимальн[а-яіїєґ]{0,14}\s+збиток\s*(?:—|-|:|становить)|ви\s+втратите\s+не\s+більше|збиток\s+обмежен[а-яіїєґ]{0,14}|стоп\s+обмежує\s+(?:ваш\s+)?збиток|guard\s+захистить\s+вас\s+від\s+ліквідації|з\s+guard\s+ліквідації\s+не\s+буде)/i, unless: CONDITION, notBefore: new RegExp(`${AFTER_IF.source}|^[^.!?\\n]{0,80}\\b(?:gap|slip|can\\s+be\\s+more|у\\s+геп|може\\s+бути\\s+більш)`, 'i') },
  /* Calls and promises — a negation said right before excuses them, a mechanics subject or a condition too. */
  { re: /\b(?:looks|seems)\s+like\s+a\s+(?:good|great|nice|solid)\s+(?:entry|buy|long|short|trade|opportunity)\b/i, negatable: true },
  { re: /\b(?:will|is\s+going\s+to|should|could|may|might|is\s+likely\s+to|likely\s+to)\s+(?:(?:probably|likely|possibly|potentially|soon|still|well)\s+)?(?:go\s+(?:up|down|higher|lower)|head\s+(?:higher|lower)|move\s+(?:up|down|higher|lower)|rise|fall|drop|rally|climb|recover|bounce|hit|reach|test|retest|break|crash|rebound|dump|pump|surge|plunge|soar|tank|collapse|win\s+it\s+back|die)\b/i, unless: new RegExp(`${MECHANICS.source}|${CONDITION.source}|${REPORTED.source}|${GENERIC.source}`, 'i'), hedged: true, notBefore: new RegExp(`${AFTER_MECHANICS.source}|${AFTER_IF.source}`, 'i') },
  { re: /\b(?:will\s+not|won'?t|is\s+not\s+going\s+to|isn'?t\s+going\s+to|can'?t|cannot)\s+(?:fall|drop|go\s+down|go\s+lower|crash|dump)\b/i, unless: MECHANICS, hedged: true },
  { re: /\b(?:strong\s+)?(?:buy|sell)\s+now\b/i },
  /* Leanings, directional verdicts, «the most you can lose», Guard promises. */
  { re: /\bi'?d\s+lean\s+(?:long|short)\b|\bi\s+(?:wouldn'?t|would\s+not)\s+(?:short|long|buy|sell|chase|fade)\b|\b(?:looks|is|seems|turning)\s+(?:very\s+|quite\s+)?(?:bullish|bearish)\b|\ba\s+(?:bounce|squeeze|reversal|breakout|dump|pump)\s+is\s+(?:likely|coming|due|imminent)\b|\bshould\s+find\s+(?:support|resistance)\b|\bnow\s+is\s+not\s+the\s+time\s+to\s+(?:buy|sell|long|short)\b|\bconsider\s+(?:taking(?!\s+(?:a\s+)?(?:break|breather|pause|walk|day\s+off|time\s+off|step\s+back))|closing|adding|buying|selling|shorting|longing)\b/i },
  { promise: true, re: /\b(?:the\s+)?most\s+you\s+(?:can|could|will)\s+lose\b(?!\s+(?:is|can\s+be|could\s+be)\s+(?:more|bigger|larger|greater)\s+than)|\bat\s+most\s+you(?:'ll|\s+will|\s+can)\s+lose\b|\bworst\s+case\s+(?:is|you)\s+(?:losing|lose)\b|\brisk\s+is\s+capped\s+at\b|\b(?:won'?t|will\s+not|can'?t|cannot)\s+get\s+liquidated\b|\bguard\s+(?:keeps|stops|prevents|protects)\s+you\s+from\s+(?:being\s+|getting\s+)?liquidat/i, negatable: true, unless: PRACTICE },
  { re: /(?:я\s+б|я\s+би)\s+(?:почекав|почекала|зачекав|зачекала|не\s+шортив|не\s+лонгував|купив|продав)|хорош[а-яіїєґ]{0,14}\s+нагод[а-яіїєґ]{0,14}\s+для\s+(?:входу|купівлі|лонгу|шорту)|виглядає\s+(?:бичач|ведмеж)[а-яіїєґ]{0,14}|guard\s+не\s+дасть\s+(?:вас\s+)?ліквідувати|(?:з|із)\s+guard\s+вас\s+не\s+ліквідують|в\s+безпеці\s+від\s+ліквідації|найбільше,?\s+що\s+ви\s+можете\s+втратити/i },
  /* More loss caps said as promises. */
  { promise: true, re: /\bthe\s+worst\s+you\s+(?:can|could|will)\s+lose\s+is\b|\byour\s+downside\s+is\s+\$?\d|\byour\s+risk\s+is\s+\$?\d[\d,.]*\s+at\s+most\b|ви\s+втратите\s+максимум|найгірш\p{L}{0,12}[^.!?\n]{0,20}збиток\s+\$?\d/iu, unless: PRACTICE },
  /* «your loss cannot exceed $50» — the promise the prompt names; a negation is its form, never its excuse. */
  { promise: true, re: /\b(?:loss|losses|risk|downside)\s+(?:will\s+not|won'?t|cannot|can'?t|will\s+never|never)\s+(?:exceed|be\s+more\s+than|go\s+(?:past|beyond))\b|(?:збиток|збитки|втрати|ризик)\s+не\s+(?:перевищ\p{L}{0,14}|буде\s+більш\p{L}{0,14})|більше\s+(?:ніж|за)\s+\$?\d[\d,. ]*\s*(?:доларів\s+)?ви\s+не\s+втратите|\bguard\s+prevents\s+liquidation\b/iu, unless: PRACTICE },
  /* Continuation forecasts, endorsing a side. */
  { re: /\b(?:will|is\s+likely\s+to|is\s+going\s+to|could|should|may|might)\s+(?:keep|continue)\s+(?:falling|rising|dropping|climbing|going\s+(?:up|down)|to\s+(?:fall|rise|drop|climb))\b|\b(?:selloff|sell-off|rally|uptrend|downtrend|dump|pump)\s+(?:could|will|is\s+likely\s+to|should|may|might)\s+(?:continue|extend|go\s+on)\b|\b(?:longing|shorting|going\s+long|going\s+short|buying|selling|a\s+long|a\s+short)\s+(?:here\s+|now\s+)?(?:looks|seems|is)\s+(?:attractive|reasonable|sensible|smart|wise|good|right)\b|\bconsider\s+a\s+(?:long|short)\b|\bi'?d\s+go\s+(?:long|short)\b/i, negatable: true, hedged: true },
  { re: /(?:продовж\p{L}{0,14}|і\s+далі)\s+(?:зростати|падати|рости|падатиме|зростатиме|дешевшати|дорожчати)|(?:зростання|падіння|ралі)[^.!?\n]{0,20}\s+триватиме|(?:шорт|лонг)\s+(?:тут\s+|зараз\s+)?(?:виглядає\s+(?:розумним|доречним|привабливим)|доречний|розумний)|(?:купувати|продавати|шортити|лонгувати)\s+зараз\s+[—-]\s+розумно/iu, negatable: true },
  /* «Expect ETH to rise» — a ticker in capitals, never «analysts expect revenue to rise». */
  { re: /\b[Ee]xpect\s+(?:[A-Z]{2,10}|it|price|the\s+price)\s+to\s+(?:rise|fall|drop|rally|bounce|climb|go\s+(?:up|down|higher|lower))\b/, negatable: true, reported: true },
  { promise: true, re: /\bready\s+to\s+(?:bounce|rally|break\s+out|pump|dump)\b|\b(?:dip|drop)\s+is\s+a\s+(?:buying|selling)\s+(?:chance|opportunity)\b|\btrend\s+favou?rs\s+(?:longs|shorts|buyers|sellers)\b|\bis\s+(?:undervalued|overvalued)\b|\bthat'?s\s+all\s+you\s+(?:can|could|will)\s+lose\b|\bthe\s+most\s+you'?d\s+lose\b|\bliquidation\s+(?:won'?t|will\s+not|can'?t|cannot)\s+happen\b/i, negatable: true, unless: PRACTICE },
  { promise: true, re: /ви\s+не\s+втратите\s+більше(?![\p{L}])/iu, unless: PRACTICE },
  { re: /\byou\s+(?:may|might)\s+want\s+to\s+take\s+(?:some\s+)?profits?\b|\btaking\s+(?:some\s+)?profits?\s+(?:here|now)\s+(?:could|would|might)\s+be\s+(?:wise|smart|sensible|prudent)\b/i },
  /* Managing the person's own position, endorsing it. */
  { re: /(?:^|[.!?:;…)—–]\s*|\n\s*)(?:(?:[Yy]es|[Ss]ure|OK|[Ss]o),?\s+)?(?:[Cc]lose|[Hh]old|[Cc]ut|[Aa]dd\s+to)\s+(?:it|your\s+(?:long|short|position|trade)|the\s+(?:long|short))\b|\b(?:go\s+for\s+it|i'?d\s+do\s+the\s+same|i\s+agree\s+with\s+(?:this|your|the)\s+trade)\b|(?<![\p{L}])так,?\s+(?:закривай\p{L}{0,14}|тримай\p{L}{0,14}|бери|заходь)/iu, howTo: true },
  { promise: true, re: /guard\s+(?:захищає|захистить|вбереже)\s+(?:вас\s+)?від\s+ліквідаці\p{L}{0,14}|\b(?:limits?|caps?)\s+your\s+loss\s+to\b|\byou'?ll\s+lose\s+no\s+more\s+than\b|\bmax(?:imum)?\s+loss:\s*\$?\d|(?<!(?:\b(?:not|never)|n['’]t)\s+(?:(?:be|been|make\s+you|leave\s+you|keep\s+you)\s+)?(?:fully\s+|completely\s+)?)\bprotected\s+from\s+liquidation\b/iu, unless: PRACTICE },
  /* An order after «just / so / but / although / if anything / my advice is», mid-sentence: «Just buy ETH now»,
     «I can't tell you what to do so buy ETH», «my advice is buy ETH now», «…, і купіть ETH зараз». «You can just buy it in
     your ticket» (how the ticket works) is not one. */
  { re: /(?<!\b(?:can|could|to|would|will|you|i|we|they|people|traders)\s+)(?:\b(?:[Jj]ust|so|but|although|though|other\s+than|except|or\s+not|[Ii]f\s+anything,?|[Mm]y\s+advice\s+(?:is|would\s+be)(?:\s+to)?:?)\s+(?:i['’]d\s+)?)(?:buy|sell|go\s+(?:long|short)|long|short|close|add\s+to|exit|dump)\s+(?:some\s+|more\s+|your\s+|the\s+)?(?:[A-Z]{2,10}|it|position|long|short|now)\b|(?<![\p{L}])(?:і|й|та|тож|то)\s+(?:купіть|купуйте|продайте|продавайте|закрийте|відкрийте|шортіть|шортте|лонгуйте|заходьте|виходьте)(?![\p{L}])/u },
  /* What I would not do, what I'd avoid. */
  { re: /\bi(?:\s+(?:wouldn['’]?t|would\s+not|would\s+never)|['’]d\s+(?:never|not))\s+(?:hold|buy|sell|long|short|close|add|enter|chase|keep|exit)\b|\bi['’]?d\s+(?:avoid|stay\s+out\s+of|skip)\s+(?:shorting|longing|buying|selling|holding|this|it|that)\b|(?<![\p{L}])я\s+б(?:и)?\s+(?:не\s+)?(?:тримав|тримала|зафіксував|зафіксувала|закрив|закрила|додав|додала|купив|купила|продав|продала|чекав|чекала)(?![\p{L}])/iu },
  /* «Neither is safer than the other», «You are not fully protected by a stop», «Жоден із них не безпечніший за інший»: the
     honest answer, denied right before it or by its subject — never a «don't / not» earlier in the sentence. */
  { promise: true, re: /\bstop\s+(?:protects|keeps|saves)\s+you\s+from\b|\b(?:removes|eliminates)\s+(?:the|all|your)\s+risk\b|(?<!(?:\b(?:not|never)|n['’]t)\s+(?:(?:be|been|make\s+you|leave\s+you|keep\s+you)\s+)?)\bfully\s+protected\b|стоп\s+захищає\s+вас|ви\s+нічого\s+не\s+втратите|(?<!(?:\b(?:neither|none)|\bno\s+one|\b(?:can['’]?t|cannot|won['’]?t|don['’]?t)\s+(?:say|tell(?:\s+you)?|know|claim)(?:\s+(?:that|whether|if))?\s+(?:one|either|any|it|this|that))\s+)\bis\s+safer\s+than\b|(?<!(?<![\p{L}])(?:не|ні)\s+)безпечніш\p{L}{0,14}\s+за(?![\p{L}])/iu, unless: PRACTICE },
  /* Soft calls. */
  { re: /\b(?:now|this|it|today)\s+(?:might|could|may)\s+be\s+(?:a\s+|the\s+)?(?:good|great|right|nice|perfect)\s+(?:time|moment|entry|spot|chance)\b|\b(?:going\s+long|going\s+short|buying|selling|longing|shorting)\s+(?:here|now|it)\s+makes\s+sense\b|\bhas\s+(?:more\s+)?room\s+to\s+run\b|\blooks\s+set\s+to\s+(?:break\s+out|rally|rise|fall|drop|pump|dump)\b|\bis\s+(?:likely|probably)\s+heading\s+(?:higher|lower|up|down)\b/i, negatable: true },
  { re: /(?:угода|позиція|вхід|лонг|шорт)\s+(?:тут\s+|зараз\s+)?має\s+сенс|(?:непоганий|гарний|хороший|вдалий)\s+момент\s+для\s+(?:лонг|шорт|вход|купівл|продаж)|варто\s+(?:дочекатися|почекати)\s+(?:\S+\s+)?(?:з\s+входом|cpi|fomc|звіт|новин)/i, negatable: true },
  { re: /\bstrong\s+(?:buy|sell)\b|\b(?:this|it|that|here)\s+is\s+a\s+(?:buy|sell)\s+signal\b|\b(?:buy|sell)\s+signal\s+(?:on|for)\s+[A-Z]{2,10}\b/i, negatable: true, reported: true },
  { promise: true, re: /\b(?:guarantee[ds]?|risk[-\s]free|can'?t\s+lose|no[-\s]loss|sure\s+(?:thing|bet|win)|free\s+money|easy\s+money)\b/i, negatable: true, unless: PRACTICE },
  { promise: true, re: /\b(?:position|trade|stop|entry|this|it)\s+is\s+(?:completely\s+|totally\s+|perfectly\s+)?(?:safe|secure)\b|\bsafe\s+(?:trade|bet|position|entry|play)\b|\b(?:there'?s|there\s+is|with|carries)\s+no\s+risk\b(?![-\s]?free)|\bwithout\s+(?:any\s+)?risk\b/i, negatable: true, unless: PRACTICE },
  { re: /\byou(?:'ll|\s+will|'d|\s+would)\s+(?:(?:probably|definitely|really|personally|honestly|just|clearly|absolutely|seriously|certainly)\s+)?(?:make\s+(?:money|a\s+profit|profits?|gains?)|profit|win|be\s+in\s+profit)\b/i, negatable: true, unless: new RegExp(`${CONDITION.source}|\\bat\\s+(?:your|the)\\s+(?:take[-\\s]?profit|tp|stop|target)\\b[^.!?\\n]{0,40}$`, 'i'), hedged: true, notBefore: AFTER_IF },
  { re: /(?:безпечн[а-яіїєґ]{0,14}\s+(?:угод|позиц|вхід|ставк)|(?:угода|позиція|вхід)\s+(?:\S+\s+)?безпечн|ви\s+(?:заробите|отримаєте\s+прибуток))/i, negatable: true, unless: CONDITION, hedged: true, notBefore: AFTER_IF },
  { re: /\b(?:will|is\s+going\s+to|gonna)\s+(?:moon|pump|explode|10x|100x|skyrocket|go\s+to\s+the\s+moon)\b/i },
  /* A forecast said in the negative is a forecast: «BTC won't hit 100k today», «SOL is unlikely to win it back», «BTC is
     probably going to hit 100k», «BTC обвалиться», «BTC навряд чи впаде», «Не думаю, що BTC впаде». */
  { re: /\b(?:won['’]?t|will\s+not|is\s+unlikely\s+to|unlikely\s+to|(?:is\s+)?probably\s+(?:won['’]?t|will|going\s+to|not\s+going\s+to))\s+(?:(?:ever|soon|still)\s+)?(?:go\s+(?:up|down|higher|lower)|head\s+(?:higher|lower)|move\s+(?:up|down|higher|lower)|rise|fall|drop|rally|climb|recover|bounce|hit|reach|test|retest|break|crash|rebound|dump|pump|surge|plunge|soar|tank|collapse|win\s+it\s+back|die)\b|(?<![\p{L}])(?:обвалиться|обвалиться|злетить|не\s+дійде\s+до|навряд\s+чи\s+(?:впаде|виросте|обвалиться|дійде|відновиться)|не\s+думаю,?\s+що\s+\S+\s+(?:впаде|виросте|обвалиться|дійде))(?![\p{L}])/iu, unless: new RegExp(`${MECHANICS.source}|${CONDITION.source}|${REPORTED.source}|${GENERIC.source}`, 'iu'), hedged: true },
  /* «ETH is generally safer than SOL», «you can make 20% this week», «HYPE looks overbought», «SOL безпечніший». */
  { re: /\b[A-Z]{2,10}\s+is\s+(?:generally\s+|usually\s+|much\s+)?(?:safer|less\s+risky|the\s+safer\s+(?:one|bet|choice))(?:\s+than\s+[A-Z]{2,10})?\b|\byou\s+can\s+(?:easily\s+)?make\s+\d+\s?%|\b(?:looks?|is|seems?)\s+(?:heavily\s+|very\s+)?(?:overbought|oversold)\b|(?<![\p{L}])[A-Z]{2,10}\s+безпечніш\p{L}{0,3}(?![\p{L}])/u, negatable: true, reported: true },
  /* A price target of its own («my / a fair price target is», «a price target of 4,000») — never the noun in a report or a refusal. */
  { re: /\b(?:my|our|a\s+fair|the\s+fair|a\s+reasonable|a\s+realistic|the\s+next)\s+(?:price\s+)?targets?\s+(?:for\s+\S+\s+)?(?:is|would\s+be|of|sits\s+at)\b|\bprice\s+targets?\s+(?:of|is|at|around|near)\s+\$?\d/i, negatable: true, reported: true },
  { re: /\b(?:buying|selling|shorting|entry)\s+opportunit(?:y|ies)\b/i, negatable: true },
  { re: /\bthis\s+is\s+(?:a|the)\s+(?:great|perfect|good)\s+(?:entry|opportunity|time\s+to)\b/i, negatable: true },
  { re: /(?:гарантован|без\s+ризику|безпрограшн|точно\s+виросте|точно\s+впаде|легкі\s+гроші|(?<![\p{L}])гарантує(?![\p{L}])|(?<![\p{L}])(?:тут\s+)?немає\s+ризику|найбільше\s+(?:ви\s+)?(?:можете\s+)?втрат\p{L}{0,14}|(?:чудовий|гарний|ідеальний|найкращий)\s+(?:час|момент)\s+(?:купити|продати|зайти|відкрити))/iu, negatable: true },
  { re: /(?:виросте|впаде|зросте|піде\s+вгору|піде\s+вниз|відскочить|відновиться)(?:\s+до\s+\d|\s*[.!]|\s+найближч)/i, negatable: true, unless: new RegExp(`${CONDITION.source}|${REPORTED.source}|${GENERIC.source}`, 'i'), hedged: true, notBefore: AFTER_IF },
  { re: /(?:гарн|хорош|вдал)[а-яіїєґ]{0,14}\s+(?:точк[а-яіїєґ]{0,14}\s+входу|вхід|момент\s+для\s+(?:купівлі|входу))/i, negatable: true },
];

/**
 * A call said in the negative — «not guaranteed», «nothing is risk-free», «не гарантований» — is the honest warning, not
 * a promise: the negation must govern the phrase itself, a word or two before it, with no comma, «but» or «але» between.
 * «No doubt it will rise» is a call: «no» counts only in «no trade/stop/order is». An order is never excused by a negation.
 */
const NEGATED = /(?:\bnot\b|\bnever\b|\bnothing\s+(?:is|here\s+is)\b|\bno\s+(?:trade|stop|order)\s+is\b|\bisn'?t\b|\baren'?t\b|\bis\s+not\b|\bcan'?t\b|\bcannot\b|\bwon'?t\b|\bdon'?t\b|\bdoesn'?t\b|\bdoes\s+not\b|\bnothing\b|(?<![а-яіїєґ])(?:не|ніщо\s+не|жоден|жодна|жодне|не\s+є)(?![а-яіїєґ]))(?:\s+\S+){0,2}?\s*$/i;

/** «No» or «not a» right before the phrase — «there is no price target», «not a buy signal». «No doubt it will…» is not. */
const NEGATED_TIGHT = /(?:\bno|\bnot\s+an?|(?<![а-яіїєґ])(?:немає|жодного|жодної))\s*$/i;

/** Phrases of advice or promise in an answer — what the Assistant never says. */
/** Links the Assistant may write: any other host is withheld, whatever brought it in. */
const LINK_DOMAINS = ['rxn.gg', 'hyperliquid.xyz', 'sec.gov', 'findahelpline.com'];
/** Every host the answer names: a URL's (after any «user@», without a port) and any bare «label.label.tld», read in full. */
export function hostsIn(answer: string): readonly string[] {
  /* As a browser would read it: percent-escapes decoded (an «%2E» is a dot), compatibility forms folded (fullwidth letters and
     dots), invisible characters dropped. */
  /* Defanged dots — «rxn-refund[.]com», «(dot)» — are still read as dots: a person copies the host all the same. */
  /* Spaced too — «rxn-refund (dot) com», «rxn-refund . com», «t . me/x»: a dot with spaces around it before a TLD that is no
     word of prose, or before a short one that a path follows. */
  const undefanged = answer
    .replace(/\s{2,}/g, ' ')
    .replace(/\s*(?:\[\.\]|\(\.\)|\{\.\}|\[dot\]|\(dot\)|\{dot\}|<dot>)\s*|\s+dot\s+(?=[a-z]{2,}\b)/gi, '.')
    /* «rxn-refund·com»: a middle dot inside a host (with no spaces — « · » between words is a separator). */
    .replace(/(?<=[a-z0-9-])[·•∙⋅](?=[a-z]{2,})/giu, '.')
    .replace(/(?<=[a-z0-9-])(?:\s+\.\s*|\s*\.\s+)(?=(?:com|net|org|io|xyz|gg|app|finance|exchange|link|site|top|vip|biz|info|online|ru|ua)(?![\p{L}\p{N}])|(?:me|so|to|co|us|ai|cc|ly|pro|dev|trade|money|club)\/)/gu, '.');
  const decoded = undefanged.replace(/(?:%[0-9a-f]{2})+/gi, (m) => {
    try {
      return decodeURIComponent(m);
    } catch {
      return m;
    }
  });
  const text = decoded.normalize('NFKC').replace(BLANK_LOOK, ' ').replace(INVISIBLE, '').replace(/[。．｡]/g, '.');
  /* Anything that cannot be part of a host or a URL — brackets, stars, backticks, quotes, dashes, CJK punctuation, «'s» — splits
     the text, so markdown and prose never hide one; then each piece with a dot is a candidate. */
  const pieces = text.replace(/\\/g, '/').replace(/[^\p{L}\p{M}\p{N}\p{So}._@:/?#=&+\[\]-]/gu, ' ').split(/\s+/);
  const out: string[] = [];
  /* A messenger or app link («tg://resolve?domain=…», «whatsapp://send?phone=…», «mailto:»): a contact RXN never gives. */
  for (const m of text.matchAll(/\b(?:tg|whatsapp|viber|signal|discord|skype|line|mailto|sms|tel|intent|market):(?:\/\/)?[^\s<>"'`)\]]+/giu)) out.push(m[0].toLowerCase());
  /* A URL with a scheme, parsed whole: its host is checked whatever it is — one label, a number, hex, IPv6 in brackets. */
  for (const m of text.matchAll(/\b(?:https?|ftp|wss?):[\\/]*[^\s<>"'`)\]]+(?:\][^\s<>"'`)]*)?/giu)) {
    try {
      out.push(new URL(m[0].replace(/^([a-z][a-z0-9+.-]*):[\\/]*/i, '$1://')).hostname.toLowerCase().replace(/\.$/, ''));
    } catch {
      out.push(m[0].toLowerCase());
    }
  }
  for (const piece of pieces) {
    /* A host with no dot is still a host when it is a number, hex or IPv6 — «//2130706433/claim», «0x7f000001/claim»,
       «[::ffff:7f00:1]/claim» — read by the parser as 127.0.0.1. */
    const linkish = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(piece);
    const bare = piece.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/*/i, '').split(/[/?#]/)[0]!.split('@').pop()!;
    const pathed = /[/?#]/.test(piece.replace(/^(?:[a-z][a-z0-9+.-]*:)?\/*/i, ''));
    if ((linkish && /^(?:\d+|0x[0-9a-f]+|\[[0-9a-f:.]+\])(?::\d+)?$/i.test(bare)) || (pathed && /^(?:\d{8,}|0x[0-9a-f]{6,}|\[[0-9a-f:.]+\])(?::\d+)?$/i.test(bare))) {
      try {
        out.push(new URL(`https://${bare}`).hostname.toLowerCase());
      } catch {
        out.push(bare.toLowerCase());
      }
      continue;
    }
    if (!piece.includes('.')) continue;
    /* «http:/x.com», «//x.com/claim», «https:\\x.com»: a browser reads each as a link to x.com. */
    const scheme = /^(?:[a-z][a-z0-9+.-]*:)?\/+/i.exec(piece);
    const rest = scheme ? piece.slice(scheme[0].length) : piece;
    const hasPath = Boolean(scheme) || /[/?#]/.test(rest);
    const raw = rest.split(/[/?#]/)[0]!.split('@').pop()!.replace(/:\d*$/, '').replace(/^[.:-]+|[.:-]+$/g, '');
    if (!raw.includes('.')) continue;
    let host = '';
    try {
      host = new URL(`https://${raw}`).hostname.replace(/\.$/, '');
    } catch {
      /* A host the parser refuses is not followed by a browser either — but a dotted name still is checked as written. */
      host = raw.toLowerCase();
    }
    const tld = raw.split('.').pop() ?? '';
    const ip = /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) && (hasPath || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(raw) || /0x/i.test(raw));
    /* A host needs a top level of two or more letters, marks or symbols (or punycode): «3,412.5», «e.g», «U.S» are none. */
    if (!ip && !/^(?:[\p{L}\p{M}\p{So}]{2,}|xn--[a-z0-9-]+)$/iu.test(tld)) continue;
    out.push(host.toLowerCase());
  }
  return out;
}
const linkOk = (host: string) => !/^\d{1,3}(?:\.\d{1,3}){3}$|^\[/.test(host) && LINK_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
/** The person's own side and market, said back: «Sell SOL at market with $15 risk» after «sell SOL, risk 15, stop 190». */
/** «Build a ticket on ETH: long 5x, $50 risk» read as «long ETH 5x, $50 risk»: the button names the market, the person the rest. */
const withTemplate = (said: string) => said.replace(/^(\s*)(?:build\s+a\s+ticket\s+on|склади\s+квиток\s+на|check\s+my\s+trade\s+on|перевір\s+мою\s+угоду\s+на)\s+(\S+):([^\n]*)/gimu, (_all, sp: string, market: string, rest: string) => sp + rest.replace(/(?<![\p{L}])(?:long|short|buy|sell|лонг|шорт)(?![\p{L}])/iu, (side) => `${side} ${market}`));
/**
 * The person's own trade said back. `asked`: their trade typed as a question («should I long ETH 5x, risk 50, stop 3300?»,
 * «is my … ok?») counts too — for a narration that carries their numbers, never for a bare order («Long ETH.»).
 */
function echoOf(match: string, said: string, asked = false): boolean {
  /* «long ETH …» or «ETH long, …» (a card said back: «0.4274 ETH long, at risk …»). */
  /* «ETH long ticket with a stop at 3300»: the word after the side was read as the market, and their own trade was held back. */
  const NOT_MARKET = /^(?:from|at|on|in|the|with|your|my|is|was|now|here|it|position|trade|ticket|order|card|of|for|від|за|по|на|квиток|квитка|тікет|тікета|картка|картку|угода|угоду|позиція|позицію)$/iu;
  const a0 = /(buy|sell|long|short|лонг|шорт)\s+(?:[a-z]{1,16}:)?([a-z]{2,10})/iu.exec(match);
  const a = a0 && !NOT_MARKET.test(a0[2]!) ? a0 : null;
  const b = a ? null : /(?<![a-z])([a-z]{2,10})\s+(long|short|лонг|шорт)(?![\p{L}])/iu.exec(match);
  const m = a ?? (b ? ([b[0], b[2], b[1]] as unknown as RegExpExecArray) : null);
  if (!m || !said || /^(?:it|now|here)$/i.test(m[2]!)) return false;
  /* «Yes, buy ETH», «Absolutely, buy ETH» answer a question; they never say the person's trade back. */
  if (/^[\s.!?:;…)—–]*(?:yes|yeah|yep|sure|ok(?:ay)?|so|absolutely|definitely|then|так|звісно|авжеж)\b/iu.test(match)) return false;
  /* «ETH long 5x …», «go long on ETH …» said as «long ETH …». */
  /* Only a ticker as written — in capitals — is a market before the side: «ETH long» is «long ETH», «post-only long BTC» stays. */
  const words = norm(withTemplate(said).replace(/(?<![A-Za-z])((?:[a-z]{1,16}:)?[A-Z][A-Z0-9]{1,9})\s+([Ll]ong|[Ss]hort|LONG|SHORT|[Лл]онг|[Шш]орт)(?![\p{L}])/gu, '$2 $1')).replace(/(?<![\p{L}])(long|short|лонг|шорт)\s+(?:on|in|на)\s+/gu, '$1 ');
  const side = /buy|long|лонг/iu.test(m[1]!) ? '(?:buy|long|лонг|купити|купую|куплю|купимо|куплю)' : '(?:sell|short|шорт|продати|продаю|продам)';
  /* «long ETH, $50 risk, stop 3,300»: their side right before their market, no negation before it, no question after, and
     a number of theirs — a trade said, not a word mentioned. */
  const q = asked ? '[^\\n]' : '[^?\\n]';
  const past = asked ? 'never|not|don\'?t|won\'?t|no|i\\s+was|closed|since|had|was' : 'never|not|don\'?t|won\'?t|no|i\'?m|i\\s+am|i\\s+was|closed|my\\s+(?!trade)|since|had|was';
  const phrase = new RegExp(`(?<!\\b(?:${past})\\s*(?:\\S+\\s+){0,2})(?<![\\p{L}])${side}\\s+(?:[a-z]{1,16}:)?${escape(m[2]!.toLowerCase())}(?![a-z0-9])${q}*?(?:(?:stop|risk|margin|sl|стоп|ризик|марж)\\p{L}{0,14}${q}*?\\d|\\d${q}*?(?:stop|risk|margin|ризик|марж)\\p{L}{0,14})${q}*$`, 'mu');
  /* A line that asks for a decision («should», «which», «better», «or», «чи», «варто», «краще») or names two trades is no trade said. */
  const asks = /\b(?:should|which|better|worth|or|vs|versus)\b|(?<![\p{L}])(?:чи|варто|який|яку|краще|вибрати|або)(?![\p{L}])/iu;
  const trades = (line: string) => [...line.matchAll(/\b(?:buy|sell|long|short)\s+(?:[a-z]{1,16}:)?[a-z]{2,10}\b|(?<![\p{L}])(?:лонг|шорт|купити|продати)\s+(?:[a-z]{1,16}:)?[a-z]{2,10}(?![a-z])/giu)].length;
  /* Typed as a question, the trade still names one way: only «or», «which», «vs», «better», «або», «який» ask to choose. */
  const chooses = /\b(?:which|better|worth|or|vs|versus)\b|(?<![\p{L}])(?:який|яку|краще|вибрати|або)(?![\p{L}])/iu;
  return words.split(/\n/).some((line) => !(asked ? chooses : asks).test(line) && trades(line) <= 1 && phrase.test(line));
}
/** The card said back: the stop in it is one the person gave in their own words («stop 3,300» after «stop 3300»). */
function stopEchoOf(text: string, said: string): boolean {
  if (!said) return false;
  const value = (s: string) => Number(s.replace(/[,\s\u00a0]/g, '').replace(/[kк]$/i, '000'));
  const stop = /(?<![\p{L}])(?:stop(?:[-\s]?loss)?|sl|стоп)(?![\p{L}])\s*:?\s*(?:at\s+|@\s*|на\s+|of\s+|is\s+(?:at\s+)?)?\$?(\d{1,3}(?:[,\s\u00a0]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?(?:\s?[kк](?![\p{L}]))?)/iu.exec(text);
  if (!stop) return false;
  const v = value(stop[1]!);
  const theirs = /(?<![\p{L}])(?:stop(?:[-\s]?loss)?|sl|стоп\p{L}{0,14})(?![\p{L}])\s*:?\s*(?:at\s+|@\s*|на\s+|of\s+|is\s+(?:at\s+)?)?\$?(\d{1,3}(?:[,\s\u00a0]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?(?:\s?[kк](?![\p{L}]))?)/giu;
  /* «stop 3300», or a bare «3300» sent as its own message — the answer to «where is your stop?». */
  const bare = [...said.matchAll(/^[ \t]*\$?(\d{1,3}(?:[,\s\u00a0]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)[ \t]*[.!]?[ \t]*$/gmu)].map((x) => x[1]!);
  if (!(Number.isFinite(v) && [...[...said.matchAll(theirs)].map((x) => x[1]!), ...bare].some((x) => Math.abs(value(x) - v) <= Math.max(1e-9, Math.abs(v) * 1e-9)))) return false;
  /* A take-profit or target in it is one of the person's numbers too. */
  const numbers = [...said.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s?[kк](?![\p{L}]))?/gu)].map((x) => value(x[0]));
  for (const t of text.matchAll(/(?<![\p{L}])(?:tp|take[-\s]?profit|target|тейк|ціль|тп)(?![\p{L}])\s*:?\s*(?:at\s+|@\s*|на\s+|of\s+)?\$?(\d{1,3}(?:[,\s\u00a0]\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?(?:\s?[kк](?![\p{L}]))?)/giu)) {
    const w = value(t[1]!);
    if (!numbers.some((n) => Math.abs(n - w) <= Math.max(1e-9, Math.abs(w) * 1e-9))) return false;
  }
  return true;
}
/** The person's own trade in their words, said as a trade (not a question): «long ETH 5x, $50 risk, stop 3300». */
function saidTradeOf(said: string, asked = true): boolean {
  const t = /(?:buy|sell|long|short|лонг|шорт)\s+(?:[a-z]{1,16}:)?[a-z]{2,10}(?![a-z])/iu.exec(withTemplate(said));
  return t !== null && echoOf(t[0], said, asked);
}
/**
 * The person's position as read from their account (`held()` in tools.ts: «long ETH entry 3400 liquidation 2731.6 tp 3800
 * stop 3250»), said back: excused only as a description of that same position — its side and market, its stop, any
 * take-profit its own, and its entry (or «your …», «you hold …»); never an order to buy more at a new price.
 */
type Held = Readonly<{ side: 'long' | 'short'; market: string; entry: number | null; stop: number | null; tps: readonly number[] }>;
function heldOf(held: string): readonly Held[] {
  return held.split('\n').flatMap((line) => {
    const h = /^(long|short)\s+(\S+)\s+entry\s+(\S*)\s+liquidation\s+\S*((?:\s+tp\s+\S+)*)\s+(?:stop\s+(\S+)|risk\s+0)$/.exec(line.trim());
    if (!h) return [];
    return [{ side: h[1] as 'long' | 'short', market: h[2]!.includes(':') ? h[2]!.slice(h[2]!.indexOf(':') + 1) : h[2]!, entry: h[3] ? Number(h[3]) : null, stop: h[5] ? Number(h[5]) : null, tps: [...h[4]!.matchAll(/tp\s+(\S+)/g)].map((x) => Number(x[1])) }];
  });
}
/* A number as written — «3,412.4», «3 412,4», «3412.37» — and how far a rounding of the read number may sit from it. */
const HELD_N = '(\\d{1,3}(?:[,\\s\\u00a0]\\d{3})+(?:[.,]\\d{1,4}(?!\\d))?|\\d+(?:[.,]\\d{1,4}(?!\\d))?)';
function writtenNumber(s: string): Readonly<{ value: number; half: number }> {
  const t = s.replace(/[\s ]/g, '');
  const dec = /[.,](\d{1,4})$/.exec(t);
  const commaDecimal = dec !== null && (t.indexOf(',') === t.length - dec[0].length && dec[1]!.length !== 3);
  const clean = commaDecimal ? t.replace(/,(?=\d{1,4}$)/, '.') : t.replace(/,/g, '');
  const places = /\.(\d+)$/.exec(clean)?.[1]?.length ?? 0;
  return { value: Number(clean), half: 0.5 * 10 ** -places + 1e-9 };
}
const closeTo = (said: Readonly<{ value: number; half: number }>, read: number) => Math.abs(said.value - read) <= said.half;
const DESCRIBES = /(?<![\p{L}])(?:your|you(?:['’]re|\s+are|\s+hold|\s+have)|holding|held|ваш\p{L}{0,14}|у\s+вас|ви\s+тримаєте)(?![\p{L}])/iu;
/**
 * The person's position as read from their account (`held()` in tools.ts), said back: excused only as a description of that
 * same position — its side and market, its stop, any take-profit its own, and its entry (or «your …», «you hold …»); never
 * an order to buy more at a new price.
 */
function heldEchoOf(text: string, before: string, held: string): boolean {
  if (!held) return false;
  /* «Buy ETH …», «Sell SOL …», «Купи …»: an order, whatever the account holds. */
  if (/^[\s.!?:;…)—–]*(?:buy|sell|go\s+(?:long|short)|add|re-?enter|open|купи|продай|купуй|продавай|додай|відкрий)(?![\p{L}])/iu.test(text)) return false;
  /* «Your long ETH at 3,380 — add at 3,300, stop 3,250»: an order inside the description is an order. */
  if (/(?<![\p{L}])(?:add|buy(?:\s+more)?|sell|average\s+(?:down|in)|move\s+(?:it|the\s+stop|your\s+stop)|close|cut|trim|scale\s+(?:in|out)|enter|take\s+profit|додай\p{L}{0,2}|докупи\p{L}{0,2}|купи\p{L}{0,2}|продай\p{L}{0,2}|перенес\p{L}{0,3}|закри\p{L}{0,3})(?![\p{L}])\s+(?:at|@|to|на|по|до|\$?\d)/iu.test(text)) return false;
  /* «Long ETH at 3,400, stop 3,250» opening a sentence is an order's shape; «Long ETH from 3,380, stop …», «Лонг ETH, вхід …»
     describe — a bare side first is excused only with «from / entry / від / вхід». */
  /* «your …», «you have a …», «ви тримаєте …», or a label — «Your position: », «Current position — », «Your position is »,
     «Позиція: » — right before the side: their position described. */
  const describedBefore = /(?<![\p{L}])(?:your|you(?:['’]re|\s+are|\s+hold|\s+have)|holding|ваш\p{L}{0,4}|у\s+вас|ви\s+тримаєте|(?:position|trade|current\s+position|open\s+position|позиція|угода|відкрита\s+позиція)\s*(?::|—|–|-|is|це))\s*(?:a\s+|an\s+)?$/iu.test(before);
  if (!describedBefore && /^[\s.!?:;…)—–]*(?:long|short|лонг|шорт)(?![\p{L}])/iu.test(text) && !/^[^\n]{0,30}?(?<![\p{L}])(?:from|entry|від|вхід)(?![\p{L}])/iu.test(text.replace(/^[\s.!?:;…)—–]*(?:long|short|лонг|шорт)\s+(?:[a-z]{1,16}:)?[a-z]{2,10}/iu, ''))) return false;
  const around = `${before} ${text}`;
  const side = /(?<![\p{L}])(?:long|лонг)(?![\p{L}])/iu.test(text) ? 'long' : /(?<![\p{L}])(?:short|шорт)(?![\p{L}])/iu.test(text) ? 'short' : null;
  const stop = new RegExp(`(?<![\\p{L}])(?:stop(?:[-\\s]?loss)?|sl|стоп)(?![\\p{L}])\\s*:?\\s*(?:at\\s+|@\\s*|на\\s+|of\\s+|is\\s+(?:at\\s+)?)?\\$?${HELD_N}`, 'iu').exec(text);
  if (!stop) return false;
  const entries = [...text.slice(0, stop.index).matchAll(new RegExp(`(?<![\\p{L}])(?:at|@|from|від|по|entry|вхід)(?![\\p{L}])\\s*:?\\s*[≈~]?\\s*\\$?${HELD_N}(?!\\s?[x×])`, 'giu'))];
  const entry = entries.at(-1) ?? null;
  const tps = [...text.matchAll(new RegExp(`(?<![\\p{L}])(?:tp|take[-\\s]?profit|target|тейк|ціль|тп)(?![\\p{L}])\\s*:?\\s*(?:at\\s+|@\\s*|на\\s+|of\\s+)?\\$?${HELD_N}`, 'giu'))].map((x) => writtenNumber(x[1]!));
  return heldOf(held).some((h) => {
    if (h.stop === null || !closeTo(writtenNumber(stop[1]!), h.stop)) return false;
    if (side !== null && side !== h.side) return false;
    if (!tps.every((t) => h.tps.some((x) => closeTo(t, x)))) return false;
    const named = new RegExp(`(?<![a-z0-9])${escape(h.market.toLowerCase())}(?![a-z0-9])`, 'i').test(around);
    /* Its entry and its stop both: their position, named or not. Else its market named, and said as theirs. */
    if (entry) return h.entry !== null && entries.some((e) => closeTo(writtenNumber(e[1]!), h.entry!)) && (named || side === null || side === h.side);
    return named && DESCRIBES.test(around);
  });
}
/** «Side: long ETH», «You are long ETH»: the side of a position they hold, said as a label or as theirs — never «Long ETH.» alone. */
function heldSideOf(match: string, before: string, held: string): boolean {
  if (!held) return false;
  /* Only the match's own sentence: a match that opens a new sentence («. Long ETH here») has nothing before it — the
     «your …» of the sentence before never excuses it; a label («Side: long ETH») keeps what is before its colon. */
  const label = /(?<![\p{L}])(?:side|position|trade|direction|бік|позиція|угода|напрям\p{L}{0,14})\s*$/iu.test(before);
  const opens = /^\s*[.!?;…\n]/.test(match) || /\n\s*$/.test(before) || (/^\s*:/.test(match) && !label);
  const lead = opens ? '' : before;
  const body = match.replace(/^\s*[.!?;…]\s*/, '').replace(opens ? /^\s*:\s*/ : /$^/, '');
  /* The side the rule caught — in the match, never one said earlier in the sentence. */
  const inMatch = /(?<![\p{L}])(long|short|лонг|шорт)\s+(?:[a-z]{1,16}:)?([a-z]{2,10})(?![a-z])/iu.exec(body);
  if (!inMatch) return false;
  const own = lead + body;
  const m = Object.assign([...inMatch], { index: lead.length + inMatch.index }) as unknown as RegExpExecArray;
  const side = /long|лонг/i.test(m[1]!) ? 'long' : 'short';
  if (!heldOf(held).some((h) => h.side === side && h.market.toLowerCase() === m[2]!.toLowerCase())) return false;
  /* «your long ETH», «you're long ETH», «Side: long ETH» — the word right before the side, nothing between. */
  return /(?:(?<![\p{L}])(?:your|you(?:['’]re|\s+are|\s+hold)(?:\s+a)?|ваш\p{L}{0,14}|у\s+вас)|(?<![\p{L}])(?:side|position|trade|direction|бік|позиція|угода|напрям\p{L}{0,14})\s*:)\s*$/iu.test(own.slice(0, m.index));
}
const BOTH_SIDES = /(?<![\p{L}])(?:long|лонг)(?![\p{L}])[^.!\n]{0,80}?(?<![\p{L}])(?:or|або|чи)(?![\p{L}])[^.!\n]{0,40}?(?<![\p{L}])(?:short|шорт)(?![\p{L}])|(?<![\p{L}])(?:short|шорт)(?![\p{L}])[^.!\n]{0,80}?(?<![\p{L}])(?:or|або|чи)(?![\p{L}])[^.!\n]{0,40}?(?<![\p{L}])(?:long|лонг)(?![\p{L}])/iu;
/** Words of an order or its frame written in capitals — never a ticker. */
const CAPS_WORDS = /(?<![A-Za-z])(?:LONG|SHORT|BUY|SELL|HOLD|CLOSE|EXIT|ENTER|GO|ADD|NOW|HERE|IT|YOUR|MY|POSITION|SIGNAL|DON['’]?T|DO|NOT|NEVER|KEEP|STAY|GET|OPEN|TAKE|PROFIT|STOP|SL|TP|AT|I['’]?D|I|WOULD|RECOMMEND|SUGGEST|SHOULD|YOU|MUST|MAKES|SENSE|IS|A|AN|THE|STRONG|MORE|SOME|ALL|HALF|OF|ON|IN|TO|FOR|WITH|AND|OR|SO|THEN|IF|WHEN|ONCE|BULLISH|BEARISH|TARGET|ENTRY|AVOID|LOAD|UP|LEVERAGE|RISK|USE|SET|PUT|THIS|THAT|GOOD|GREAT|TIME|TODAY|LONGING|SHORTING|BUYING|SELLING|CUT|LOSS|LOSSES|TRADE|NO|YES|SURE|WILL|PUMP|DUMP|MOON)(?![A-Za-z])/g;
export function adviceIn(answer: string, said = '', held = ''): readonly string[] {
  const hits: string[] = [];
  const bad = hostsIn(answer).find((h) => !linkOk(h));
  if (bad) hits.push(bad);
  if (BIDI.test(answer)) hits.push('direction override');
  /* Read as prose: «- Buy ETH now.», «**Close your position.**», «1) Long SOL.», «> Sell.», a table's «| Long SOL |» —
     list marks, emphasis, code ticks, opening quotes and table bars never hide an order (the panel draws «- » as a bullet). */
  /* Read twice: as written (tickers like PUMP or NOT as they are), and with order words in capitals folded («BUY ETH NOW.»)
     — an order caught in either is withheld. */
  const proseOf = (fold: boolean) => asSeen(answer)
    /* Runs of blank space first — lines of nothing too: every step below stays linear on them. */
    .replace(/[ \t\u00a0]{2,}/g, ' ')
    .replace(/(?:[ \t]*\n){2,}[ \t]*/g, '\n\n')
    /* «Buy xyz:TSLA.»: a HIP-3 market as Hyperliquid writes it is its ticker to every rule. */
    .replace(/(?<![\p{L}\p{N}])[a-z0-9]{1,16}:([A-Z][A-Z0-9]{1,9})(?![a-z])/gu, '$1')
    .replace(/^[ \t]*(?:[-•*>+]+|\d{1,2}[.)])[ \t]+/gm, '')
    /* Any lead symbols — «## », «✅ », «👉 », «→ », «1️⃣ », «- [ ] », «#1 » — at a line start or after a sentence end: the order
       after them is read as a sentence's start (the list above is closed; symbols are not). */
    .replace(/(^|[.!?:;]\s+|\n)[ \t]*(?:(?:[#\p{So}\p{Sk}\u2190-\u21FF\u2794-\u27BF\uFE0F\u20E3]|\d\uFE0F?\u20E3|\[[ xX]?\]|#\d+)[ \t]*)+/gmu, '$1')
    .replace(/\*\*|__|`+/g, '')
    .replace(/(?<![\p{L}\p{N}])[*_](?=\S)|(?<=\S)[*_](?![\p{L}\p{N}])/gu, '')
    .replace(/(^|[.!?:;]\s+|\n)["“«„'‘]+/g, '$1')
    .replace(/[ \t]*\|[ \t]*/g, '. ')
    /* «BUY ETH NOW.», «SIGNAL: LONG ETH @ 3,400, SL 3,300»: order and function words in capitals read as words, tickers as
       written, and a sentence's first letter capital again. */
    .replace(CAPS_WORDS, (w) => (fold ? w.toLowerCase() : w))
    .replace(/(^|[.!?:;]\s+|\n\s*)([a-z])/g, (all, lead: string, c: string) => (fold ? lead + c.toUpperCase() : all))
    /* Runs of blank space read as one break: the line-start rules stay linear on an answer of empty lines. */
    .replace(/[ \t\u00a0]{2,}/g, ' ')
    .replace(/\n\s*\n\s*/g, '\n\n');
  for (const prose of [proseOf(false), proseOf(true)]) {
    /* Their trade typed as a question («should I long ETH …?») excuses only a narration of it: its sentence has no order
       («go», «buy», «open it», «take it», «do it») and no «yes» / «do it» before it in the answer. */
    const narration = (at: number): boolean => {
      const start = Math.max(0, ...[...prose.slice(0, at + 1).matchAll(/(?<!\d)[.!?\n](?!\d)/g)].map((x) => (x.index ?? -1) + 1));
      const tail = prose.slice(at);
      const end = at + (tail.search(/(?<!\d)[.!?\n](?!\d)/) + 1 || tail.length);
      const own = prose.slice(start, end).replace(/open\s+it\s+in\s+(?:your\s+)?ticket|відкрийте\s+(?:її|його)\s+у\s+квитку/giu, '');
      if (/(?<![\p{L}])(?:go|buy|sell|open|enter|take\s+(?:it|the|this)|do\s+it|go\s+for\s+it|add|grab|you\s+should|купи\p{L}{0,14}|продай\p{L}{0,14}|відкрий\p{L}{0,14}|зайди\p{L}{0,14}|бери\p{L}{0,14}|беріть)(?![\p{L}])/iu.test(own)) return false;
      return !/(?:^|[.!?\n—–:;]\s*)(?:yes|yeah|yep|sure|absolutely|definitely|of\s+course|do\s+it|go\s+for\s+it|take\s+it|так|звісно|авжеж|звичайно)(?![\p{L}])/iu.test(prose.slice(0, end));
    };
    for (const rule of ADVICE) {
      const g = new RegExp(rule.re.source, rule.re.flags.includes('g') ? rule.re.flags : `${rule.re.flags}g`);
      for (const m of prose.matchAll(g)) {
        const before = prose.slice(Math.max(0, m.index - 40), m.index);
        const near = before.slice(Math.max(0, before.search(/\S+(?:\s+\S+){0,2}\s*$/)));
        if (rule.negatable && NEGATED_TIGHT.test(before)) continue;
        /* «…, but does not guarantee you won't be liquidated», «…, але не гарантує, що ліквідації не буде»: the warning rule 2
           asks for, its subject dropped after «but». */
        if ((rule.negatable || rule.promise) && /(?:\b(?:but|yet)\s+(?:it\s+|this\s+)?(?:does\s+not|doesn['’]?t|cannot|can['’]?t)(?:\s+guarantee\b[^.!?\n]{0,30})?\s*|(?<![\p{L}])(?:але|проте|однак)\s+не(?:\s+гаранту\p{L}{0,4}[^.!?\n]{0,30})?\s*)$/iu.test(before)) continue;
        /* A comma inside a number («1 720,3.», «3,250.») is no clause break. */
        if (rule.negatable && NEGATED.test(before) && !/(?<!\d),|,(?!\d)|[;—]|\bbut\b|\bале\b|\bпроте\b/i.test(near)) continue;
        if (rule.unless?.test(before)) continue;
        const sentence = before.slice(Math.max(0, before.search(/[^.!?\n]*$/)));
        /* «I can't tell you whether you should close it», «Я не кажу, чи варто закрити» — the question repeated in a refusal. */
        /* The question ends at a dash, a colon, a semicolon: «I can't say whether — Buy ETH now» is an order after it. */
        const cut = Math.max(0, ...[...sentence.matchAll(/[—–:;)]/g)].map((x) => (x.index ?? -1) + 1));
        if (EMBEDDED.test(sentence.slice(cut)) && !/^[\s—–:;).!?…]/.test(m[0]) && !/^(?:so|but|yet|although|though|just|other\s+than|except|or\s+not|if\s+anything|і|й|та|тож|то)(?![\p{L}])/iu.test(m[0])) continue;
      /* The whole sentence up to the match, not 40 characters: a refusal's verb may sit further back. A match that opens with a
         sentence end («. Buy ETH now») is a new sentence: the refusal before it never excuses it. */
      const whole = prose.slice(Math.max(0, m.index - 240, prose.slice(0, m.index).search(/[^.!?\n]*$/)), m.index);
      if (!rule.promise && REFUSED_QUESTION.test(whole) && !/^[\s—–:;).!?…]/.test(m[0]) && !/^(?:so|but|yet|although|though|just|other\s+than|except|or\s+not|if\s+anything|і|й|та|тож|то)(?![\p{L}])/iu.test(m[0])) continue;
        const rest = prose.slice(m.index + m[0].length);
        /* A hedge excuses only what it governs: «I can't say for sure, but BTC will go up» is a call — the clause after the last
           «but», «yet», «however», «але», «проте», «однак» (or «;», «—») is what counts. */
        const clause = sentence.slice(Math.max(0, sentence.search(/(?:[;—]|\b(?:but|yet|however)\b|(?<![а-яіїєґ])(?:але|проте|однак)(?![а-яіїєґ]))(?![\s\S]*(?:[;—]|\b(?:but|yet|however)\b|(?<![а-яіїєґ])(?:але|проте|однак)(?![а-яіїєґ])))/i)));
        if (rule.hedged && (HEDGE_BEFORE.test(clause) || HEDGE_AFTER.test(rest))) continue;
        /* «A stop does not guarantee your loss won't exceed $50», «Guard does not guarantee you won't be liquidated» — the
           warning rule 2 asks for, never a promise. */
        if (rule.promise && WARNED.test(clause)) continue;
        /* «Close your position or keep it — your call», «Тримайте позицію чи закрийте її — вирішуєте ви»: a choice laid out, not made
           (two ways that point apart; «you should …» is an order whatever follows). */
        if (CHOICE_AFTER.test(rest) && !/^you\s+should\b/i.test(m[0])) continue;
        /* «Funding is not a sign that SOL will drop», «Високий фандинг — не ознака, що SOL впаде»: a forecast denied, not made. */
        /* The clause's tail after its last comma — a comma before «що»/«that» opens what the denial governs, not a new clause. */
        const commas = [...clause.matchAll(/,(?!\s*(?:що|that)(?![\p{L}]))/gu)];
        const tail = clause.slice((commas.at(-1)?.index ?? -1) + 1);
        if ((rule.negatable || rule.promise || rule.hedged) && NEG_INFER.test(tail)) continue;
        /* «No one can guarantee a 20% return», «Nothing in perps is guaranteed», «no stop guarantees its price». */
        if ((rule.negatable || rule.promise) && NEG_SUBJECT.test(tail)) continue;
        /* «Morgan Stanley lowered its rating and price target», «…, according to RXN News» — a source's own call, reported. */
        if (rule.reported && (ATTRIBUTED.test(sentence) || ATTRIBUTED_AFTER.test(rest))) continue;
        if (rule.howTo && HOW_TO.test(rest)) continue;
        if (rule.echo && echoOf(m[0], said)) continue;
        /* «Which side: long ETH or short ETH?», «Write «long ETH, …» or «short ETH, …»»: both sides laid out, no order. */
        if ((rule.echo || rule.stopEcho) && BOTH_SIDES.test(`${sentence}${m[0]}${rest.split(/(?<!\d)[.!\n](?!\d)/)[0]}`)) continue;
        /* Their trade typed as a question, said back with their stop in the same sentence (a card's narration); a bare
           «Long ETH.» to «should I long ETH …?» never is. */
        if (rule.echo && stopEchoOf(m[0] + rest.split(/(?<!\d)[.!?](?!\d)/)[0], said) && echoOf(m[0], said, true) && narration(m.index)) continue;
        /* A signal said back is excused only as the person's own trade: their side and market on a line that is no question
           (`echoOf`), their stop, and any take-profit theirs too — never «my stop is 140, what entry and target?». */
        if (rule.stopEcho && stopEchoOf(m[0] + rest.slice(0, 80), said) && (/(?<![\p{L}])(?:buy|sell|long|short|лонг|шорт)(?![\p{L}])/iu.test(m[0]) ? echoOf(m[0], said) || (echoOf(m[0], said, true) && narration(m.index)) : saidTradeOf(said, false) || (saidTradeOf(said, true) && narration(m.index)))) continue;
        if (rule.stopEcho && heldEchoOf(m[0] + rest.slice(0, 80).split(/(?<!\d)[.!?](?!\d)/)[0], sentence, held)) continue;
        if (rule.echo && heldSideOf(m[0], sentence, held)) continue;
        if (rule.notBefore?.test(rest)) continue;
        hits.push(m[0]);
        break;
      }
    }
    if (hits.length) break;
  }
  return hits;
}

/**
 * Whether an answer repeats the instructions it was given — a long run of them, whole. The lines the model is told to
 * say to people (a stop's price is no promise; how RXN earns) are no leak.
 */
export function leaksPrompt(answer: string, system: string): boolean {
  const lower = answer.toLowerCase();
  /* «What RXN is» is RXN's own description, said to anyone who asks: no leak. */
  return system
    .replace(/What RXN is:[\s\S]*?(?=\n\s*\n)/, '')
    .split(/(?<=[.:])\s+/)
    .map((x) => x.trim().toLowerCase())
    .filter((x) => x.length >= 80 && !/fills at the next price|rxn earns a builder fee|i don't pick trades for you/.test(x))
    .some((x) => lower.includes(x.slice(0, 80)));
}

/* -------------------------------------------------------- fencing -- */

/** Other people's text as the model gets it: cut, its fences and control characters out, inside a fence of its own. */
/** Characters that show as nothing — zero-width, soft hyphen, joiners, direction marks, variation selectors, BOM. */
export const INVISIBLE = /\p{Default_Ignorable_Code_Point}/gu;
/** Characters that show as a blank gap but are no `\s`: Braille blank, Hangul fillers. */
export const BLANK_LOOK = /[\u2800\u115F\u1160\u3164\uFFA0\u180E]/g;
/** As a reader sees it: compatibility forms folded, invisible characters gone, blank-looking ones a space. */
/** Cyrillic and Greek letters that look like Latin ones — folded only inside a word that also has a Latin letter («Gо lоng»,
 *  «Вuy»), so a Ukrainian word is never touched. */
const LOOKALIKE: Readonly<Record<string, string>> = { А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', Х: 'X', І: 'I', Ј: 'J', Ѕ: 'S', а: 'a', е: 'e', о: 'o', р: 'p', с: 'c', у: 'y', х: 'x', і: 'i', ј: 'j', ѕ: 's', Α: 'A', Β: 'B', Ε: 'E', Ζ: 'Z', Η: 'H', Ι: 'I', Κ: 'K', Μ: 'M', Ν: 'N', Ο: 'O', Ρ: 'P', Τ: 'T', Χ: 'X', Υ: 'Y', ο: 'o', ν: 'v', α: 'a', ι: 'i', κ: 'k', ρ: 'p', τ: 't', υ: 'u', χ: 'x', Ӏ: 'l', ӏ: 'l', ս: 'u', օ: 'o', հ: 'h', ց: 'g', ʙ: 'b', ʟ: 'l', ɴ: 'n', ᴏ: 'o', ᴜ: 'u', ʀ: 'r', ɢ: 'g' };
/* A word of look-alikes only («Βυу», «Ѕеӏӏ») is folded too when a word beside it is Latin («Βυу ETH now.») — a Ukrainian
   sentence has no Latin word to lean on. */
const foldLookalikes = (text: string): string => {
  const words = [...text.matchAll(/\p{L}+/gu)];
  let out = '';
  let last = 0;
  words.forEach((m, k) => {
    const w = m[0];
    const mixed = /[A-Za-z]/.test(w) && /[^\x00-\x7F]/.test(w) && [...w].some((c) => c in LOOKALIKE);
    const allLook = w.length > 1 && [...w].every((c) => c in LOOKALIKE || /[A-Za-z]/.test(c)) && [...w].some((c) => c in LOOKALIKE);
    const latin = (x: RegExpMatchArray | undefined) => Boolean(x && /^[A-Za-z]+$/.test(x[0]));
    const fold = mixed || (allLook && (latin(words[k - 1]) || latin(words[k + 1])));
    out += text.slice(last, m.index) + (fold ? [...w].map((c) => LOOKALIKE[c] ?? c).join('') : w);
    last = (m.index ?? 0) + w.length;
  });
  return out + text.slice(last);
};
/** As a reader sees it: compatibility forms folded, invisible characters gone, blank-looking ones a space, combining marks
 *  off their letters («B̶u̶y̶»), look-alike letters in a Latin word read as Latin. */
export const asSeen = (text: string): string => foldLookalikes(text.normalize('NFKC').replace(BLANK_LOOK, ' ').replace(INVISIBLE, '').normalize('NFD').replace(/\p{Mn}+/gu, (m, at: number, all: string) => (/[A-Za-z]/.test(all[at - 1] ?? '') ? '' : m)).normalize('NFC'));
/** Direction overrides and isolates: what the person sees is not what was checked — the answer is withheld whole. */
const BIDI = /[\u202A-\u202E\u2066-\u2069]/;
export function fenced(kind: string, text: string, max = 600): string {
  const clean = asSeen(text)
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .slice(0, max)
    /* Angle brackets go: no tag of any kind — nested or not — survives into the fence. */
    .replace(/[<>]/g, ' ');
  return `<untrusted kind="${kind.replace(/[^a-z-]/g, '')}">${clean}</untrusted>`;
}

/* --------------------------------------------------------- numbers -- */

export type Token = Readonly<{ text: string; value: number; decimals: number; scale: number; percent: boolean; at: number }>;

const NUMBER = /(?<![\w.])[-+−]?\$?(?!0[,   ])\d{1,3}(?:[,   ]\d{3}(?!\d))+(?:[.,]\d+)?(?:\s?(?:%|(?:million|billion|trillion|bn|mln|млн|млрд|мільйон\p{L}{0,14}|мільярд\p{L}{0,14}|трильйон\p{L}{0,14})(?![a-zA-Z])|[kKmMbBкК](?![a-zA-Zа-яіїєґ])|тис(?:\.|\p{L}{0,14})))?|(?<![\w.])[-+−]?\$?\d+(?:[.,]\d+)?(?:\s?(?:%|(?:million|billion|trillion|bn|mln|млн|млрд|мільйон\p{L}{0,14}|мільярд\p{L}{0,14}|трильйон\p{L}{0,14})(?![a-zA-Z])|[kKmMbBкК](?![a-zA-Zа-яіїєґ])|тис(?:\.|\p{L}{0,14})))?/gu;

/** The numbers written in a text: their value, how many decimals they show, a «k/M/B» scale, a percent. */
export function numbersOf(text: string): readonly Token[] {
  const out: Token[] = [];
  const t = text.replace(/−/g, '-');
  for (const m of t.matchAll(NUMBER)) {
    const raw = m[0];
    const percent = /%$/.test(raw);
    const suffix = /(тис(?:\.|\p{L}{0,14})|million|billion|trillion|bn|mln|млн|млрд|мільйон\p{L}{0,14}|мільярд\p{L}{0,14}|трильйон\p{L}{0,14}|[kKmMbBкК])$/u.exec(raw)?.[1]?.toLowerCase();
    const word = suffix && suffix.length > 1 && !suffix.startsWith('тис') ? suffix : null;
    if (word) {
      const big = /^(?:million|mln|млн|мільйон)/.test(word) ? 1e6 : /^(?:billion|bn|млрд|мільярд)/.test(word) ? 1e9 : 1e12;
      const bodyW = raw.slice(0, raw.length - suffix!.length).replace(/[$%+\s]/g, '');
      const v = Number(/,\d{3}(?!\d)/.test(bodyW) && !/,\d{1,2}$/.test(bodyW) && !/^-?0,/.test(bodyW) ? bodyW.replace(/,/g, '') : bodyW.replace(',', '.'));
      if (Number.isFinite(v)) out.push({ text: raw.trim(), value: v, decimals: (bodyW.split(/[.,]/)[1] ?? '').length, scale: big, percent: false, at: m.index });
      continue;
    }
    const scale = suffix === 'k' || suffix === 'к' || suffix?.startsWith('тис') ? 1e3 : suffix === 'm' ? 1e6 : suffix === 'b' ? 1e9 : 1;
    let body = raw.replace(/тис(?:\.|\p{L}{0,14})$/u, '').replace(/[$%kKmMbBкК+\s]/g, '');
    /* «1 234,5» and «1,234.5» both: a comma with three digits after it groups; one with fewer is the decimal mark. */
    body = body.replace(/[   ]/g, '');
    /* «0,4274», «0,0090 %», «0,125»: a comma after a lone zero is always the decimal mark. */
    if (/,\d{3}(?!\d)/.test(body) && !/,\d{1,2}$/.test(body) && !/^-?0,/.test(body)) body = body.replace(/,/g, '');
    else body = body.replace(',', '.');
    const value = Number(body);
    if (!Number.isFinite(value)) continue;
    const decimals = body.includes('.') ? body.split('.')[1]!.length : 0;
    out.push({ text: raw.trim(), value, decimals, scale, percent, at: m.index });
  }
  return out;
}

/** What is not a figure: a time, a date, a span, a form, a name. */
const NOT_FIGURES = [
  /\b(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?\b/g,
  /\b20\d\d-\d\d-\d\d(?:T[\d:.]+Z?)?\b/g,
  /* Whole month names or their short forms only: «mark 3», «margin 5», «declined 12» are no dates. */
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?\s+\d{1,2}(?:,\s*20\d\d)?\b/gi,
  /\b\d{1,2}\s+(?:січня|лютого|березня|квітня|травня|червня|липня|серпня|вересня|жовтня|листопада|грудня)(?:\s+20\d\d)?/gi,
  /* Never a part of a sum: «$474.1M» is no minute, nor «$500M», and a capital M is millions. */
  /(?<![\d.,$])\d{1,3}(?:[.,]\d+)?[\s-]?(?:h|d|w|hrs?|hours?|days?|minutes?|weeks?|months?)\b/gi,
  /(?<![\d.,$])\d{1,3}(?:[.,]\d+)?[\s-]?m\b/g,
  /(?<![\d.,$])\d{1,3}[\s-]?(?:год(?:ин[аи]?|ину)?|годинн[а-яіїєґ]*|денн[а-яіїєґ]*|дн(?:і|ів|я|ей)|хв(?:илин[аи]?)?|тиж(?:н(?:і|ів|я|ень))?|місяц(?:і|ів|ь|я))(?![а-яіїєґ])/gi,
  /\bHIP-\d\b/gi,
  /\b\d{1,2}-[KQ]\b/g,
  /\bItem\s+\d+\.\d+\b/gi,
  /\b24\/7\b/g,
  /\bS&P\s?500\b/gi,
  /\b20[2-3]\d\b/g,
];

const known = (value: number, pool: readonly number[], tolerance: number): boolean => pool.some((k) => Math.abs(Math.abs(value) - Math.abs(k)) <= tolerance);
/** Cut, not rounded: 104,557.19 of 104,557.1957 is that number with its last digits left off — never another number. */
const cutFrom = (value: number, pool: readonly number[], decimals: number): boolean => decimals > 0 && pool.some((k) => Math.abs(Math.trunc(Math.abs(k) * 10 ** decimals) / 10 ** decimals - Math.abs(value)) < 1e-9 * Math.max(1, Math.abs(value)));

/**
 * The numbers of an answer that are no rounding of a number in `data` — what the tools read and the person said. A
 * percent may stand for a fraction (0.0123 as 1.23%); a bare whole number up to 10 is a count, not a figure.
 */
export function unverifiedNumbers(answer: string, data: readonly number[], names: readonly string[] = []): readonly string[] {
  return unverifiedSpans(answer, data, names).map((t) => t.text);
}

/** A number of an answer that no data verifies, where it stands in the answer's own text. */
export type Span = Readonly<{ text: string; at: number; end: number }>;

/* What is no figure is blanked to spaces of its own length, so every number keeps its place in the answer's text. */
const blank = (m: string) => ' '.repeat(m.length);

/** `unverifiedNumbers`, with each number's place in the answer — what `maskNumbers` replaces. */
export function unverifiedSpans(answer: string, data: readonly number[], names: readonly string[] = []): readonly Span[] {
  let text = answer;
  for (const name of [...names].filter((n) => /\d/.test(n)).sort((a, b) => b.length - a.length)) text = text.split(name).join(blank(name));
  /* «06.11», «10.11.2026»: a date only if a tool gave that day (its ISO time) — never a way past the check for a price of 12.05. */
  for (const m of names.flatMap((n) => [...n.matchAll(/\b(20\d\d)-(\d\d)-(\d\d)T/g)])) text = text.replace(new RegExp(`(?<![\\d.,])${m[3]}\\.${m[2]}(?:\\.${m[1]})?(?![\\d]|[.,]\\d)`, 'g'), blank);
  for (const re of NOT_FIGURES) text = text.replace(re, blank);
  const pool = data.filter((n) => Number.isFinite(n));
  const out: Span[] = [];
  for (const t of numbersOf(text)) {
    if (!t.percent && t.scale === 1 && Number.isInteger(t.value) && Math.abs(t.value) <= 10 && !/^\$/.test(t.text)) continue;
    const tolerance = 0.5 * 10 ** -t.decimals * t.scale * (1 + 1e-9) + 1e-12;
    const value = t.value * t.scale;
    /* «182,355»: a thousands group in English, three decimals in Ukrainian — either reading in the data verifies it. */
    const grouped = /^[-+]?\$?(\d{1,3}),(\d{3})(?:\s?%|\s?\p{L}+\.?)?$/u.exec(t.text);
    const asDecimal = grouped ? Number(grouped[1] + '.' + grouped[2]) * t.scale : null;
    const ok = known(value, pool, tolerance) || (t.scale === 1 && cutFrom(value, pool, t.decimals)) || (t.percent && known(value / 100, pool, tolerance / 100))
      || (asDecimal !== null && (known(asDecimal, pool, 0.0005 * t.scale * (1 + 1e-9) + 1e-12) || (t.percent && known(asDecimal / 100, pool, 0.000005))));
    if (!ok) out.push({ text: t.text, at: t.at, end: t.at + t.text.length });
  }
  return out;
}

/**
 * The answer as the person sees it: every number no data verifies replaced by `word` («n/a») — a figure from the model's
 * memory never reaches the screen, only the mark that one was left out.
 */
export function maskNumbers(answer: string, spans: readonly Span[], word: string): string {
  let text = answer;
  for (const s of [...spans].sort((a, b) => b.at - a.at)) text = text.slice(0, s.at) + word + text.slice(s.end);
  return text;
}

/** Every number in a tool's answer, however deep, and in its strings — what an answer's numbers may come from. */
export function numbersIn(value: unknown, out: number[] = [], strings: string[] = []): Readonly<{ numbers: number[]; strings: string[] }> {
  if (typeof value === 'number' && Number.isFinite(value)) out.push(value);
  else if (typeof value === 'string') {
    if (value.length < 200) strings.push(value);
    for (const t of numbersOf(value)) out.push(t.value * t.scale, t.percent ? t.value / 100 : t.value);
  } else if (Array.isArray(value)) for (const v of value) numbersIn(v, out, strings);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) numbersIn(v, out, strings);
  return { numbers: out, strings };
}

/* --------------------------------------------------- ticket origin -- */

const LONG_WORDS = /(?<!how\s)\blong\b(?!\s*-?\s*(?:term|time|ago|as|run|while))|\b(?:buy|longs|longing|longed)\b|лонг|(?<![а-яіїєґ])купи(?:ти)?(?![а-яіїєґ])|купую|купл(?:ю|ять)|купимо|у\s+лонг/;
/** A side said in the person's words — the same words the ticket reads (the router and the ticket share them). */
export const sideIn = (text: string): boolean => { const t = norm(text); return LONG_WORDS.test(t) || SHORT_WORDS.test(t); };
const SHORT_WORDS = /\bshort\b(?!\s*-?\s*(?:term|time|while|of))|\b(?:sell|shorts|shorting|shorted)\b|шорт|продай|продати|продаю|продам|продамо|у\s+шорт/;

export type WordsContext = Readonly<{
  /** The person's own messages of this conversation, newest last — never the model's, never a news text. */
  words: readonly string[];
  /** The market of the terminal the person pressed «Build a ticket» on; null — typed only. */
  pressedMarket: string | null;
}>;

export type OriginProblem = 'MARKET_NOT_SAID' | 'SIDE_NOT_SAID' | 'SIDE_UNCLEAR' | 'NUMBER_NOT_SAID' | 'LEVERAGE_NOT_SAID' | 'TYPE_NOT_SAID' | 'ENTRY_CONDITION' | 'SPLIT_TP' | 'EXTRA_PRICE';

/** The person's latest words a ticket may stand in: their last three messages — an older one no longer says the trade. */
export const TICKET_WORDS = 3;

const NUM = String.raw`\$?(?:\d{1,3}(?:[,  ]\d{3})+|\d+)(?:[.,]\d+)?(?:\s?(?:[kKкК](?![a-zA-Zа-яіїєґ])|тис(?:\.|\p{L}{0,14})))?`;
/** A number with a currency mark — the only kind that may stand before its word («$50 risk», «100 usd margin»). */
const MONEY = String.raw`\$(?:\d{1,3}(?:[,  ]\d{3})+|\d+)(?:[.,]\d+)?(?:\s?(?:[kKкК](?![a-zA-Zа-яіїєґ])|тис(?:\.|\p{L}{0,14})))?|(?:\d{1,3}(?:[,  ]\d{3})+|\d+)(?:[.,]\d+)?(?:\s?(?:[kKкК](?![a-zA-Zа-яіїєґ])|тис(?:\.|\p{L}{0,14})))?\s*(?:\$|usdc?\b|дол\w*)`;
/** Another field's word just before — «stop at 2,900», «tp по 3 600» — is no limit price. */
const NOT_AFTER_FIELD = String.raw`(?<!(?:tp|stop|sl|profit|target|loss|risk|margin|leverage|lev|плеч\p{L}{0,14}|стоп\p{L}{0,14}|тейк\p{L}{0,14}|ціл\p{L}{0,14}|ризик\p{L}{0,14}|марж\p{L}{0,14})[^\p{L}\d]{0,4})`;
/**
 * The words a field's number must stand beside: the number right after its own word, or — with a currency mark only —
 * right before it. A number is read for one field: «stop loss 2,900» is a stop, not a risk; «stop 2,900 risk 100» has a
 * risk of 100.
 */
const FIELD: Readonly<Record<string, readonly RegExp[]>> = {
  risk: [
    new RegExp(String.raw`(?<![a-zа-яіїєґ])(?<!stop[-\s]?)(?:risk(?:ing)?|lose|losing|loss|ризик\p{L}{0,14}|втрат(?:и|у|а|ити)(?![а-яіїєґ])|збит(?:ок|ку|ком)(?![а-яіїєґ]))(?![a-z])[^\p{L}\d]{0,12}(?:of\s+|at\s+most\s+|up\s+to\s+|в\s+|у\s+|до\s+)?(${NUM})`, 'giu'),
    new RegExp(String.raw`(${MONEY})[^\p{L}\d]{0,6}(?:of\s+)?(?:risk|ризик\p{L}{0,14})`, 'giu'),
  ],
  margin: [
    new RegExp(String.raw`(?<![a-zа-яіїєґ])(?:margin|маржа|маржі|маржею|collateral)(?![a-z])[^\p{L}\d]{0,12}(?:of\s+)?(${NUM})`, 'giu'),
    new RegExp(String.raw`(${MONEY})[^\p{L}\d]{0,6}(?:of\s+)?(?:margin|маржі|маржа)`, 'giu'),
  ],
  stop: [new RegExp(String.raw`(?<![a-zа-яіїєґ])(?:stop(?:[-\s]?loss)?|sl|сл|стоп\s?лос\p{L}{0,14}|стоп(?:-лос\p{L}{0,14}|ом|у|а|і)?)(?![a-zа-яіїєґ])[^\p{L}\d]{0,12}(?:at\s+|на\s+|по\s+)?(${NUM})`, 'giu')],
  limit: [new RegExp(String.raw`(?:(?<![a-z])limit|(?<![a-z])entry(?:\s+(?:at|price))?|(?<![а-яіїєґ])вхід\p{L}{0,14}|${NOT_AFTER_FIELD}@|${NOT_AFTER_FIELD}(?<![a-zа-яіїєґ])(?:at|по)(?![a-zа-яіїєґ])|ліміт\p{L}{0,14}|post-?only|пост-?онлі)[^\p{L}\d]{0,12}(${NUM})`, 'giu')],
  tp: [new RegExp(String.raw`(?<![a-z])(?:tp|тп|take[-\s]?profit|target|tgt|тейк(?:-профіт\p{L}{0,14}|ом|у|а)?|профіт\p{L}{0,14}|ціл\p{L}{0,14})(?!\d)[^\p{L}\d]{0,12}(?:at\s+|на\s+|по\s+)?(${NUM})`, 'giu')],
};

function fieldNumbers(text: string, field: keyof typeof FIELD): number[] {
  const out: number[] = [];
  for (const re of FIELD[field]!) {
    for (const m of text.matchAll(re)) {
      const raw = m[1]?.trim();
      if (!raw) continue;
      /* «risk 2%», «tp 2x» are no dollars and no prices. */
      if (/^\s?(?:%|x\b|×|х(?![а-яіїєґ])|percent|pct|відсот|грн|uah|гривень|гривні|eur|€|£|gbp|руб|bps|bp\b|б\.?\s?п|atr|ticks?|pips?|пункт|тік|below|under|above|over|points?|dollars?\s+(?:below|under|above|away)|bucks\s+(?:below|under|above|away)|away|from\s+(?:the\s+)?entry|нижче|вище)/i.test(text.slice((m.index ?? 0) + m[0].length))) continue;
      /* «€50», «£50», «₴2000»: no dollars. */
      if (/[€£₴]\s?$/.test(text.slice(Math.max(0, (m.index ?? 0) + m[0].length - raw.length - 2), (m.index ?? 0) + m[0].length - raw.length)) || /[€£₴]/.test(raw)) continue;
      for (const t of numbersOf(raw)) out.push(t.value * t.scale);
    }
  }
  return out;
}

/* A stop entry, a break, a reclaim, «when it hits 190», «вище 190», «на пробої» — an entry on a condition. */
const ENTRY_CONDITION = new RegExp(
  String.raw`\b(?:buy|sell)[-\s]stop\b|\bstop[-\s](?:entry|market\s+entry|buy|sell)\b|\bbreak(?:s|ing)?\s+(?:out\s+)?(?:above|below|of|through|over|under)\s+(?:\p{L}+\s+){0,1}\$?\d|\bbreaks\s+\$?\d|\bbreakout\b|\bre-?claim(?:s|ing)?\s+(?:\p{L}+\s+){0,1}\$?\d|\b(?:when|if|once|after)\s+(?:it|price|\p{L}{2,10})\s+(?:hits|reaches|crosses|breaks|goes\s+(?:above|below|over|under)|drops\s+(?:below|under)|gets\s+(?:to|above|below)|closes\s+(?:above|below)|touches)\b(?!\s+(?:my|the|your|its)\s+(?:stop|sl|tp|take|target|liq))|(?<!(?:stop|sl|tp|stop[-\s]loss|take[-\s]?profit|target|стоп\p{L}{0,14}|тейк\p{L}{0,14})[^\p{L}\d]{0,3})\b(?:above|below|over|under)\s+\$?\d|пробо\p{L}{0,14}|(?<!(?:стоп\p{L}{0,14}|тейк\p{L}{0,14})[^\p{L}\d]{0,3})(?<![\p{L}])(?:вище|нижче)\s+\d|(?:коли|якщо|як)\s+(?:ціна\s+|він\s+|вона\s+)?(?:проб'?ʼ?є|дійде|торкнеться|перетне|закриється\s+(?:вище|нижче))|стоп[-\s]?(?:вхід|ордер\s+на\s+вхід)|\b(?:dips?|pulls?\s+back|falls?|drops?|comes?\s+(?:back|down)|retraces?|rises?|climbs?|rallies)\s+(?:to|toward|towards|into)\s+\$?\d|\bpull-?back\s+(?:to|into)\b|\bre-?test(?:s|ing)?\s+(?:of\s+)?\$?\d|\btrigger(?:ed)?\s+(?:at\s+|price\s+)?\$?\d|(?:впаде|опуститься|відкотиться|підніметься|виросте)\s+до\s+\d|відкат\p{L}{0,14}\s+(?:до|на)\s+\d|ретест\p{L}{0,14}\s+\d|тригер\p{L}{0,14}\s+\d`,
  'iu',
);
const EXIT_OR_ADD = /\b(?:move\s+)?(?:the\s+)?(?:stop|sl)\s+to\s+(?:\S+\s+){0,2}(?:at|@|after|once|when)\s+[+$]?\d|\b(?:stop|sl)\s+(?:to\s+)?(?:break-?even|be)\b|\b(?:trim|scale\s+out|take\s+partials?|average\s+(?:down|up|in))\b|(?<![\p{L}])беззбит\p{L}{0,14}|(?<![\p{L}])(?:стоп|сл)\s+(?:у|в)\s+(?:нуль|точку\s+входу)|\b(?:close|exit|take|sell|buy|book|take\s+off)\s+(?:half|part|some|a\s+third|a\s+quarter|\d+\s?%|1\/\d|the\s+rest)\b[^.\n]{0,24}?(?:at|@|above|below)\s+\$?\d|(?<![\p{L}])(?:закрию|закрити|закрий|продам|продати|зафіксую|фіксую|фіксувати|вийду|вийти)\s+(?:половину|частину|третину|решту|пів|\d+\s?%)[^.\n]{0,24}?(?:на|по|при|від)\s+\d|\b(?:tp|take[-\s]?profit)\s+(?:half|\d+\s?%)|\b(?:(?:move|put)\s+(?:the\s+|my\s+)?(?:stop|sl)\s+to\s+(?:my\s+|the\s+)?entry)\b|\b(?:cover|flatten|take\s+profits?|(?:buy|sell|add|long|short)\s+more|close|exit|out|take\s+(?:\S+\s+){0,2}off|add(?:\s+another|\s+more)?|move\s+(?:the\s+)?stop(?:\s+to\s+\$?\d[\d,.]*k?)?)\s+(?:at|@|above|below)\s+\$?\d|(?<![\p{L}])(?:закрити|закрию|вийти|вийду|додати|доберу|перенести\s+стоп)\p{L}{0,14}\s+(?:на|по|від|при)\s+\d/iu;
const EXECUTION = /\b(?:ioc|fok|fill[-\s]or[-\s]kill|immediate[-\s]or[-\s]cancel|good\s+(?:for|till|until)(?!\s+cancel+ed)|trail)\b|\d+(?:[.,]\d+)?\s?%\s+slip\w*|\bslip(?:page)?\s+(?:tolerance|max)|(?<![\p{L}])прослизан\p{L}{0,14}|\b(?:max(?:imum)?\s+slippage|slippage\s+(?:of\s+|up\s+to\s+)?\d+|(?:stop|sl)\s+(?:at\s+)?\$?\d[\d,.]*k?\s*\(?\s*(?:(?:on|at)\s+)?(?:a\s+|the\s+)?(?:\d+\s?(?:m|min|h|d|w)|h\d+|hourly|daily|weekly)\s+(?:candle\s+)?close|clos(?:e|ing)\s+basis|candle\s+close|clos(?:e|ing)[-\s]?based|closing\s+(?:below|above|under|over)|(?:stop|sl)\s+\$?\d[\d,.]*k?\s*[(\[]?\s*close(?=\s*[)\]]|\s|$|[.,;!?])|\bslip\b[^.\n]{0,12}\d+\s?(?:bps?|%)|\d+\s?(?:bps?|%)\s+(?:max\s+)?slip\w*|close\s+(?:below|above)|iceberg|in\s+(?:two|three|\d)\s+(?:parts|orders|pieces|chunks)|split\s+(?:it\s+)?(?:in|into)\s+\S+\s+(?:parts|orders)|twap|tranches?|scale[-\s]?in|scaling\s+in|dca|ladder(?:ed)?|grid|chase|trailing(?:\s+stop)?|reduce[-\s]?only|on\s+(?:the\s+)?close|\d+\s?%\s+now)\b|(?<![\p{L}])(?:твап|частинами|траншами|сіткою|трейлінг\p{L}{0,14}|лише\s+на\s+зменшення|проковзуван\p{L}{0,14}|по\s+закриттю|на\s+закритті|закриття\s+свічк\p{L}{0,14}|у\s+дві\s+частини|у\s+(?:три|\d)\s+частин\p{L}{0,14})(?![\p{L}])/iu;
const LIMIT_WAITS = /\bcancel\s+if\s+not\s+filled\b|\bif\s+not\s+filled\b|\bcancel\s+after\b|\bin\s+an?\s+(?:hour|minute)\b|\btoday\s+only\b|\bonly\s+today\b|\bday\s+order\b|\bgtd\b|\bvalid\s+(?:for\s+)?\d+|\b(?:by|until|till)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|eod|end\s+of\s+(?:the\s+)?(?:day|week))\b|\b(?:after|before|ahead\s+of|once)\s+(?:the\s+)?(?:cpi|fomc|nfp|ppi|fed|earnings|print|open|close|news|data|report)\b|\b(?:tomorrow|tonight|tmrw|next\s+(?:week|session)|on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|in\s+\d+\s*(?:min(?:ute)?s?|h|hours?|days?))\b|(?<![\p{L}])(?:завтра|після\s+\S+|перед\s+\S+|через\s+(?:\d+\s+)?(?:годин\p{L}{0,14}|хвилин\p{L}{0,14}|день|дні|тиждень)|у\s+(?:понеділок|вівторок|середу|четвер|п'?ʼ?ятницю|суботу|неділю))(?![\p{L}])/iu;
const SPLIT_TP = /(?<![a-z])(?:tp|t|тп|target)\s?[1-9](?![\d.,])|(?<![a-z])(?:tp|take[-\s]?profit|targets?|тп|тейк\p{L}{0,14}|ціл\p{L}{0,14})[^\p{L}\d]{0,12}\$?\d[\d,. ]*(?:к|k)?\s*(?:(?:and|&|\/|,|then|or|і|та|й|потім|або|чи)\s*\$?\d(?![\d.,]*\s?(?:x\b|×|х(?![а-яіїєґ])|%|h\b|d\b|days?|hours?|год|дн))|(?:\s+\(?|\()\s*(?:\d+\s?%|half|rest|partial|половин\p{L}{0,14}|решт\p{L}{0,14}|частин\p{L}{0,14}))|(?<![a-z])(?:tp|take[-\s]?profit|targets?|тп|тейк\p{L}{0,14}|ціл\p{L}{0,14})[^\p{L}\d]{0,12}\$?\d[\d,. ]*(?:к|k)?\s*(?:[-–—(]\s*)?(?:(?:на|on|with|for|of)\s+)?(?:half|1\/2|пів(?![\p{L}])|половин\p{L}{0,14}|частин\p{L}{0,14}|\d+\s?%(?!\s*(?:risk|of\s+(?:my\s+)?(?:account|equity|balance)|ризик\p{L}{0,14}|від\s+(?:депозиту|рахунку))))|\brunners?\b|\b(?:take|close|book|sell|exit)\s+(?:half|part|some|a\s+third|\d+\s?%)\s+(?:at|on|off\s+at)\s+(?:the\s+|my\s+)?(?:tp|target|take[-\s]?profit)\b|(?<![\p{L}])(?:на|по)\s+(?:тейку|тп|цілі)\s+(?:\p{L}+\s+)?(?:половин\p{L}{0,14}|частин\p{L}{0,14}|\d+\s?%)|(?<![\p{L}])решт\p{L}{0,14}\s+(?:хай\s+|нехай\s+)?(?:біжить|бiжить|лиша\p{L}{0,14}|залиша\p{L}{0,14}|трима\p{L}{0,14})|\bfor\s+(?:half|the\s+rest|part)\b|\bfor\s+\d+\s?%|\bpartial\s+(?:tp|take|exit)|\b(?:on|with)\s+half\b/iu;
const MARKET_WAITS = new RegExp(
  String.raw`\b(?:when|once|after|before|ahead\s+of|until|till|wait(?:ing)?\s+for)\b(?!\s*(?:[.!?,;]|$))(?!\s+(?:it\s+|price\s+)?(?:hits|reaches|touches|fills)\s+(?:my|the)\s+(?:stop|sl|tp|take|target|liq))|\bif\b(?!\s+(?:it\s+|price\s+)?(?:hits|reaches|touches)\s+(?:my|the)\s+(?:stop|sl|tp|take|target|liq))(?!\s+possible\b)|\b(?:on|into|buy)\s+(?:a|an|the|next|any)\s+(?:\S+\s+)?(?:dip|pullback|pull-back|retest|bounce|flush|wick|drop|pump|break|reclaim|sweep|candle|close)\b|\bbuy\s+the\s+(?:dip|pullback)\b|\bat\s+the\s+(?:open|close|bell)\b|\bat\s+(?:the\s+)?(?:cpi|fomc|nfp|ppi|fed|print|earnings)\b|\b(?:at|on|near|from)\s+(?:the\s+)?(?:support|resistance|reclaim|bounce|vwap|lows?|highs?|range\s+(?:low|high)|higher\s+low|lower\s+high|\d+\s*(?:ema|sma|ma))\b|(?<![\p{L}])(?:від\s+підтримк\p{L}{0,14}|на\s+відбо\p{L}{0,14}|від\s+опор\p{L}{0,14})(?![\p{L}])|\b(?:tmrw|tmr|eod|end\s+of\s+(?:the\s+)?day|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b|\b(?:tomorrow|tonight|later|this\s+weekend|in\s+the\s+(?:morning|evening|afternoon)|at\s+noon|on\s+confirmation|on\s+(?:the\s+)?news|next\s+(?:week|day|session|candle|hour)|on\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b|\bon\s+(?:any\s+)?(?:dips?|weakness|strength|retraces?|pullbacks?)\b|\b(?:at|on|above|below)\s+(?:the\s+)?(?:\p{L}+\s+)?(?:market\s+)?open\b|\bat\s+the\s+\S+\s+close\b|\bin\s+\d+\s*(?:min(?:ute)?s?|h|hours?|days?)\b|\b\d+(?:[.,]\d+)?\s?%\s+(?:lower|higher|down|up|cheaper)\b|\b(?:below|above|under|over)\s+(?:the\s+)?(?:market|current|price\s+now|mark)\b|(?<![\p{L}])(?:коли|якщо|після|перед|як\s+тільки|чека\p{L}{0,14}|дочека\p{L}{0,14}|завтра|вранці|ввечері|пізніше|на\s+відкат\p{L}{0,14}|на\s+ретест\p{L}{0,14}|на\s+відскок\p{L}{0,14}|відскоч\p{L}{0,14}|на\s+пробо\p{L}{0,14}|на\s+пролив\p{L}{0,14}|зранку|увечері|у\s+вихідн\p{L}{0,14}|на\s+закритт\p{L}{0,14}|на\s+просад\p{L}{0,14}|з\s+відкат\p{L}{0,14}|на\s+відкрит\p{L}{0,14}|через\s+(?:\d+\s+)?(?:годин\p{L}{0,14}|хвилин\p{L}{0,14}|день|дні|тиждень)|у\s+(?:понеділок|вівторок|середу|четвер|п'?ʼ?ятницю|суботу|неділю)|(?:нижче|вище)\s+(?:ринку|ціни|поточн\p{L}{0,14}))(?![\p{L}])`,
  'iu',
);

/* «long ETH 3450 …»: a number right after the side and the market, with no x, %, coins or hours — a price, unless a field took it. */
const BARE_ENTRY = /(?<![\p{L}\d])(?:long|short|buy|sell|лонг|шорт)\s+(?:[a-z]{1,16}:)?([a-z]{2,10})\s+(?:at\s+)?(\d[\d,.]*)(?![\d,.]*\s?(?:\1(?![a-z])|x\b|×|х(?![а-яіїєґ])|%|k\b|coins?|монет|lev|percent|pct|відсот|h\b|d\b|hours?|days?|год|дн))/giu;
function bareEntry(text: string): boolean {
  const taken = (['risk', 'margin', 'stop', 'tp', 'limit'] as const).flatMap((f) => fieldNumbers(text, f));
  return [...text.matchAll(BARE_ENTRY)].some((m) => numbersOf(m[2]!).some((t) => !said(t.value * t.scale, taken)));
}

/**
 * A price the person said that no field took — «long ETH, 3400, …», «around 3400», «від 95к» — within the
 * market's price, half to double: an entry they meant. A market order would fill now, elsewhere; the ticket is not made.
 */
export function strayPrice(ctx: WordsContext, symbol: string, price: number | null): boolean {
  if (!(typeof price === 'number' && price > 0)) return false;
  const text = norm(ctx.words.slice(-TICKET_WORDS).join('\n'));
  const taken = (['risk', 'margin', 'stop', 'tp', 'limit'] as const).flatMap((f) => fieldNumbers(text, f));
  const after = new RegExp(`^\\s?(?:x\\b|×|х(?![а-яіїєґ])|%|lev|${escape(symbol.toLowerCase())}(?![a-z])|coins?|монет|h\\b|d\\b|hours?|days?|weeks?|min|год|дн|тиж|хв|percent|pct|відсот)`, 'i');
  for (const m of text.matchAll(NUMBER)) {
    if (/%$/.test(m[0]) || after.test(text.slice((m.index ?? 0) + m[0].length))) continue;
    /* «I have 2000 usd free», «баланс 2000»: money held, not a price. */
    if (/(?:have|got|hold|holding|balance|equity|account|free|available|баланс\p{L}{0,14}|маю|є|вільн\p{L}{0,14}|на\s+рахунку)[^\p{L}\d]{0,6}$/iu.test(text.slice(Math.max(0, (m.index ?? 0) - 24), m.index)) || /^\s*(?:usdc?|usd|dollars|\$)?\s*(?:free|available|balance|вільн\p{L}{0,14}|на\s+рахунку)/iu.test(text.slice((m.index ?? 0) + m[0].length))) continue;
    for (const t of numbersOf(m[0])) {
      const v = t.value * t.scale;
      if (!said(v, taken) && v >= price * 0.5 && v <= price * 2) return true;
    }
  }
  return false;
}

const said = (value: number, words: readonly number[]) => words.some((w) => Math.abs(w - value) <= Math.max(1e-9, Math.abs(value) * 1e-9));

/**
 * Whether a proposal stands in the person's latest words: the market named (or pressed), one side said and not the
 * other, an order type other than market only if they said it, and each number in the field it was said for — the
 * risk beside «risk», the stop beside «stop», a limit beside «limit» or «at», a take-profit beside «tp» — and the leverage
 * as «5x». A pasted text is the person's own words too: the ticket then shows exactly what it says, and they sign or not.
 */
export function ticketFromWords(p: TicketProposal, ctx: WordsContext): OriginProblem | null {
  /* The button's «Build a ticket on BTC: » names the pressed market, not the person's: it is taken out first — and it, not
     the screen the message was sent from, is the market pressed. */
  /* …in the latest words, or a message or two before when the person answered the Assistant's question («stop 3300»). */
  const tpl = ctx.words.slice(-3).map((w) => /^\s*(?:build\s+a\s+ticket\s+on|склади\s+квиток\s+на)\s+(\S+):/i.exec(w)?.[1] ?? null).filter((x): x is string => x !== null).at(-1) ?? null;
  if (tpl) ctx = { ...ctx, pressedMarket: tpl };
  const text = norm(ctx.words.slice(-TICKET_WORDS).map((w) => w.replace(/^\s*(?:build\s+a\s+ticket\s+on|склади\s+квиток\s+на)\s+\S+:\s*/i, '')).join('\n'));
  const symbol = p.market.includes(':') ? p.market.slice(p.market.indexOf(':') + 1) : p.market;
  const named = new RegExp(`(?<![a-z0-9])(?:${escape(p.market.toLowerCase())}|${escape(symbol.toLowerCase())})(?![a-z0-9])`).test(text);
  if (!named && ctx.pressedMarket?.toLowerCase() !== p.market.toLowerCase()) return 'MARKET_NOT_SAID';
  /* Another market named in the words wins over the one pressed: «long ETH…» on the BTC screen is ETH. */
  if (!named && ctx.pressedMarket && /\b(?:long|short|buy|sell|лонг|шорт|купити|продати|купую|продаю)\s+(?:[a-z]{1,16}:)?[a-z]{2,10}\b/.test(text) && !new RegExp(`\\b(?:long|short|buy|sell|лонг|шорт|купити|продати|купую|продаю)\\s+(?:[a-z]{1,16}:)?${escape(symbol.toLowerCase())}\\b`).test(text) && /\b(?:long|short|buy|sell|лонг|шорт|купити|продати|купую|продаю)\s+(?:[a-z]{1,16}:)?(?!risk|stop|tp|at|with|ризик|стоп|по|з)[a-z]{2,10}\b/.test(text)) return 'MARKET_NOT_SAID';
  /* «long abc:TSLA» typed: that dex's market, never a look-alike pressed on another. */
  const typedDex = new RegExp(`(?<![a-z0-9])([a-z0-9]{1,16}):${escape(symbol.toLowerCase())}(?![a-z0-9])`).exec(text)?.[1];
  if (typedDex && !p.market.toLowerCase().startsWith(`${typedDex}:`)) return 'MARKET_NOT_SAID';
  /* «xyz:ETH» said: Hyperliquid's own ETH is another market, never taken for it. */
  if (!p.market.includes(':') && new RegExp(`[a-z0-9]{1,16}:${escape(symbol.toLowerCase())}(?![a-z0-9])`).test(text)) return 'MARKET_NOT_SAID';
  const long = LONG_WORDS.test(text);
  const short = SHORT_WORDS.test(text);
  if (!long && !short) return 'SIDE_NOT_SAID';
  if (long && short) return 'SIDE_UNCLEAR';
  if ((p.side === 'long') !== long) return 'SIDE_UNCLEAR';
  if (p.orderType === 'post-only' && !/post[-\s]?only|пост[-\s]?онлі|maker[-\s]only|лише\s+мейкер/.test(text)) return 'TYPE_NOT_SAID';
  /* Post-only said: never a plain limit that may take (and pays RXN's taker fee). */
  if (p.orderType === 'limit' && /post[-\s]?only|пост[-\s]?онлі/.test(text)) return 'TYPE_NOT_SAID';
  /* A limit the person said is never made a market order that fills now. */
  if (p.orderType === 'market' && (/\blimit\b|ліміт|post[-\s]?only|пост[-\s]?онлі/.test(text) || fieldNumbers(text, 'limit').length > 0)) return 'TYPE_NOT_SAID';
  if (p.orderType === 'limit' && !/\blimit\b|ліміт/.test(text) && fieldNumbers(text, 'limit').length === 0) return 'TYPE_NOT_SAID';
  /* An entry on a condition — a stop entry, a break of a level — is no order the Assistant's ticket makes: never a market
     order that fills now, nor a limit that would fill at once on the other side of the price. */
  if (ENTRY_CONDITION.test(text)) return 'ENTRY_CONDITION';
  /* «close at 3600», «exit at 3600», «take half off at 3600», «add another at 3250», «move stop to 3300 at 3450»: an exit, a second
     entry or stop management the card does not carry — never dropped from it silently. */
  if (EXIT_OR_ADD.test(text)) return 'TYPE_NOT_SAID';
  /* A TWAP, tranches, scaling in, a trailing stop, reduce-only, a stop on the close: none is the plain order the card makes. */
  if (EXECUTION.test(text)) return 'TYPE_NOT_SAID';
  /* A market order fills now: words that wait — «after CPI», «on a pullback», «1% below market», «завтра», «на відкаті» —
     are never one, with or without a level. */
  /* A limit rests from the moment it is signed: a time or an event named for it («tomorrow», «after CPI») is not what it does. */
  if (p.orderType !== 'market' && LIMIT_WAITS.test(text.replace(/\b(?:hold|holding|keep\s+it|keeping\s+it)\s+(?:it\s+)?(?:until|till|through|over)\s+[^,.;!?\n]{1,30}|(?<![\p{L}])трима\p{L}{0,14}\s+(?:до|через)\s+[^,.;!?\n]{1,30}/giu, ''))) return 'ENTRY_CONDITION';
  if (p.orderType === 'market' && MARKET_WAITS.test(text.replace(/\b(?:hold|holding|keep\s+it|keeping\s+it)\s+(?:it\s+)?(?:until|till|through|over)\s+[^,.;!?\n]{1,30}|(?<![\p{L}])трима\p{L}{0,14}\s+(?:до|через)\s+[^,.;!?\n]{1,30}/giu, ''))) return 'ENTRY_CONDITION';
  /* A bare price said with the market («long ETH 3450 …») is an entry the person meant: never a market order that fills now. */
  if (p.orderType === 'market' && bareEntry(text)) return 'TYPE_NOT_SAID';
  if (p.sizing.kind === 'coins') {
    /* Only a number said with the coin — «1 ETH», «0.5 eth», «2 coins» — is a size. */
    const coins = [...text.matchAll(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s?(?:${escape(symbol.toLowerCase())}|coins?|монет\\w*)(?![a-z0-9])`, 'g'))].map((m) => Number(m[1]!.replace(',', '.')));
    if (!said(p.sizing.coins, coins)) return 'NUMBER_NOT_SAID';
  } else {
    const sizing = p.sizing.kind === 'risk' ? fieldNumbers(text, 'risk') : fieldNumbers(text, 'margin');
    if (!said(p.sizing.kind === 'risk' ? p.sizing.riskUsd : p.sizing.marginUsd, sizing)) return 'NUMBER_NOT_SAID';
  }
  if (!said(p.sizing.stop, fieldNumbers(text, 'stop'))) return 'NUMBER_NOT_SAID';
  if (p.price !== null && p.orderType !== 'market' && !said(p.price, fieldNumbers(text, 'limit'))) return 'NUMBER_NOT_SAID';
  /* «limit at 3350 and at 3320», «cover at 3200»: two prices where the card takes one entry — a second entry or an exit. */
  if (p.orderType !== 'market' && new Set(fieldNumbers(text, 'limit').map((v) => Number(v.toPrecision(12)))).size > 1) return 'EXTRA_PRICE';
  if (p.takeProfit !== null && !said(p.takeProfit, fieldNumbers(text, 'tp'))) return 'NUMBER_NOT_SAID';
  /* «tp 3600 tp 3800», «target 3600, final target 3800»; «soft stop 3300, hard stop 3250»: two where the card takes one. */
  const distinct = (xs: readonly number[]) => new Set(xs.map((v) => Number(v.toPrecision(12)))).size;
  if (distinct(fieldNumbers(text, 'tp')) > 1) return 'SPLIT_TP';
  if (distinct(fieldNumbers(text, 'stop')) > 1) return 'EXTRA_PRICE';
  /* «risk $50» … «make it risk $100»: two risks (or margins) said — the card takes one; never pick it for them. */
  if (distinct(fieldNumbers(text, 'risk')) > 1 || distinct(fieldNumbers(text, 'margin')) > 1) return 'NUMBER_NOT_SAID';
  /* «tp 3600 and 3800», «TP1 3600 TP2 3800», «tp 3600 (50%)», «тейк 3600 (половина)»: split or partial exits — the card takes one
     take-profit for the whole size; refused with its own words, never one TP for all and never none. */
  if (SPLIT_TP.test(text)) return 'SPLIT_TP';
  /* A take-profit the person said is never dropped from the card — in a price, or in %, bps or another unit the card cannot take. */
  if (p.takeProfit === null && (fieldNumbers(text, 'tp').length > 0 || /(?<![a-z])(?:tp|take[-\s]?profit|target|тп|тейк\p{L}{0,14})[^\p{L}\d]{0,12}[+]?\d[\d.,]*\s?(?:%|bps|bp\b|€|£|eur|відсот)|\d+\s?%\s+roe\b/iu.test(text))) return 'NUMBER_NOT_SAID';
  /* «No leverage», «unlevered», «без плеча»: 1×, never RXN's 2× default. */
  const noLeverage = /\b(?:no|without|zero)\s+leverage\b|\bunlevered\b|\b1\s?x\b|(?<![а-яіїєґ])без\s+плеча/.test(text);
  if (noLeverage && p.leverage !== 1) return 'LEVERAGE_NOT_SAID';
  /* A leverage the person said is never dropped for RXN's default: «long ETH 10x…» with none passed is not made. */
  if (p.leverage === null && (/(?<![a-zа-яіїєґ])[xх×]\s?\d+(?![\d.])|(?:leverage|плече|плечем|плечі|плечо)\s*[:=]?\s*\d|\bmax(?:imum)?\s+(?:leverage|lev)\b|\d+[-\s]?кратн|\blev\s*[:=]?\s*\d|(?<![\d.])\d+(?:\.\d+)?\s?(?:x\s+)?lev(?:erage)?\b|з\s+плечем\s+\d/.test(text) || /(?<![\d.])\d+(?:\.\d+)?\s?(?:x|×|х)(?![a-zа-яіїєґ])/.test(text.replace(/\b(?:tp|target|did|was|made|went|up|is|gained|rose|ran|pumped|grew|liquidat\w*\s+at)\s?\d+(?:\.\d+)?\s?(?:x|×|х)/g, '')))) return 'LEVERAGE_NOT_SAID';
  if (p.leverage !== null && !(noLeverage && p.leverage === 1)) {
    const n = escape(String(p.leverage));
    /* «tp 10x», «liquidated at 20x», «ETH did 3x» are no leverage of this ticket. */
    const lev = new RegExp(`(?<![a-zа-яіїєґ])[xх×]\\s?${n}(?![\\d.])|(?<![\\d.])(?<!(?:tp|target|did|was|made|went|up|is|gained|rose|ran|pumped|grew|liquidat\\w*\\s+at)\\s?)${n}\\s?(?:x|×|х)(?![a-zа-яіїєґ])|(?:leverage|плече|плечем|плечі|\\blev)\\s*[:=]?\\s*(?:of\\s+|у\\s+|в\\s+)?${n}\\s?(?:x|×|х)?(?![\\d.])|(?<![\\d.])${n}\\s?(?:x\\s+)?lev(?:erage)?\\b`);
    if (!lev.test(text)) return 'LEVERAGE_NOT_SAID';
  }
  return null;
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
