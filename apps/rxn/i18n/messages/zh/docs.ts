import type { Messages } from '../index.ts';

/** rxn.gg/docs 的框架。章节正文在 `lib/docs/content/zh.ts`。 */
const docs = {
  name: "文档",
  groups: { basics: "入门", use: "使用 RXN", auto: "自动化与智能体", reference: "参考", company: "公司" },
  menu: "章节",
  menuButton: "章节",
  search: {
    label: "搜索文档",
    placeholder: "搜索文档",
    empty: "未找到与“{query}”相关的内容",
    keys: "按 / 开始搜索",
    count: "{n, plural, other {# 条结果}}",
  },
  onThisPage: "本页内容",
  prev: "上一章",
  next: "下一章",
  updated: "更新于 {date}",
  readTime: "阅读约 {n} 分钟",
  fallback: "本章暂无{language}版本，以下为英文原文。",
  anchor: "链接到此处",
  notes: { info: "提示", warn: "风险", off: "尚未开启" },
  stateLabel: "状态",
  states: { live: "已上线", early: "抢先体验", practice: "模拟中", building: "开发中", planned: "规划中" },
  stateHints: { live: "现已在 rxn.gg 上可用", early: "向首批用户开放，仍可能调整", practice: "在模拟交易中可用，使用虚拟资金", building: "正在开发，尚未上线 rxn.gg", planned: "已完整说明，尚未开工" },
  mapEmpty: "本站目前没有处于此状态的功能。",
  mapCount: "{n, plural, other {# 项功能}}",
  mapFeature: "功能",
  mapWhere: "章节",
  copy: "复制",
  copied: "已复制",
  copyLabel: "复制地址",
  copyCommand: "复制命令",
  copyPage: "复制页面",
  copyPageLabel: "将本页复制为 Markdown，供 AI 或笔记使用",
  markdown: "Markdown",
  markdownLabel: "以 Markdown 打开本页",
  foot: "RXN 是软件，不构成投资建议。本文不承诺任何收益。永续合约交易的亏损可能超出您的预期。",
} satisfies Messages['docs'];

export default docs;
