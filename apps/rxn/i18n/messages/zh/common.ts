import type { Messages } from '../index.ts';

const common = {
  notFound: {
    title: '页面不存在｜RXN',
    heading: '页面不存在',
    line: 'rxn.gg 上没有这个地址。试试下面这些。',
    terminal: '打开交易终端',
    markets: '市场',
    docs: '文档',
    home: '首页',
  },
  wallet: {
    declined: '您在钱包中拒绝了请求。',
    silent: '您的钱包没有响应。',
  },
} satisfies Messages['common'];

export default common;
