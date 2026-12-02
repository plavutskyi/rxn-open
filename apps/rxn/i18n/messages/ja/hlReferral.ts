import type { Messages } from '../index.ts';

/** Hyperliquid's referral code on RXN: the first entry's step and the prize fund on the Rewards page. */
const hlReferral = {
  step: {
    label: 'Hyperliquid の紹介割引',
    title: 'Hyperliquid 独自の紹介割引',
    line: 'コード {code} を設定して Hyperliquid の紹介プログラムに参加すると、Hyperliquid の条件に基づき、最初の {upTo} の取引量について取引所自身の取引手数料が {discount} 割り引かれます。RXN の手数料は変わりません。',
    sees: 'ウォレットは開きません。このブラウザで承認した取引用キーが、注文と同じように署名します。このキーが設定できるのはこのコードだけです。',
    whatLabel: 'コードを設定すると何が起きるか',
    what: 'これは RXN ではなく Hyperliquid の紹介プログラムです。Hyperliquid のアクション 1 つで、あなたのアカウントにコード {code} が設定されます。この種の Hyperliquid のアクションにはほとんどのウォレットが署名できないため、このブラウザで承認した取引用キーが署名します。署名するのはコード {code} だけで、ボタンを押したときだけです。資金は動かず、後から変更することはできません。どの注文に割引が適用されるかは RXN ではなく Hyperliquid のルールで決まります。その条件に基づき、Hyperliquid は自身の手数料の一部をコードの所有者である RXN に渡します。各注文の RXN の手数料は変わりません。',
    set: 'コードを設定',
    later: '今はしない',
    busy: 'コードを設定中…',
    done: 'コード {code} を Hyperliquid のアカウントに設定しました。',
    errors: {
      KEY: 'このブラウザの取引用キーが署名しませんでした。何も変わっていません。取引を有効化してから、もう一度お試しください。',
      REFUSED: 'Hyperliquid が拒否しました：{detail}',
      SILENT: 'Hyperliquid から応答がありません。1分後にもう一度お試しください。',
    },
  },
  fund: {
    title: '賞金ファンド',
    line: 'Hyperliquid の紹介プログラムから：コード {code} を設定した {traders, plural, other {#人のトレーダー}}の取引で Hyperliquid 自身が受け取った手数料の一部です。RXN の手数料は含まれません。',
    in: '入金',
    paid: '支払済み',
    left: '残高',
    atLeast: '少なくとも {amount}',
    fine: '数分ごとに Hyperliquid から読み込みます。支払いはすべて RXN が行う送金で、1 件ずつ一覧に記載されます。',
    pageFine: '上のリワードは RXN 自身の手数料から支払われます。賞金基金は、紹介プログラムによる Hyperliquid 自身の手数料の一部から成ります。ここにある内容は利益の約束ではありません。',
  },
} satisfies Messages['hlReferral'];

export default hlReferral;
