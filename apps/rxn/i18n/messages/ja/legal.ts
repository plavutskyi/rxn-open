import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: '法的情報',
  titles: { legal: '法的情報', terms: '利用規約', privacy: 'プライバシーポリシー', risk: 'リスク開示', cookies: 'Cookieポリシー', restricted: '制限対象の法域', disclaimer: '免責事項', contact: 'お問い合わせ' },
  desc: {
    legal: 'rxn.ggの規約、データの扱い、rxn.ggを通じた取引のリスク、そしてチームへの連絡方法。',
    terms: 'Hyperliquidなどの取引所に接続する非カストディ型インターフェース、rxn.ggの利用規約。資金は常にご自身の口座にあります。',
    privacy: 'rxn.ggが収集するもの・しないもの：第三者の分析なし、Cookieを使わない訪問数の集計、公開されたウォレットアドレス。',
    risk: '無期限先物、レバレッジ、清算、資金調達率、HIP-3市場、予測市場、ブリッジ、エージェント、スマートコントラクトのリスク。',
    cookies: 'rxn.ggが使う少数のCookieとブラウザのストレージ、それぞれの目的と削除方法。',
    restricted: 'rxn.ggを利用できない場所：制裁対象地域と、Hyperliquidなどの取引所が制限する法域。',
    disclaimer: 'rxn.ggのいかなる内容も、金融・投資・法律・税務上の助言ではありません。表示内容に頼る前にお読みください。',
    contact: 'RXNチームへの連絡：メール、Telegram、X — サポート、提携、報道、セキュリティ、プライバシーの依頼。',
  },
  hubLead: 'rxn.ggの規約、データの扱い、rxn.ggでできることのリスク、そして連絡方法。',
  contents: '目次',
  points: '要点',
  updated: '最終更新：{date}',
  translated: '便宜上の翻訳です。効力を持つのは英語版です：<en>英語で読む</en>。',
  englishOnly: 'この文書は英語で書かれており、英語版が効力を持ちます。<en>英語のページを開く</en>。',
  others: 'その他の文書',
  email: 'メール',
} satisfies Messages['legal'];

export default legal;
