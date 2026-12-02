import type { Messages } from '../index.ts';

/** rxn.gg/creators：创作者计划——按交易者付费，不按帖子付费；在合作伙伴后台申请。«Paid Partnership» 是 X 自己的标签名，保持原样。 */
const creatorProgram = {
  kicker: '创作者计划',
  title: '按交易者付费，而不是按帖子',
  description: 'RXN 创作者计划：制作您自己的交易视频和帖子，每有一位交易者通过您的链接加入并在 2 个不同的日子交易，您就获得报酬。绝不按帖子、播放量或点赞付费。',
  lead: '制作您自己的交易视频、直播和帖子。每有一位交易者通过您的链接加入并在 2 个不同的日子交易，RXN 就为此付费。',
  apply: '在合作伙伴后台申请',
  applyLine: '打开“邀请返佣”，用您合作伙伴链接的钱包登录，然后打开“创作者计划”。',
  who: {
    title: '谁可以成为创作者',
    own: '您自己制作关于交易的视频、直播、帖子或通讯，至少每月一次。',
    age: '您年满 18 岁，且居住在提供 RXN 的地区。',
    honest: '您展示交易有多诚实，比粉丝数更重要：亏损和盈利一样坦白地展示。',
  },
  get: {
    title: '您能获得什么',
    perTrader: '每位通过您的链接加入并在 2 个不同的日子交易的交易者：以 USDC 支付 {amount}。',
    perTraderSoon: '每位通过您的链接加入并在 2 个不同的日子交易的交易者：一笔以 USDC 支付的固定金额，写在您的协议中。',
    share: '您的链接仍是合作伙伴链接：您的交易者所付 RXN 手续费中的合作伙伴分成，{share}，为期 {months} 个月，与每位合作伙伴相同。',
    never: '绝不按帖子、播放量或点赞付费。从 RXN 手续费中以 USDC 支付，经核查后每月人工发放一次。',
  },
  steps: {
    title: '如何运作',
    link: '获取您的合作伙伴链接',
    linkLine: '在“邀请返佣”页面，用您的钱包。',
    apply: '在后台申请',
    applyLine: '您的主要渠道、所在国家和联系方式，由您的钱包签名。无需交易。',
    agree: '签署协议',
    agreeLine: 'RXN 会在您的后台回复。通过后，后台会统计符合条件的交易者。',
  },
  rules: {
    title: '创作者规则',
    label: '在 X 上，每条带有您链接的帖子都要加上 X 自己的 Paid Partnership 标签。',
    euAu: '在 X 上，本计划不向欧盟或澳大利亚的创作者开放。其他渠道可以。',
    own: 'TikTok 和 YouTube Shorts：只能发布您自己的视频，绝不搬运他人的片段。',
    honest: '不承诺盈利，不说“保证”，不说“零风险”。亏损和盈利一样坦白地展示。',
    fake: '不买粉丝、播放量或互动，也不以 RXN 的名义自办抽奖。',
    self: '您自己的交易——无论通过您的链接还是来自您自己的钱包——都绝不计入。',
  },
  closed: {
    title: '不适用地区',
    line: '本计划不向居住在以下地区或是其居民的创作者开放：',
    ukraine: '俄罗斯占领的乌克兰地区',
    law: '完整名单见',
    link: '受限司法辖区',
  },
  fine: '违反规则的协议，RXN 可以终止。合作伙伴计划的规则同样适用于您的链接，与每位合作伙伴相同。',
} satisfies Messages['creatorProgram'];

export default creatorProgram;
