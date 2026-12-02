import type { Messages } from '../index.ts';

/** rxn.gg/docs の枠組み。本文は `lib/docs/content/ja.ts`。 */
const docs = {
  name: "ドキュメント",
  groups: { basics: "基本", use: "RXN の使い方", auto: "自動化とエージェント", reference: "リファレンス", company: "会社" },
  menu: "章",
  menuButton: "章",
  search: {
    label: "ドキュメントを検索",
    placeholder: "ドキュメントを検索",
    empty: "「{query}」に一致する結果はありません",
    keys: "/ キーで検索",
    count: "{n, plural, other {# 件}}",
  },
  onThisPage: "このページの内容",
  prev: "前へ",
  next: "次へ",
  updated: "{date} 更新",
  readTime: "約 {n} 分で読めます",
  fallback: "この章はまだ{language}に対応していません。英語版を表示しています。",
  anchor: "この部分へのリンク",
  notes: { info: "ポイント", warn: "リスク", off: "未提供" },
  stateLabel: "状態",
  states: { live: "稼働中", early: "先行アクセス", practice: "デモで利用可", building: "開発中", planned: "予定" },
  stateHints: { live: "rxn.gg で今すぐ使えます", early: "最初の利用者に公開中。まだ変わる可能性があります", practice: "デモ取引で、仮想資金で使えます", building: "現在開発中。rxn.gg にはまだありません", planned: "すべて記載済み。作業はまだ始まっていません" },
  mapEmpty: "このサイトでは現在、この状態の機能はありません。",
  mapCount: "{n, plural, other {# 件の機能}}",
  mapFeature: "機能",
  mapWhere: "章",
  copy: "コピー",
  copied: "コピーしました",
  copyLabel: "アドレスをコピー",
  copyCommand: "コマンドをコピー",
  copyPage: "ページをコピー",
  copyPageLabel: "このページをAIやメモ用にMarkdownでコピー",
  markdown: "Markdown",
  markdownLabel: "このページをMarkdownで開く",
  foot: "RXN はソフトウェアであり、投資助言ではありません。ここに利益を約束する内容はありません。無期限先物の取引では想定以上の損失が出ることがあります。",
} satisfies Messages['docs'];

export default docs;
