import type { Messages } from '../index.ts';

/** 监控的「Connect Telegram」，在 rxn.gg/portfolio：钱包签名一次，机器人绑定聊天。 */
const monitor = {
  title: 'Telegram 提醒',
  line: 'Guard、强平风险和对你不利的资金费用，即使关闭 RXN 也会发到聊天中。',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: '关于 Telegram 提醒',
  connect: '连接 Telegram',
  with: '用 {name} 签名',
  signs: '你的钱包只签名一次消息：没有交易，没有费用。',
  quiet: '23:00 至 07:00 静音（{zone}）；Guard 和强平仍会响铃。',
  busy: '请在钱包中确认…',
  open: '打开 Telegram',
  linked: '{address} 已就绪。打开机器人并启动它即可完成。',
  plain: '不签名连接',
  plainNote: '此浏览器中没有钱包：聊天只会收到提醒，无法暂停你的机器人。',
  revoke: '撤销已签名的聊天',
  revoked: '已撤销 {count} 个已签名的聊天。它们仍会收到提醒，但无法再暂停你的机器人。',
  revokedNone: '此地址没有通过签名绑定的聊天。',
  errors: {
    declined: '你在钱包中拒绝了请求。',
    silent: '钱包没有响应，请重试。',
    noAnswer: '机器人没有响应，请一分钟后重试。',
    busy: '尝试次数过多，请几分钟后重试。',
    stale: '签名已过期，请重试。',
    signature: '该签名不属于这个地址。',
    off: '此处尚未开启 Telegram 提醒。',
  },
} satisfies Messages['monitor'];

export default monitor;
