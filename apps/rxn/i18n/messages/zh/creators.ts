import type { Messages } from '../index.ts';

/** 简体中文：创建者主页——智能体、代码版本、运行与收益，以及智能体页面上的公开代码标记；收益总与「无论盈亏」同写。 */
const creators = {
  metaTitle: '创建者 {who}：RXN 上的 AI 智能体',
  metaDescription: '{who} 在 RXN 上的{n, plural, other {# 个智能体}}：代码的各个版本、各次运行，以及创建者无论盈亏从 RXN 费用中所得的收益。',
  missing: '未找到该创建者',
  eyebrow: '创建者',
  sub: '此钱包发布的智能体、为它们签署的代码、各次运行，以及它无论盈亏都能获得的 RXN 费用分成。',
  go: '查看智能体',
  build: '打造智能体',
  figures: {
    agents: '智能体',
    runs: '运行次数',
    running: '正在运行',
    earned: '收益（无论盈亏）',
  },

  agents: {
    title: '智能体',
    count: '{n, plural, other {# 个智能体}}',
    runs: '{n, plural, =0 {暂无运行} other {# 次运行}}',
    running: '{n} 次运行进行中',
    lastRun: '最近一次签署于 {day}',
    earned: '已赚取 {usd}（无论盈亏）',
    withdrawn: '已于 {day} 下架',
    removed: '已被 RXN 下架',
    partial: '本页部分内容暂时无法读取：显示的可能少于实际。',
  },

  code: {
    title: '代码',
    open: '公开代码',
    none: '未签署代码',
    noneLine: '其创建者尚未说明代码在哪里。',
    commit: '提交 {commit}',
    checkedOn: '核验于 {day}',
    asOf: '截至 {day}',
    cannot: 'RXN 无法核验某次运行是否用了这份代码：Hyperliquid 上的订单只带有智能体的标记，从不带有下单的程序。',
    versions: '{n, plural, other {# 个版本}}',
    signed: '签署于 {day}',
    runs: '{n, plural, =0 {其为最新版本期间没有签署运行} other {其为最新版本期间签署了 # 次运行}}',
    before: '签署任何代码之前的 {n, plural, other {# 次运行}}',
    how: '核验如何进行',
  },
  checks: {
    matches: '已核验',
    mismatch: '不匹配',
    missing: '未找到',
    outside: '不在默认分支',
    dropped: '文件已不在分支上',
    limited: 'GitHub 限额已用完',
    unread: '未核验',
  },
  checkLines: {
    matches: '该提交是公开的，且在仓库默认分支的历史中；其中的 rxn-agent.json 与核验时该分支上的文件，都写明了此智能体和此钱包。',
    mismatch: '该提交的 rxn-agent.json 写的是另一个智能体或另一个钱包。',
    missing: '该地址处什么也没有：仓库为私有、已迁移或已删除，GitHub 在该仓库中找不到这个提交，或根目录下没有 rxn-agent.json。',
    outside: '其 rxn-agent.json 写明了此智能体和此钱包，但该提交不在仓库默认分支的历史中：它可能在别的分支上，或只在某个复刻仓库里。',
    dropped: '该提交在仓库默认分支的历史中，其中的 rxn-agent.json 也写明了此智能体和此钱包，但该分支上现在的文件不再如此：它已被删除、修改，或几分钟前才推送。单凭这个提交证明不了什么。',
    limited: 'GitHub 给 RXN 服务器的限额已用完，因此未核验该提交。请稍后再签名一次。',
    unread: '来源没有响应，因此未作任何核验。',
  },

  earned: {
    title: '收益',
    line: '无论盈亏，其运行所付 RXN 费用的 {share}：分的是费用，从来不是利润——运行这些智能体的人可能会亏损。',
    week: '周',
    fee: 'RXN 费用',
    share: '创建者分成',
    total: '所有记录周合计',
    none: '尚无收益：每周在其后的周一根据各次运行的成交计算。',
    paid: '应付金额达到 {min} 或以上时，每周一以 USDC 发放到此钱包，与邀请返佣使用同一账本；不足部分顺延至下周。已发放金额在 rxn.gg/agents 上仅向钱包所有者显示。',
  },

  form: {
    open: '代码',
    title: '签署代码所在位置',
    repo: '公开的 GitHub 仓库',
    commit: '提交',
    commitHint: '完整的 40 位哈希',
    file: '在该提交中（须在仓库默认分支上），根目录下的 rxn-agent.json 需写明此智能体和您的钱包，并一直保留在该分支上：',
    sign: '签名',
    badRepo: '请填写 GitHub 仓库：github.com/owner/name。',
    badCommit: '请填写完整的提交哈希：40 个字符，0–9 和 a–f。',
    fine: '您只需签名一条消息。没有链上交易，无需 Gas。RXN 会在该提交和默认分支上各读取一次那个文件，并向 GitHub 询问该提交是否在该分支上；无法核验某次运行用了什么代码。',
    done: '已签名：{check}。',
    page: '您的创建者主页',
    latest: '最新：{repo} 的提交 {commit} · {check}',
  },

  errors: {
    versions: '此智能体已签署 {n} 个版本：这是单个智能体可保留的上限。',
    notYours: '只有发布此智能体的钱包才能签署其代码所在位置。',
  },
} satisfies Messages['creators'];

export default creators;
