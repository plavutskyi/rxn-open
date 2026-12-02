/** Where a bot runs now in Chinese (Simplified), from `../en/botsWhere.ts`: the same keys, the same placeholders. */
const botsWhere = {
  app: '在这台电脑上的 RXN 应用中运行；只要 RXN 停留在交易页面，关闭窗口后也会继续。',
  tab: '仅在此标签页打开时运行。',
  window: '仅在此窗口打开时运行。',
  elsewhere: '在另一个标签页或窗口中运行。',
  trayOpen: '打开 RXN',
  trayStopAll: '停止所有机器人',
  trayQuit: '退出 RXN',
  trayRunning: 'RXN · {n, plural, other {# 个机器人运行中}}',
  awayTitle: '你的机器人仍在运行',
  awayBody: '电脑开着时，RXN 会继续运行它们。可从时钟旁的 RXN 图标打开或退出。',
  stopAllNote: '立即停止所有机器人——自动驾驶的运行、跟单、网格和 Chase——并取消它们在 Hyperliquid 上的订单，以及您在此浏览器或应用中通过 RXN 启动的 TWAP。在其他地方启动的 TWAP 会继续运行。持仓的止损会保留到您平仓。',
  stopAllNoteShadow: '立即停止所有实盘机器人——自动驾驶的运行、跟单、网格和 Chase——并取消它们在 Hyperliquid 上的订单，以及您在此浏览器或应用中通过 RXN 启动的 TWAP。在其他地方启动的 TWAP 会继续运行。持仓的止损会保留到您平仓。影子模式中的机器人继续运行：请在各自的卡片上停止。',
  stopAllLine: '停止所有机器人并取消其订单。持仓的止损保留。',
  stopAllLineShadow: '停止所有实盘机器人并取消其订单。影子模式中的机器人继续运行。',
  details: '详情',
  leftGrid: '{coin} 网格',
  leftChase: '{coin} Chase',
  leftTwaps: '在 RXN 中启动的 {n, plural, other {# 个}} TWAP',
  leftTwapsUnread: '在 RXN 中启动的 TWAP（Hyperliquid 没有列出）',
  stopLeft: '尚未停止：{what}。它们可能仍在运行——请再次点击“全部停止”，或在交易终端中停止它们。',
};

export default botsWhere;
