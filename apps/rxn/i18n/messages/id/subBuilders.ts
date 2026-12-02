import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Indonesian: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Tidak dikirim: bagian biaya RXN untuk {who} berjumlah {total}%, melebihi batas {limit}% yang ditetapkan situs ini. Jika dikirim tanpanya, bagian itu hilang tanpa terlihat. Menutup posisi dan menjual yang Anda pegang tetap bisa.',
    whole: 'Tidak dikirim: bagian biaya RXN untuk {who} berjumlah {total}%, lebih dari seluruh biaya. Jika dikirim tanpanya, bagian itu hilang tanpa terlihat. Menutup posisi dan menjual yang Anda pegang tetap bisa.',
    split: 'Order yang menutup sudah dikirim, tanpa bagian itu; order yang membuka ditahan. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'penulis',
    agent: 'kreator agen',
    partner: 'mitra',
    order: 'order ini',
    two: '{a} dan {b}',
    three: '{a}, {b}, dan {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
