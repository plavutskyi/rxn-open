import type { Messages } from '../index.ts';

/** Words of an order held for RXN's fee shares, in Turkish: the English source is `en/subBuilders.ts`. */
const subBuilders = {
  // Why an order that opens was not sent: its shares of RXN's fee pass the ceiling, or the whole fee.
  held: {
    ceiling: 'Gönderilmedi: RXN ücretinden {who} için ayrılan paylar toplam %{total}, bu sitede belirlenen %{limit} tavanının üzerinde. Paylar olmadan gönderilseydi, fark edilmeden kaybolurlardı. Pozisyonu kapatmak ve elinizdekini satmak yine çalışır.',
    whole: 'Gönderilmedi: RXN ücretinden {who} için ayrılan paylar toplam %{total}, ücretin tamamından fazla. Paylar olmadan gönderilseydi, fark edilmeden kaybolurlardı. Pozisyonu kapatmak ve elinizdekini satmak yine çalışır.',
    split: 'Kapatan emirler paylar olmadan gönderildi; açan emirler bekletildi. {held}',
  },
  // Whose shares, said after «for»: one role, two or three of them, or none known.
  who: {
    author: 'yazar',
    agent: 'ajanın geliştiricisi',
    partner: 'ortak',
    order: 'bu emir',
    two: '{a} ve {b}',
    three: '{a}, {b} ve {c}',
  },
} satisfies Messages['subBuilders'];

export default subBuilders;
