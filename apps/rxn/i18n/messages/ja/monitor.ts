import type { Messages } from '../index.ts';

/** モニターの「Connect Telegram」、rxn.gg/portfolio：ウォレットが一度だけ署名し、ボットがチャットを紐づけます。 */
const monitor = {
  title: 'Telegramでアラート',
  line: 'Guard、清算リスク、ポジションに不利な資金調達料を、RXNを閉じていてもチャットで受け取れます。',
  // The «i» beside the title: what the signature is, and the quiet hours.
  about: 'Telegram通知について',
  connect: 'Telegramを接続',
  with: '{name}で署名',
  signs: 'ウォレットがメッセージに一度だけ署名します。取引も手数料もありません。',
  quiet: '23:00〜07:00は通知音なし（{zone}）。Guardと清算は常に鳴ります。',
  busy: 'ウォレットで確認してください…',
  open: 'Telegramを開く',
  linked: '{address} の準備ができました。ボットを開いて開始すると完了です。',
  plain: '署名せずに接続',
  plainNote: 'このブラウザにウォレットがありません。チャットはアラートのみ受け取り、ボットを一時停止できません。',
  revoke: '署名済みチャットを取り消す',
  revoked: '署名済みチャットを {count} 件取り消しました。アラートは届きますが、ボットを一時停止することはできなくなりました。',
  revokedNone: 'このアドレスに署名で接続されたチャットはありません。',
  errors: {
    declined: 'ウォレットで拒否されました。',
    silent: 'ウォレットが応答しません。もう一度お試しください。',
    noAnswer: 'ボットが応答しません。1分後にお試しください。',
    busy: '試行回数が多すぎます。数分後にお試しください。',
    stale: '署名の有効期限が切れました。もう一度お試しください。',
    signature: 'この署名はこのアドレスのものではありません。',
    off: 'ここではTelegramアラートはまだ有効ではありません。',
  },
} satisfies Messages['monitor'];

export default monitor;
