import type { Messages } from '../index.ts';

const chart = {
  label: '{market} 图表',
  tickLine: '{market} 逐笔线',

  intervals: {
    seconds: '秒',
    minutes: '分钟',
    hours: '小时',
    days: '日及以上',
    trades: '按成交笔数',
    tick: '逐笔',
    tickLabel: '逐笔线',
    all: '全部周期',
    pin: '固定 {interval}',
    unpin: '取消固定 {interval}',
  },

  settings: {
    label: '图表设置',
    volume: '成交量',
    funding: '资金费率',
    interest: '持仓量',
    grid: '网格',
    spot: '现货价位',
    candles: 'K线',
    scale: '坐标',
    colours: '颜色',
    zone: '时区',
    device: '本设备',
    styles: {
      candles: 'K线',
      hollow: '空心K线',
      bars: '美国线',
      line: '折线',
    },
    scales: {
      linear: '线性',
      log: '对数',
      percent: '%',
    },
    colors: {
      mint: '薄荷与橙红',
      classic: '青绿与玫红',
      contrast: '蓝与琥珀',
      mono: '白与灰',
    },
    zones: {
      utc: 'UTC',
      newYork: '纽约',
      chicago: '芝加哥',
      london: '伦敦',
      kyiv: '基辅',
      dubai: '迪拜',
      singapore: '新加坡',
      hongKong: '香港',
      tokyo: '东京',
      sydney: '悉尼',
    },
  },

  layers: {
    label: '图表上的线',
    labelHidden: '图表上的线：已隐藏 {n} 项',
    head: '您账户中显示在K线上方的内容。在此隐藏后，仍可在“仓位”和“委托”中查看。',
    kinds: {
      position: '仓位与盈亏',
      orders: '委托、止盈和止损',
      liquidation: '强平',
      guard: 'Guard',
    },
    fills: '我的买入和卖出',
    tags: '标签',
    tagStyles: { compact: '紧凑', full: '完整' },
    showAll: '全部显示',
    hideAll: '全部隐藏',
  },

  menu: {
    label: '图表菜单',
    order: '在 {price} 下单',
    notLive: '图表数据不是实时的。',
    alert: '在 {price} 设提醒',
    removeAlert: '删除 {price} 的提醒',
    blocked: '此浏览器已屏蔽通知。',
    reading: '正在读取市场…',
    copy: '复制 {price}',
    copied: '已复制',
    reset: '重置视图',
  },

  alertAbove: '高于',
  alertBelow: '低于',

  tick: {
    lastPrice: '{market} 最新价',
    lastPriceAt: '{market} 最新价 {price}',
    entry: '开仓',
    tp: '止盈',
    sl: '止损',
    liquidation: '强平',
  },

  bigTrades: {
    label: '大额成交，{threshold} 及以上',
    title: '大额成交',
    from: '{threshold}+',
    seconds: '{n}秒',
    minutes: '{n}分',
    hours: '{n}小时',
  },
  draft: { buy: '买入', sell: '卖出', shown: '订单草稿', hide: '隐藏', guard: '发送后的 Guard' },
} satisfies Messages['chart'];

export default chart;
