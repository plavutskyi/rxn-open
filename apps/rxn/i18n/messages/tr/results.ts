/**
 * Words of a results card, in Turkish («siz»): what an account — or one of RXN's algorithms in it, or an agent —
 * did over a period, from Hyperliquid's fills and funding, drawn in the browser, posted on X and kept on its own page
 * rxn.gg/s/<id>. `{pct}`, `{usd}`, `{rate}` and `{days}` are figures already written. Honest words only: every fee as
 * charged, no promise of money. No suffix ever hangs on a placeholder. Past results say nothing of the next.
 */
const results = {
  /** What the picture says. Words marked «capitals» are drawn in capitals: written so, with Turkish İ. */
  card: {
    practice: 'Demo işlem · gerçek para yok',
    tagline: 'Tüm piyasalar. Tek terminal.',
    // Across a practice card. Capitals.
    stamp: 'DEMO',
    // Whose results. Capitals.
    scope: '{scope, select, grid {GRID BOTU} twap {TWAP} chase {TAKİP} scale {KADEMELİ EMİR} agent {AJAN} other {HESAP}}',
    // The span. Capitals.
    since: '{day} İTİBARIYLA',
    period: '{period, select, 24h {24 SAAT} 7d {7 GÜN} 30d {30 GÜN} weeks {{weeks, plural, one {SON HAFTA} other {SON # HAFTA}}} other {TÜM ZAMANLAR}}',
    // Under the large figure: what it is. « · » between the parts.
    caption: '{practice, select, yes {Demo · } other {}}{kind, select, usd {Net PnL} account {Hesap değerine göre getiri} balance {Bakiyeye göre getiri} budget {Çalışan bütçeye göre getiri} other {Hacme göre net PnL}} · {funding, select, yes {ücretler ve fonlama sonrası} part {ücretler sonrası, fonlama kısmen dahil} other {ücretler sonrası, fonlama öncesi}}',
    // With dollars shown, the return beside them.
    second: '{pct} {kind, select, account {hesap değerine göre} balance {bakiyeye göre} other {çalışan bütçeye göre}}',
    // The figures (drawn in capitals).
    volume: 'Hacim',
    fees: 'Ücretler',
    feeRate: 'Ücretler / hacim',
    funding: 'Fonlama',
    count: '{unit, select, trades {İşlemler} other {Kapanışlar}}',
    winRate: '{unit, select, trades {Kazançlı işlemler} other {Kazançlı kapanışlar}}',
    drawdown: 'Düşüş · kapanan',
    open: '{n, plural, one {Açık pozisyon} other {# açık pozisyon}}',
    fills: 'Gerçekleşmeler',
    closedOnly: 'Yalnızca kapanan pozisyonlar',
    // The foot: where the figures come from, and the days.
    source: '{kind, select, practice {Demo hesap · canlı fiyatlar} agent {Hyperliquid gerçekleşmelerinin dökümleri} algo {Emirlerinin Hyperliquid gerçekleşmeleri} other {Hyperliquid gerçekleşmeleri ve fonlama}} · {days}',
  },
  /** The words of the post on X: what the period did and what each number is of. */
  post: {
    practice: 'Demo hesap, gerçek para yok.',
    who: '{scope, select, account {RXN hesabım} grid {RXN’deki grid botum} twap {RXN’deki TWAP emirlerim} chase {RXN’deki takip emirlerim} scale {RXN’deki kademeli emirlerim} other {RXN’deki {name} ajanı}}',
    period: '{period, select, 24h {son 24 saat} 7d {son 7 gün} 30d {son 30 gün} weeks {{weeks, plural, one {son hafta} other {son # hafta}}} other {tüm zamanlar}}',
    head: '{who}, {period}: {result} {kind, select, usd {net} account {hesap değerine göre} balance {bakiyeye göre} budget {çalışan bütçeye göre} other {hacme göre net}}, {funding, select, yes {ücretler ve fonlama sonrası} part {ücretler sonrası, fonlama kısmen dahil} other {ücretler sonrası, fonlama öncesi}}.',
    since: '{day} itibarıyla',
    open: '{n, plural, one {Hâlâ açık olan bir pozisyon buna dahil değil.} other {Hâlâ açık olan # pozisyon buna dahil değil.}}',
    past: 'Geçmiş sonuçlar bundan sonrası hakkında hiçbir şey söylemez.',
    volume: '{usd} hacim',
    feesUsd: '{usd} ücret',
    feeRate: 'hacme oranla {rate} ücret',
    count: '{count} {unit, select, trades {işlem} other {kapanış}}{has, select, yes {, {win} kazançlı} other {}}',
  },
  /** The card's own page, rxn.gg/s/<id>, and what X shows of it. */
  link: {
    // The page's title, as X writes it over the card: at most 70 characters. `{period}` is «7 gün».
    title: '{practice, select, yes {Demo · } other {}}{who} · {period} {figure} · RXN',
    who: '{scope, select, account {Hesap} grid {Grid botu} twap {TWAP} chase {Takip} scale {Kademeli} other {Ajan {name}}}',
    periodShort: '{period, select, 24h {24 saat} 7d {7 gün} 30d {30 gün} weeks {{weeks, plural, one {son hafta} other {son # hafta}}} other {tüm zamanlar}}',
    since: '{day} itibarıyla',
    // `{caption}` is the card's caption with its first « · » as a comma.
    description: '{caption}. {where}, {days}. {tagline}',
    where: '{kind, select, practice {Demo hesap, canlı fiyatlar, gerçek para yok} agent {Hyperliquid gerçekleşmelerinin haftalık dökümleri} algo {Kendi emirlerinin Hyperliquid gerçekleşmeleri} other {Hyperliquid gerçekleşmeleri ve fonlama}}',
    // For a reader who cannot see the picture.
    alt: 'RXN sonuç kartı: {practice, select, yes {demo, } other {}}{who}, {period}, {figure} — {caption}.',
    trade: 'Terminali aç',
    agent: 'RXN’de {name} ajanını gör',
    notePractice: 'Bir demo hesap: canlı fiyatlar, gerçek para yok.',
    noteLive: 'Bir trader’ın kendi hesabının gerçekleşmeleri ve fonlamasından RXN’de çizdiği kart.',
    noteAgent: 'Ajanın Hyperliquid’den okunan haftalık dökümlerinden çizildi.',
    noteRest: 'RXN onu paylaşıldığı gibi gösterir. Her ücret, kesildiği gibi içindedir. Geçmiş sonuçlar bundan sonrası hakkında hiçbir şey söylemez.',
    noteRestPractice: 'RXN onu paylaşıldığı gibi gösterir. Ücretler, RXN’in keseceği gibi hesaplanır. Geçmiş sonuçlar bundan sonrası hakkında hiçbir şey söylemez.',
    noteEarn: 'Bu bağlantıyı paylaşan kişi, onunla gelen trader’ların ödediği RXN ücretlerinden pay alabilir.',
  },
  /** «Results» and its window: in the terminal, on Portfolio, on an agent's page, in practice. */
  dialog: {
    open: 'Sonuçlar',
    openLabel: 'Bir dönemdeki sonuçlarınızı paylaşın',
    title: 'Sonuçları paylaş',
    period: 'Dönem',
    // The dialog's switch.
    periodTab: '{period, select, 24h {24s} 7d {7G} 30d {30G} weeks {{weeks}H} other {Tümü}}',
    scope: 'Kapsam',
    scopeTab: '{scope, select, grid {Grid} twap {TWAP} chase {Takip} scale {Kademeli} agent {Ajan} other {Hesap}}',
    reading: 'Gerçekleşmeler ve fonlama Hyperliquid’den okunuyor…',
    failed: 'Hyperliquid yanıt vermedi. Bir dakika sonra tekrar deneyin.',
    retry: 'Tekrar dene',
    empty: 'Bu dönemde gerçekleşme yok.',
    // Behind «i», sentence by sentence; the window joins them with spaces.
    aboutDrawn: 'Tarayıcınızda {kind, select, practice {demo günlüğünüzden} agent {ajanın haftalık dökümlerinden} other {hesabınızın Hyperliquid’deki gerçekleşmeleri ve fonlamasından}} çizilir. X’te paylaş, geniş kartı kendine ait bir bağlantıya, rxn.gg/s/… adresine koyar: RXN’e yalnızca o görsel ve gösterdikleri gider, adresiniz asla.',
    aboutFees: 'Ücretler, gerçekleşmelerin tüm ücretleridir: Hyperliquid’in ve RXN’in ücretleri birlikte, kesildiği gibi.',
    aboutNet: 'Net PnL, dönemin gerçekleşmelerinin kapanmış PnL’inden tüm ücretler düşülerek bulunur{funding, select, yes {; alınan fonlama eklenir, ödenen fonlama düşülür} other {}}. Açık pozisyonlar dahil değildir.',
    aboutAlgo: 'Bir algoritmanın kartı, kendi emirlerinin gerçekleşmelerini sayar. Fonlama tek bir botun emirlerine değil, pozisyonun tamamına ödenir; bu yüzden bölünmez.',
    aboutBase: '{kind, select, account {Dolar gösterilmezse getiri, Hyperliquid’in bildirdiği şekliyle hesabınızın dönem boyunca ortalama değerine göredir.} balance {Dolar gösterilmezse getiri, dönem başındaki demo bakiyesine göredir.} budget {Dolar gösterilmezse getiri, ajanın çalışan ortalama bütçesine göredir.} other {Dolar gösterilmezse sonuç, işlem hacmine göredir.}}',
    aboutRound: 'Her rakam aleyhte yöne yuvarlanır: kazançlar ve hacim aşağı; zararlar, ücretler ve düşüş yukarı.',
    aboutTrades: 'İşlemler, sıfırdan açılıp yeniden sıfıra dönen ve dönem içinde kapanan pozisyonları sayar; okunan gerçekleşmelerden önce açılmış olan dışarıda kalır. Maks. düşüş, birikimli net PnL’in gerçekleşme gerçekleşme en derin düşüşüdür.',
    aboutPartner: 'Bağlantı ortak kodunuzu taşır; onunla gelen trader’lar sizindir.',
    aboutPublic: 'Hyperliquid gerçekleşmeleri hesaplarıyla birlikte yayımlar: tam dolar tutarları adresinizle eşleştirilebilir. Yalnızca adresinizle ilişkilendirilmesinden rahatsız olmayacağınız şeyleri paylaşın.',
    readFrom: 'Hyperliquid son 10.000 gerçekleşmeyi verir: bu kartın başlangıcı {day}.',
    fundingPart: 'Bu dönemin fonlaması yalnızca kısmen okunabildi.',
    tagsSince: 'Grid emirleri ve TWAP’ler en başından ayırt edilir; takip ve kademeli emirler 5 Kasım 2026’dan itibaren.',
  },
};

export default results;
