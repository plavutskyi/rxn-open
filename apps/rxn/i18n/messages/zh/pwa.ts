import type { Messages } from '../index.ts';

const pwa = {
  install: {
    go: '安装 RXN',
    share: '轻点 <icon></icon> 共享，然后选择添加到主屏幕。',
  },
  alerts: {
    on: '提醒',
    blocked: '提醒已被屏蔽',
    allow: '请在浏览器设置中允许本网站发送通知。',
    full: '目前已无名额在 RXN 关闭时接收提醒。RXN 打开时，提醒照常送达。',
    account: '该账户来自此网络、在 RXN 关闭时接收提醒的设备已达上限。在此处打开 RXN 时，提醒照常送达。',
    busy: '今天来自此网络的新设备过多。RXN 打开时，提醒照常送达。',
  },
  bell: {
    title: '价格提醒 · {coin}',
    field: '{coin} 提醒价格',
    add: '添加',
    none: '{coin} 暂无提醒。输入一个价格：价格触及该价位时您会收到提醒。',
    side: '{op, select, above {高于} other {低于}}',
    remove: '删除{op, select, above {高于} other {低于}} {price} 的提醒',
  },
  window: {
    full: '全屏',
    exitFull: '退出全屏',
    close: '关闭',
    openWindows: '已打开的模块',
    goOut: '在另一台显示器上打开',
    backToDesk: '放回工作台',
    confirmInWallet: '请在钱包中确认',
    outTray: '其他显示器上的模块',
    bringBack: '收回{title}',
    loading: '加载中',
    snap: '放在这里',
  },
  offline: {
    title: '无网络连接',
    retry: '重试',
  },
  desktop: {
    title: 'RXN 桌面端',
    soon: '交易即将开放',
  },
  wayBack: {
    label: '离开此页面',
    terminal: '打开交易终端',
    download: '下载 Windows 版 RXN',
    home: '首页',
  },
  aggCheck: {
    wait: '请稍候：登录人数较多，AGG 需要进行一次快速验证。',
    wrongWay: '请从 RXN 的预测下单面板打开此页面。',
    done: '完成。返回下单面板。',
    failed: '验证未能加载。请关闭此窗口后重试。',
  },
} satisfies Messages['pwa'];

export default pwa;
