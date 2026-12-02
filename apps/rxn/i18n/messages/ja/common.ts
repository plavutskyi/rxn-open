import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: 'ページが見つかりません｜RXN',
    heading: 'ページが見つかりません',
    line: 'このアドレスはrxn.ggにありません。こちらをお試しください。',
    terminal: 'ターミナルを開く',
    markets: 'マーケット',
    docs: 'ドキュメント',
    home: 'ホーム',
  },
  wallet: {
    declined: 'ウォレットで拒否されました。',
    silent: 'ウォレットから応答がありませんでした。',
  },
} satisfies Messages['common'];

export default common;
