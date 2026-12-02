import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: '法律信息',
  titles: { legal: '法律信息', terms: '使用条款', privacy: '隐私政策', risk: '风险披露', cookies: 'Cookie 政策', restricted: '受限司法辖区', disclaimer: '免责声明', contact: '联系我们' },
  desc: {
    legal: 'rxn.gg 的条款、它如何处理你的数据、通过它交易的风险，以及如何联系团队。',
    terms: '使用 rxn.gg 的条款：一个连接 Hyperliquid 和其他交易场所的非托管界面。你的资金始终在你自己的账户中。',
    privacy: 'rxn.gg 收集什么、不收集什么：没有第三方分析，访问计数不使用 Cookie，钱包地址本身是公开的。',
    risk: '永续合约、杠杆、强平、资金费率、HIP-3 市场、预测市场、跨链桥、代理和智能合约的风险。',
    cookies: 'rxn.gg 使用的少量 Cookie 和浏览器存储：每一项的用途以及如何清除。',
    restricted: '哪些地区不得使用 rxn.gg：受制裁地区，以及 Hyperliquid 和其他交易场所限制的司法辖区。',
    disclaimer: 'rxn.gg 上的任何内容都不构成金融、投资、法律或税务建议。依赖其显示的任何内容之前，请先阅读。',
    contact: '联系 RXN 团队：邮件、Telegram 和 X——支持、合作、媒体、安全和隐私请求。',
  },
  hubLead: 'rxn.gg 的条款、它如何处理你的数据、它所提供功能的风险，以及如何联系我们。',
  contents: '目录',
  points: '要点',
  updated: '最后更新：{date}',
  translated: '为方便阅读而提供的翻译。以英文版本为准：<en>阅读英文版</en>。',
  englishOnly: '本文件为英文，英文版本具有约束力。<en>打开英文页面</en>。',
  others: '其他文件',
  email: '邮件',
} satisfies Messages['legal'];

export default legal;
