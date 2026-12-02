import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect：连接您自己的代理。代理密钥、限额、授权、撤销——用词遵循术语表。 */
const connect = {
  metaTitle: '把您自己的代理连接到 Hyperliquid | RXN',
  metaDescription: '把您自己的 AI 代理连接到您的 Hyperliquid 账户。它的密钥留在您的电脑上，永远无法提现；由您设定它最多可亏损多少、交易哪些市场、杠杆和天数，代理程序会遵守这些限额。随时可以在 Hyperliquid 上删除它的密钥。',
  eyebrow: '代理',
  title: '连接您的代理',
  sub: '您的代理在您的 Hyperliquid 账户上交易，由代理程序遵守您签名的限额。它的密钥留在您的电脑上，永远无法提现。',

  agent: {
    title: '您的代理',
    lead: '代理在它自己的电脑上生成密钥，并输出一个指向本页的链接。来到这里的只有密钥的地址。',
    label: '代理密钥地址',
    placeholder: '代理输出的 0x…',
    use: '使用此地址',
    change: '更换',
    empty: '请粘贴代理输出的地址。',
    key: '这是私钥——切勿粘贴到任何地方。这里只填地址：0x 加 40 个字符。请为代理重新生成一把密钥。',
    keyInLink: '此链接里带有私钥。请把这把密钥视为已泄露：为代理重新生成一把。',
    bad: '这不是地址：应为 0x 加 40 个字符。',
    self: '这是您钱包本身的地址。代理需要一把自己的密钥。',
    check: '请把最后 {n} 个字符与您的终端输出的地址核对：',
    mine: '这把密钥是我自己在自己的电脑上生成的',
    warn: '遵守限额的是代理程序，而不是 Hyperliquid。谁持有您授权的密钥，谁就能不受限额地交易这个账户：切勿授权别人发给您的地址。',
    network: '此链接用于 {network}，本站在 {here} 上交易。请为 {here} 重新生成链接。',
  },

  wallet: {
    title: '您的钱包',
    lead: '代理将要交易的 Hyperliquid 账户所用的钱包。',
  },

  approve: {
    title: '授权密钥',
    lead: '在 Hyperliquid 的 API 页面：粘贴地址，起一个除 RXN 以外的名字（例如 Claude），然后授权。钱包签名一次。',
    open: '打开 Hyperliquid',
    copy: '复制地址',
    copied: '已复制',
    waiting: '等待 Hyperliquid 显示该密钥…',
    check: '再次检查',
    done: '已授权，名称“{name}”，有效至 {until}。',
    doneUnnamed: '已授权（未命名），有效至 {until}。',
    doneNoEnd: '已授权，名称“{name}”。',
    slots: '账户中的命名密钥：{n} / {max}。',
    full: '{max} 个命名密钥已全部占用。请在 Hyperliquid 上给这把密钥起它要替换的那把的名字，或先在下方删除一把。',
    rxnName: '这把密钥以 RXN 的名称获得授权——那是交易终端自身密钥的名称。它已经替换了终端的密钥，而在终端开启交易又会把它替换掉。请在 Hyperliquid 上用其他名称重新授权。',
  },

  limits: {
    title: '它的限额',
    loss: '最多亏损',
    other: '其他',
    lossBad: '范围 {min} 至 {max}。',
    markets: '市场',
    marketsHint: '最多 {max} 个。Hyperliquid 自有的永续合约。',
    leverage: '最高杠杆',
    days: '期限',
    daysN: '{n, plural, other {#天}}',
    summary: '最多亏损 {loss}——跳空或故障时可能更多。持仓最多 {held}，杠杆最高 {lev}倍，市场 {markets}，至 {until}。',
    sign: '签名限额',
    busy: '等待钱包…',
    fine: '钱包签名的只是一段文字：不转移任何资产，不产生任何费用。',
    needsApproval: '请先授权密钥：限额随授权一同到期。',
    fromLink: '限额已按链接填写——签名前请逐项核对。',
    refused: '此处没有该选项，未采用链接中的值：{what, select, loss {最多亏损} leverage {最高杠杆} markets {市场} other {期限}}。已改为 {value}。',
  },

  errors: {
    DECLINED: '您在钱包中拒绝了请求。',
    ACCOUNT: '钱包中打开的是另一个账户。请切换到 {account}。',
    CONTRACT_SIGNER: '此钱包以合约身份签名，代理不会接受。请用该账户自己的钱包签名。',
    WALLET: '钱包没有响应。请重试。',
    RULES: '这些限额无法签名。请检查后重试。',
    READ: 'Hyperliquid 没有响应。正在重试…',
  },

  done: {
    title: '交给您的代理',
    lead: '已签名。把它粘贴到代理运行的地方：代理会核对签名并保存。',
    command: '使用 RXN 的 MCP 服务器',
    code: '代码',
    copy: '复制',
    copied: '已复制',
    download: '下载 {file}',
    file: '或者把文件放到代理所在电脑的 ~/.rxn/mandate.json。',
    again: '签名其他限额',
  },

  list: {
    title: '您账户上的密钥',
    lead: '所有能为此账户交易的密钥。它们都无法提现。',
    empty: '还没有密钥。',
    connectFirst: '连接钱包后即可查看。',
    unnamed: '未命名',
    mine: '此代理',
    rxn: '浏览器中的 RXN',
    until: '至 {date}',
    noEnd: '无到期日',
    revoke: '在 Hyperliquid 上删除',
    revokeHow: '请在 Hyperliquid 的 API 页面删除它——地址已复制。钱包签名一次；此列表会自动更新。',
    rxnOff: '请在交易终端中关闭它。',
  },
} satisfies Messages['connect'];

export default connect;
