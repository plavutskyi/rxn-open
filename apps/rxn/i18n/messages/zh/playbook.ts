import type { Messages } from '../index.ts';

/**
 * Words of a playbook in Simplified Chinese (预案): the card of a HIP-3 position before an event that can jump
 * past a stop (跳空), its numbers, three actions that only lower the risk (降到N倍 · 收紧止损 · 保持不变), and the fact after it.
 * Said plainly: neither a stop nor the Guard protects from a gap. No promise.
 */
const playbook = {
  name: '预案',
  about: '关于此预案',
  head: '{event}',
  liquidates: '在{leverage}倍杠杆下，逆向波动 {move} 即会强平',
  noLiquidation: '此保证金下没有强平价',
  guard: 'Guard {price} · 距离 {move}',
  guardOff: 'Guard 已关闭',
  stop: '止损 {price} · 距离 {move}',
  gap: '止损和 Guard 都挡不住跳空：如果价格直接跳过它们，可能在离设定价位很远的地方成交，也可能根本不成交。',
  internal: '{from} 至 {until}：股票本身的价格冻结，XYZ 上的 {coin} 只随 Hyperliquid 上的成交变动——外部价格恢复时可能跳空。',
  within: '仓位价值为保证金的{leverage}倍，在 RXN 对此事件建议的≤{cap}倍以内。',
  reduced: '已为此事件减仓。仍为{leverage}倍：保证金随价值一起下降，继续平仓也不会降低。',
  reduce: '降到{cap}倍',
  moveStop: '收紧止损',
  addStop: '设置止损',
  keep: '保持不变',
  kept: '已保持不变。',
  change: '修改',
  advice: '这是 RXN 的建议，不是预测：此事件期间杠杆最多{cap}倍。卡片不会自行操作：每个操作都是一笔需要您先确认的订单，且都不会加仓。',
  sources: '来源：<sources></sources>。时间按您的时区显示。',
  reduceReview: {
    title: '将 {coin} 降到{cap}倍？',
    what: '以市价平掉 {size} {coin}。只减仓：只能让仓位变小。',
    left: '剩余 {size} {coin}，价值 {value}——为当前保证金 {margin} 的{leverage}倍。手续费约 {fee}。',
    whole: '这是整个仓位：剩下的会不足一手。手续费约 {fee}。',
    act: '降低',
  },
  stopReview: {
    title: '调整 {coin} 的止损',
    field: '止损价',
    fires: '波动 {move} 时触发。若在该价成交：含手续费 {result}。',
    problem: {
      NO_PRICE: '请输入价格。',
      SIDE: '这在价格的另一侧：会立即触发。',
      LOOSER: '比您当前的止损（{at}）更远：这里只能收紧止损。',
      PAST_LIQUIDATION: '越过了强平价（{at}）。',
    },
    note: '跳空时可能在离止损价很远的地方成交，也可能根本不成交。',
    act: '调整止损',
  },
  after: '{kind, select, earnings {财报之后} closed {重新开盘之后} other {{title} 之后}}',
  afterOf: '{coin} · {kind, select, earnings {财报之后} closed {重新开盘之后} other {{title} 之后}}',
  jump: '{gap, select, yes {跳空} other {未跳空}}：{span, select, report {财报前后} other {5 分钟内}} {move}（{from} → {to}）。',
  jumpUnknown: '暂时无法读取该时刻前后的价格。',
  fired: {
    guard: 'Guard 以 {price} 平掉了 {size} {coin}{trigger, select, yes {——它设在 {at}} other {}}。',
    stop: '您的止损以 {price} 平掉了 {size} {coin}{trigger, select, yes {——它设在 {at}} other {}}。',
    liquidation: '强平：{size} {coin}，价格 {price}。',
    close: '已平仓：{size} {coin}，价格 {price}。',
    none: '没有任何订单平掉该仓位。',
  },
  dismiss: '关闭',
  dismissOf: '关闭 {coin} 的预案',
} satisfies Messages['playbook'];

export default playbook;
