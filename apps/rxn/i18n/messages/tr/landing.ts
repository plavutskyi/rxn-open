import type { Messages } from '../index.ts';

/** Words of landing, in Turkish: rxn.gg’s front page, top to bottom. Honest words only. */
const landing = {
  nav: {
    label: 'Ana menü',
    brand: 'RXN, sayfanın başı',
    x: 'X’te RXN',
    menu: 'Menü',
    leaderboard: 'Liderlik tablosu',
  },
  cta: {
    open: 'Terminali aç',
    start: 'İşleme başla',
    demo: 'Demo işlemi dene',
    openFull: 'Terminali açın',
    practice: 'Canlı fiyatlarla demo işlem',
    more: 'Daha fazla göster',
  },
  invite: {
    line: '{code} sizi davet etti. Önce demoyu deneyin: canlı fiyatlarla Bitcoin, cüzdan gerekmez.',
  },
  hero: {
    title: '<line>{market} {when, select, sat {cumartesi günü} sun {pazar günü} other {her saat}}.</line> <line>Tatil yok.</line>',
    titlePlain: 'NVDA her saat. Tatil yok.',
    rotate: 'NVDA · Altın · Tesla · Petrol · S&P 500',
    sub: 'Tüm Hyperliquid piyasaları tek terminalde. Guard likidasyondan önce, toplam maliyet tıklamadan önce.',
  },
  status: {
    nyse: 'NYSE <b>{state}</b>',
    state: '{state, select, open {açık} other {kapalı}}',
    newYork: 'New York saati {time}',
    timeFallback: 'Pzt 09:30',
    rxn: 'RXN açık',
  },
  ticker: {
    label: 'Piyasalar, Hyperliquid’den canlı',
  },
  safety: {
    title: 'Bir terminal.\nSaklayıcı değil.',
    link: 'İşlem anahtarı nasıl çalışır',
    wallet: {
      tag: 'Cüzdanınız',
      title: 'Her şeyi siz imzalarsınız',
      line: 'Yatırma ve çekme yalnızca Hyperliquid’de, sizin imzanızla olur. Tek bir imza, bir işlem anahtarını etkinleştirir.',
    },
    terminal: {
      tag: 'RXN terminali',
      title: 'İşlem yapar, para çekmez',
      line: 'Grafik, defter, emir paneli ve Guard. Yalnızca işlem yapabilen, {min} ila {max} gün geçerli bir anahtar tutar; süre dolunca yeniden imzalarsınız.',
    },
    account: {
      tag: 'Hyperliquid hesabı',
      title: 'Paranız burada kalır',
      line: 'Marjininiz ve pozisyonlarınız kendi Hyperliquid hesabınızda, sizin adınıza durur. Eşleştirme ve takas orada gerçekleşir.',
    },
    signs: 'Anahtarı imzalar',
    sends: 'Emirleri gönderir',
    fine: 'İşlem risk taşır: hızlı bir piyasada Guard daha kötü bir fiyattan gerçekleşebilir.',
    can: {
      title: 'RXN anahtarı şunları yapabilir',
      orders: 'Emirlerinizi vermek ve iptal etmek',
      guard: 'Guard stop’u koymak',
      close: 'Pozisyonları kapatmak',
    },
    never: {
      title: 'Şunları asla yapamaz',
      withdraw: 'Fon çekmek',
      transfer: 'Fon aktarmak',
      outlive: '{max, plural, one {# günden} other {# günden}} uzun geçerli kalmak',
    },
  },
  markets: {
    title: 'Tüm piyasalar.\nTek ekran.',
    shares: 'Buradaki hisse ve endeksler fiyatı izleyen sürekli vadeli sözleşmelerdir, hisse değil.',
    seeAll: 'Tüm piyasaları gör',
    live: 'Hyperliquid’den canlı',
  },
  screener: {
    counts: {
      all: '{n, plural, one {piyasa} other {piyasa}}',
      stocks: '{n, plural, one {ABD hissesi, 7/24} other {ABD hissesi, 7/24}}',
      crypto: '{n, plural, one {kripto vadeli işlem} other {kripto vadeli işlem}}',
      other: '{n, plural, one {endeks, emtia, döviz ve dahası} other {endeks, emtia, döviz ve dahası}}',
    },
    label: 'Piyasalar, Hyperliquid’den canlı',
    kinds: 'Piyasa türü',
    tabs: { all: 'Tümü', crypto: 'Kripto', stocks: 'Hisseler', indices: 'Endeksler', commodities: 'Emtialar', fx: 'Döviz' },
    kind: { crypto: 'Kripto', stocks: 'Hisse', indices: 'Endeks', commodities: 'Emtia', fx: 'Döviz', preipo: 'Halka arz öncesi', rates: 'Faiz' },
    market: 'Piyasa',
    price: 'Fiyat',
    change: '24s',
    volume: 'Hacim',
    funding: 'Fonlama / sa',
    loading: 'Piyasalar okunuyor…',
    // The screener's markets by the names a reader of this language knows them.
    names: { btc: 'Bitcoin', nvda: 'NVIDIA', gold: 'Altın', sp500: 'S&P 500', eth: 'Ether', oil: 'Ham petrol (WTI)', tsla: 'Tesla', eur: 'EUR/USD' },
  },
  weekend: {
    title: 'Hafta sonu\nda açık.',
    hours: 'saat: cuma kapanışından pazartesi gongu çalana kadar. Hisse, altın ve petrol işlem görmeye devam eder.',
  },
  clock: {
    dayShort: '{day, select, fri {Cum} sat {Cmt} sun {Paz} other {Pzt}}',
    when: '{day} {time}',
  },
  moments: {
    closed: {
      tag: '7/24',
      title: 'Wall Street kapanır. RXN kapanmaz.',
      line: 'Hisse, altın ve petrol gece boyunca ve hafta sonu işlem görmeye devam eder. Emir paneli ABD seansının ne zaman yeniden açılacağını söyler.',
    },
    scalp: {
      tag: 'Scalping',
      title: 'Gece 3’te bir saniyelik mumlar.',
      line: 'Tick ve bir saniyelik grafikler, defter ve işlem akışı; şehir uyurken de canlı.',
    },
    guard: {
      tag: 'Guard',
      title: 'Stop’unuz nöbette.',
      line: 'Likide edilebilecek her pozisyonda Guard, girişinizle likidasyon arasında durur. Varsayılan olarak açık.',
    },
    practice: {
      tag: 'Demo işlem',
      title: 'Önce demo bakiyeyle deneyin.',
      line: 'Hyperliquid’in kendi vadeli işlemleri, canlı fiyatlar, terminalin emir paneli ve ücretleri; kendi paranızı koymadan önce.',
    },
    bell: {
      tag: 'Hesabınız',
      title: 'Gong çalar. Siz zaten oradasınız.',
      line: 'Cuma kapanışından pazartesi açılışına kadar aynı grafik, aynı defter, aynı hesap.',
    },
  },
  figure: {
    times: '{n}×',
    upTo: 'en fazla {n}×',
    days: '{n, plural, one {# gün} other {# gün}}',
    daysShort: '{n} gün',
  },
  tools: {
    title: 'Her tick için\nhazır.',
    scalp: {
      tag: 'Scalping görünümü',
      title: 'Bir saniyelik mumlar. Her fiyattaki işlemler.',
      alt: 'RXN Scalp görünümü: borsanın kendi adımında emir defteri ve her fiyattaki işlemler',
    },
    risk: {
      tag: 'Riske göre büyüklük',
      title: 'Riskinizi seçin. Emir paneli büyüklüğü hesaplar.',
      result: '= {size}',
      stop: 'stop {stop}',
    },
    guard: {
      tag: 'Guard',
      title: 'Likidasyona giden yolun {share} noktasında bir stop.',
      line: 'Doğrudan Hyperliquid’de, likide edilebilecek her pozisyonda. Varsayılan olarak açık.',
      entry: 'Giriş',
      liq: 'Lik.',
    },
    chase: {
      tag: 'Takip ve kademe',
      title: 'Fiyatı takip eden sadece maker emirler.',
      alt: 'RXN emir fişinin Diğer seçenekler bölümünde Takip: fiyatı bir sınıra kadar izleyen post-only emir',
    },
    desk: {
      tag: 'Masanız',
      title: 'Bir kez düzenleyin. Öyle kalsın.',
      alt: 'Bilgisayarda RXN terminali: grafik, emir defteri, işlemler ve emir formu tek ekranda',
    },
  },
  predictions: {
    eyebrow: 'Tahminler',
    title: 'Olayın kendisinde de işlem yapın.',
    open: 'Tahminleri aç',
    // The card's live event: over it while it is live; while the list is read; with nothing to show.
    live: 'Canlı',
    loading: 'Piyasalar okunuyor…',
    none: 'Şu anda gösterilecek canlı fiyat yok. Tam liste bir dokunuş uzakta.',
  },
  cost: {
    title: 'Toplam maliyet,\ntıklamadan önce.',
    cap: 'RXN ücreti, Hyperliquid’in kendi ücretine ek olarak alınır. TWAP emirlerinden RXN ücreti alınmaz.',
    more: 'Ücret nasıl işler',
  },
  fees: {
    what: {
      standard: 'kripto ve standart piyasalar',
      growth: 'büyüme modundaki piyasalar, hisselerin çoğu dahil',
      postOnly: 'verdiğiniz sadece maker limit emirleri',
      algo: 'takip veya kademeli emirlerin sadece maker emirleri',
    },
  },
  calc: {
    title: 'RXN ne kadar ücret alır?',
    size: 'Pozisyon büyüklüğü',
    kind: 'Emir türü',
    kinds: { standard: 'Standart piyasa', growth: 'Büyüme modu', algo: 'Takip / kademe', postOnly: 'Maker limit emriniz' },
    fee: 'RXN ücreti',
    of: '{size} üzerinden {rate}',
  },
  agents: {
    eyebrow: 'Ajanlar',
    early: 'Erken erişim',
    readOnly: 'Şimdilik salt okunur',
    title: 'Bütçeyi verin.\nAnahtarı değil.',
    figures: {
      tools: 'piyasaları okuyan araç',
      days: 'en uzun yetki',
      withdraw: 'para çekme yolu',
    },
    mandate: {
      label: 'Bir ajan için imzaladığınız sınırlara örnek',
      head: 'Ajan sınırları',
      tag: 'Örnek',
      loss: 'Zarar sınırı',
      size: 'Pozisyon üst sınırı',
      guard: 'Guard',
      guardValue: 'Her likidasyondan önce',
      note: 'Cüzdanınız bir kez imzalar. Kapatma her zaman iletilir.',
    },
    board: {
      title: 'Ya da tablodan birini seçin',
      ranked: '{n} gerçek işlemden sonra sıralanır',
      fresh: 'Yeni',
      'funding-harvest': 'Herhangi bir piyasa',
      'trend-rider': 'BTC ve ETH',
      'earnings-guard': 'ABD hisse vadelileri',
      'weekend-index': 'S&P 500 vadelisi',
    },
    link: 'Ajanlara göz at',
  },
  practice: {
    eyebrow: 'Demo işlem',
    title: 'Gerçeğe geçmeden önce deneyin.',
    line: 'Hyperliquid’in kendi vadelilerinde {balance} demo bakiye. Cüzdan gerekmez.',
    figures: {
      balance: 'demo bakiye',
      replay: 'dünün piyasası için en yüksek tekrar hızı',
    },
  },
  partners: {
    title: 'Trader getirin.\nÜcretten {share} pay kazanın.',
    line: 'Getirdiğiniz trader’ların ödediği RXN ücretinden aldığınız pay; ilk işlemlerinden itibaren {months, plural, one {# ay} other {# ay}} boyunca.',
    fine: 'Yalnızca yeni trader’lar sayılır. Kendi cüzdanlarınız sayılmaz.',
    steps: {
      share: { title: 'Bağlantınızı paylaşın' },
      trade: { title: 'RXN’de işlem yapar' },
      paid: { title: 'USDC alırsınız' },
    },
    go: 'Referans sayfasını aç',
    creators: {
      tag: 'Ajan geliştiricileri',
      line: 'Ajanınızın işlemlerinin ödediği RXN ücretinden aldığınız pay, kazansa da kaybetse de. Gerçek işlemlere göre sıralanır.',
      go: 'Ajan oluştur',
    },
  },
  blog: {
    eyebrow: 'Blog',
    title: 'Rakamlarla piyasalar.',
    all: 'Tüm yazılar',
    english: 'İngilizce',
    day: '{day} {month} {year}',
  },
  start: {
    title: 'İlk işleminize dört adım.',
    connect: { title: 'Bağlayın', line: 'Zaten kullandığınız EVM cüzdanı: Rabby, MetaMask ya da bir başkası.' },
    fund: { title: 'Para ekleyin', line: 'Herhangi bir ağdan, yaklaşık bir dakikada. Para kendi Hyperliquid hesabınızda kalır.' },
    enable: { title: 'Alım satımı etkinleştirin', line: 'Tek imza. İşlem yapabilen ama para çekemeyen bir anahtar.' },
    trade: { title: 'İşlem yapın', line: 'Seçtiğiniz riske göre büyüklük. Likidasyondan önce Guard, varsayılan olarak açık.' },
    paused: 'İşlem yakında açılıyor',
    pausedLine: 'Tüm piyasalar şu an terminalde canlı. Bakmak için cüzdan gerekmez.',
  },
  faq: {
    title: 'Sorular',
    docs: 'Belgeleri okuyun',
    money: {
      q: 'Param nerede?',
      a: 'Kendi Hyperliquid hesabınızda, sizin adınıza. RXN onu asla tutmaz. Yatırma ve çekme yalnızca Hyperliquid’de, cüzdanınızın imzasıyla olur.',
    },
    key: {
      q: 'RXN anahtarı para çekebilir mi?',
      a: 'Hayır. İşlem yapabilir; para çekemez, aktaramaz ve {min} ila {max} gün geçerlidir. Açtığı işlemler yine de marjin kaybettirebilir.',
    },
    wallet: {
      q: 'Bakmak için cüzdan gerekir mi?',
      a: 'Hayır. Tüm piyasalar, grafik ve defter cüzdansız açılır; demo işlemde canlı fiyatlarla {balance} bakiyeniz olur. Cüzdanı yalnızca gerçek işlem yapmak istediğinizde bağlayın.',
    },
    cost: {
      q: 'Maliyeti nedir?',
      a: 'Hyperliquid’in ücreti artı RXN’inki: kripto ve standart piyasalarda {standard}, büyüme modundaki piyasalarda (hisselerin çoğu dahil) {growth}, takip veya kademeli emirlerin sadece maker emirlerinde {algo}, verdiğiniz sadece maker limit emirlerinde {postOnly}. Emir paneli siz imzalamadan önce toplamı gösterir.',
    },
    stocks: {
      q: 'Hisseler gerçek hisse senedi mi?',
      a: 'Hayır. Bunlar fiyatı takip eden sürekli vadeli sözleşmelerdir: sahiplik, temettü veya oy hakkı yoktur.',
    },
    sunday: {
      q: 'Hisseler pazar günü nasıl işlem görür?',
      a: 'Hyperliquid üzerine kurulu borsalardaki hisse vadeli işlemleri 7/24 işlem görür. ABD seans saatleri dışında fiyat kendi emir defterlerinden gelir; bu yüzden hareketler ve spread’ler daha geniş olabilir. Emir paneli ABD seansının ne zaman yeniden açılacağını söyler.',
    },
    guard: {
      q: 'Guard kesin bir çıkış mı?',
      a: 'Hayır. Guard, Hyperliquid’de girişten likidasyona giden yolun {share} noktasında duran bir stop’tur. Hızlı bir piyasada stop daha kötü bir fiyattan gerçekleşebilir.',
    },
    independent: {
      q: 'RXN, Hyperliquid’in bir parçası mı?',
      a: 'Hayır. RXN, Hyperliquid’in açık API’si üzerine kurulmuş bağımsız bir terminaldir. Emirler Hyperliquid’e gider ve orada sonuçlanır.',
    },
  },
  final: {
    closed: 'Piyasa kapalı.\nRXN açık.',
    open: 'Piyasa açık.\nRXN de açık.',
  },
} satisfies Messages['landing'];

export default landing;
