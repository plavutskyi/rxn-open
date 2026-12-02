import type { Messages } from '../index.ts';

const leaderboard = {
  title: '排行榜',
  past: '过往业绩不代表未来表现。',
  card: {
    kicker: '第{season}赛季 · {metric, select, volume {成交额} other {盈亏}} · {period, select, week {本周} month {近 4 周} other {赛季}}',
  },
  post: '我在 RXN {period, select, week {第{week}周} month {近 4 周} other {第{season}赛季至今}}{metric, select, volume {成交额 {figure}} other {盈亏 {figure}}}，排名 #{rank} / {of}。',
  sub: '第{n}赛季 · RXN 交易者',
  volume: '成交额',
  pnl: '盈亏',
  week: '周',
  month: '月',
  season: '赛季',
  table: '榜单',
  period: '周期',
  search: '搜索钱包 0x…',
  searchLabel: '搜索钱包',
  you: '您',
  notOn: '暂未进入此榜',
  share: '分享',
  rank: '排名',
  trader: '交易者',
  showMore: '显示更多',
  noMatch: '此榜中没有匹配的钱包。',
  noOne: '此榜暂无上榜者。',
  ranked: '共 {n} 个钱包上榜',
  top: '前 {shown} 名，共 {of} 名',
  how: '统计方式',
  rule1: '成交额为您通过 RXN 完成的交易额。如果某一周内被积分规则标记的自身成交达到十分之一或以上，该周不计入。',
  rule2: '盈亏为每周满足周盈亏榜条件的美元盈亏：账户资金不少于 $1,000，在 RXN 成交不少于 $25,000，至少5笔平仓成交且分布在至少2个交易日，杠杆始终不超过20倍。',
  rule3: '“月”为本赛季最近四周，“赛季”为截至目前的所有周。每周计分后更新一次。',
  rule4: '根据 Hyperliquid 关于 RXN 成交的公开数据统计。',
  notYetLine: '本周在 RXN 交易即可登上首批榜单：成交额榜和盈亏榜。',
  openTerminal: '打开交易终端',
} satisfies Messages['leaderboard'];

export default leaderboard;
