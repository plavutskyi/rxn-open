/** 预测展示区的文字，与英文逐键对应。 */
const predictBrowse = {
  names: {
    draw: '平局',
    tie: '平局',
    other: '其他',
    none: '以上皆非',
    yes: '是',
    no: '否',
    over: '大',
    under: '小',
    up: '涨',
    down: '跌',
  },
  lines: {
    over: '大于 {line}',
    under: '小于 {line}',
    higher: '更高',
    lower: '更低',
  },
  viewOnly: '仅供查看',
  viewOnlyTitle: '仅在 {venues} 交易：RXN 无法在那里为你买入',
  fastAll: '全部',
  embed: {
    action: '嵌入',
    title: '嵌入此事件',
    line: '一行代码即可放进任何网站或博客：概率、小图表和在 RXN 交易的按钮。',
    code: '合作伙伴代码',
    optional: '可选',
    copy: '复制',
    copied: '已复制',
  },
  widget: {
    chance: '概率',
    week: '7 天',
    ends: '{date} 结束',
    thin: '流动性差的市场',
    none: '暂无价格',
    lost: '此事件目前不在 RXN 上。',
    down: '交易场所没有响应。请一分钟后再试。',
    open: '在 RXN 打开',
    sourceAgg: '{venues} 经 AGG · {time} UTC',
    title: '{title} — RXN 上的概率',
  },
};

export default predictBrowse;
