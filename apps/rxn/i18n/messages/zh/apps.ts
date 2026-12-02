import type { Messages } from '../index.ts';

const apps = {
  title: '获取 RXN',
  sub: '无论在哪块屏幕上交易，都是同一个终端、同一个账户。',
  ready: '可用',
  web: {
    title: '手机或 Mac 桌面快捷方式',
    line: '无需下载安装包：将 rxn.gg 图标添加到 iPhone、iPad、Android 主屏幕或 Mac 程序坞，以独立窗口打开。',
  },
  ships: {
    desktop: {
      line: '终端运行在独立窗口中，可跨多台显示器。钱包仍在浏览器中签名。暂未签名，Windows 可能会请你确认。',
      action: '下载 Windows 版',
    },
    android: {
      line: "已在 Solana Seeker 商店上架——适用于 Solana Seeker 和 Android 的全屏原生 RXN 应用。",
      action: '下载安卓版',
    },
    bot: {
      line: '价格、资金费率和强平提醒，用 /status 命令查看仓位，交易链接直接在 RXN 中打开。',
      action: '在 Telegram 中打开',
      actionNamed: '打开 {bot}',
    },
  },
  more: '用 AI 智能体交易？<docs>查看文档中的智能体说明</docs> · 或直接<terminal>打开交易终端</terminal>',
  install: {
    go: '添加快捷方式',
    installed: '已安装到本设备。从主屏幕或应用列表打开 RXN。',
    share: '轻点 <icon></icon> <b>共享</b>，然后选择<b>添加到主屏幕</b>。',
    elsewhere: 'Chrome 和 Edge：在地址栏或菜单中点「安装」。Mac 上的 Safari：文件 → 添加到程序坞。',
    apple: '在 iPhone 或 iPad 上：共享，然后添加到主屏幕。',
  },
} satisfies Messages['apps'];

export default apps;
