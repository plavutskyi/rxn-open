/**
 * rxn.gg/docs in Turkish (siz): each chapter is the English one block for block (`lib/docs/docs.test.mjs`), the
 * words from the glossary and as the interface says them: «Alım satımı etkinleştir», «Yatır»,
 * «Çek», «Panik», «Demo işlem», «Kapat», «Tekrar», «Gerçek işleme geç». Nothing here promises a profit.
 */

import type { DocsTranslation } from '../model.ts';

/** rxn.gg/docs in Turkish (siz): each chapter is the English one block for block. */
const docs: DocsTranslation = {
  intro: {
    title: 'Giriş',
    description: 'RXN nedir: kripto, hisse, endeks, altın, petrol ve döviz dahil her Hyperliquid piyasası için profesyonel terminal; paranız kendi hesabınızda kalır.',
    lead: 'RXN her Hyperliquid piyasası için bir terminal: kripto, hisse, altın, döviz; paranız kendi hesabınızda kalır.',
    blocks: [
      {
        steps: [
          { title: 'Cüzdansız bakın', text: 'Her piyasa, grafik ve defter [rxn.gg/trade](/trade) adresinde canlı.' },
          { title: 'Ücretsiz deneyin', text: 'Canlı fiyatlarda {practiceBalance} demo para, aynı emir paneliyle.' },
          { title: 'Kendi hesabınızdan işlem yapın', text: 'Cüzdan bağlayın, USDC yatırın; emirlerinizi RXN gönderir.' },
        ],
      },
      {
        flow: [
          { title: 'Cüzdanınız', text: 'Yatırma ve çekme işlemlerini imzalar. Parayı yalnızca o hareket ettirir.' },
          { title: 'RXN', text: 'Emirlerinizi, işlem yapabilen ama asla para çekemeyen bir anahtarla gönderir.' },
          { title: 'Hyperliquid hesabınız', text: 'Paranızı ve pozisyonlarınızı zincirde tutar.' },
        ],
        caption: 'RXN paranızı asla almaz: para kendi Hyperliquid hesabınızda durur.',
      },
      { h2: 'RXN nedir', id: 'what' },
      { p: 'Grafik, defter, emir paneli ve pozisyonlarınız tek ekranda; üstüne RXN’in Hyperliquid’e kattıkları.' },
      {
        shot: 'desk',
        caption: 'Tek ekranda terminal: grafik, emir defteri, emir paneli ve pozisyonlarınız; burada her rakam griye boyalı.',
        alt: 'Tam genişlikte RXN terminali: bölüm çubuğu, araçlarıyla grafik, emir defteri, Long, Short ve tutarla emir paneli ve grafiğin altında pozisyon tablosu; her rakam gri bir çubuk.',
      },
      {
        more: 'RXN’de neler var',
        body: [
          { p: 'RXN, emirlerinizi kendi emir defteri olan merkeziyetsiz bir borsaya, Hyperliquid’e gönderen bir web sitesi ve uygulamadır — yani bir terminal.' },
          { p: 'Grafiği, defteri, emir panelini ve pozisyonlarınızı tek ekranda görürsünüz; üstelik RXN’in Hyperliquid’in üzerine kattıklarıyla: **Guard** (likidasyondan önce otomatik stop), tıklamadan önce işlemin tam maliyeti, Takip (Chase) ve bir scalping masası, canlı fiyatlarda demo işlem, AGG üzerinden diğer platformların tahminleri, yapay zekâ ajanları, imzaladığınız bütçe içinde botlar ve zincirler arası bir köprü. Bu belgelerin her bölümü kendi durumunu söyler. [Ürün haritası](/docs/map).' },
          {
            ul: [
              '**Terminal** — [rxn.gg/trade](/trade) adresinde grafik, emir defteri, emir paneli, pozisyonlar ve tüm piyasaları tarayan bir piyasa tarayıcısı.',
              '**Piyasalar** — kripto, hisseler, endeksler, halka arz öncesi şirketler, altın ve petrol gibi emtialar ve döviz: Hyperliquid’in kendi vadelilerinden başka ekiplerin onun üzerinde kurduğu piyasalara (HIP-3) kadar, Hyperliquid’in listelediği her piyasa.',
              '**Koruma** — likide edilebilecek her pozisyonda varsayılan olarak açık Guard, her emirden önce maliyet kontrolü, {consentAbove} üstü kaldıraçta bir onay adımı.',
              '**Araçlar** — TWAP, Takip, Kademeli (Scale), iz süren stop’lar, TP/SL merdivenleri, kısayol tuşları ve bir scalping masası. [Araçlar](/docs/tools).',
              '**Otomasyon** — imzaladığınız zarar bütçesi içinde işlem yapan botlar ve bir otopilot. [Otomasyon ve botlar](/docs/automation).',
              '**Tahminler** — Hyperliquid’in sonuç piyasaları (HIP-4) ve AGG üzerinden Polymarket ve diğerleri; {aggViewOnly} yalnızca görüntülenir. [Tahminler](/docs/predictions).',
              '**Ajanlar** — imzaladığınız bütçe içinde hesabınızda işlem yapan yapay zekâ ajanları ve kendi ajanınız için bir MCP sunucusu (erken erişim). [Ajanlar](/docs/agents), [Geliştiriciler için](/docs/developers).',
              '**Para yatırma ve çekme** — her zincirden yatırın, her zincire çekin, [rxn.gg/bridge](/bridge) adresinde takas edin ve köprüleyin. [Hesap ve para](/docs/account).',
              '**Sezon** — puanlar, liderlik tabloları ve referanslar. [Sezon ve referanslar](/docs/season).',
            ],
          },
        ],
      },
      { h2: 'Kimler için', id: 'who' },
      { p: 'Vadeli işlemlerde yeni olanlar, aktif trader’lar ve scalper’lar, bot ve yapay zekâ ajanı geliştirenler için.' },
      {
        more: 'Her biri ne bulur',
        body: [
          {
            ul: [
              '**Vadeli işlemlerde yeni olanlar** — her şeyi canlı fiyatlarda {practiceBalance} demo parayla deneyin; orada 1× kaldıraç ve izole marjinle en fazla koyduğunuz kadarını kaybedebilirsiniz; emir paneli maliyetinizi tıklamadan önce gösterir; likide edilebilecek her pozisyonda Guard varsayılan olarak ilk işlemden itibaren açıktır.',
              '**Aktif trader’lar ve scalper’lar** — defteri Hyperliquid’in kendi tick’inde gösteren bir scalping masası, kısayol tuşları, Takip ve tek tıkla işlem.',
              '**Hisse ve emtia trader’ları** — ABD hisseleri, endeksler, altın ve petrol, kendi borsaları kapalıyken gece ve hafta sonu da işlem görmeye devam eder.',
              '**Geliştiriciler** — kendi botunuz veya yapay zekâ ajanınız için bir MCP sunucusu (erken erişim) ve doldurulmuş emir paneli açan bağlantılar. [Geliştiriciler için](/docs/developers).',
              '**Ortaklar** — getirdiğiniz trader’ların ödediği RXN ücretinin {partnerShare} kadarını ödeyen bir referans bağlantısı; ajan geliştiricilerine ise, ajanları kazansa da kaybetse de, {creatorShare}.',
              '**Ücretler** — RXN’in nasıl kazandığı ve neyin canlı olduğu [Ortaklar için](/docs/partners) bölümünde.',
            ],
          },
        ],
      },
      { h2: 'Hyperliquid üzerine kurulu', id: 'hyperliquid' },
      { p: 'Kendi blokzincirinde çalışan, her emrin ve ücretin herkese açık olduğu bir borsa. RXN onun önündeki ekrandır.' },
      {
        more: 'Diğer platformlar, sonuç piyasaları ve RXN nasıl kazanır',
        body: [
          { p: 'Hyperliquid, tam bir emir defteriyle kendi blokzincirini işleten merkeziyetsiz bir borsadır: her emir, gerçekleşme, ücret ve likidasyon zincirde herkese açıktır. RXN bu borsanın bir ön yüzüdür — kendi defterini işletmez, işlemlerinizin karşı tarafına geçmez ve fiyat belirlemez.' },
          { p: 'Hyperliquid, başka ekiplerin üzerinde piyasa kurmasına izin verir (**HIP-3**) — örneğin trade[XYZ], ABD hisselerini, endeksleri ve emtiaları listeler. RXN bu platformların her birini canlı okur; böylece Hyperliquid yeni bir piyasayı listelediği anda piyasa terminalde görünür. Hyperliquid’in sonuç piyasaları (**HIP-4**) Tahminler sekmesindedir.' },
          { p: 'RXN, Hyperliquid’in kendi **builder ücreti** ile kazanır: RXN üzerinden gönderilen emirlerde küçük bir ücret, RXN’in herkese açık adresine ödenir. Üst sınırını cüzdanınızda bir kez onaylarsınız. Köprülerde, takaslarda ve AGG alımlarında RXN’in ücreti, teklifte gösterilen bir uygulama ücretidir. [Ücretler](/docs/fees).' },
        ],
      },
      { h2: 'Paranız nerede', id: 'money' },
      { p: 'Cüzdan adresinize bağlı **kendi Hyperliquid hesabınızda**. RXN onu asla almaz ve hareket ettiremez.' },
      { note: 'rxn.gg erişilemez olsa bile pozisyonlarınız Hyperliquid’de kalır: app.hyperliquid.xyz adresinde görüp kapatın.', tone: 'info' },
      {
        more: 'Anahtar ve tek istisna',
        body: [
          { p: 'Paranız, cüzdan adresinize ait olan kendi Hyperliquid hesabınızdadır. Tek istisna AGG üzerinden tahminlerdir: o para, aynı cüzdanla açılan AGG hesabınızda durur. [Tahminler](/docs/predictions#agg).', when: '!aggSelf' },
          { p: 'Paran, cüzdan adresine ait kendi Hyperliquid hesabında durur. AGG üzerinden tahminler de bu hesaptan ya da cüzdanından ödenir. Eski bir AGG bakiyesindeki para, işlemi karşıladığı sürece önce harcanır. [Tahminler](/docs/predictions#agg).', when: 'aggSelf' },
          { p: 'İşlem yapmak için RXN’e bir **anahtar** verirsiniz: Hyperliquid bu anahtarın emir vermesine, değiştirmesine ve iptal etmesine izin verir, her çekim veya aktarımı ise reddeder. Anahtar tarayıcınızda mühürlü olarak {keyDays} gün yaşar ve onu istediğiniz an kapatabilirsiniz. [Güvenlik ve riskler](/docs/security#key).' },
        ],
      },
      { h2: 'Yolunuzu bulun', id: 'map' },
      { p: 'RXN’in her özelliği, bugün çalışanlar ve geliştirilenler, [ürün haritasında](/docs/map).' },
      {
        cards: [
          { title: 'Başlarken', text: 'İlk bakıştan ilk işleme.', href: '/docs/start' },
          { title: 'Hesap ve para', text: 'Yatırma, çekme, köprü ve takas.', href: '/docs/account' },
          { title: 'İşlem', text: 'Emirler, kaldıraç, likidasyon ve Guard.', href: '/docs/trading' },
          { title: 'Ücretler', text: 'Her ücret, dolar örnekleriyle.', href: '/docs/fees' },
          { title: 'Güvenlik ve riskler', text: 'RXN’in neler yapabildiği ve asla yapamadığı.', href: '/docs/security' },
          { title: 'SSS ve sözlük', text: 'Kısa yanıtlar ve her terim.', href: '/docs/faq' },
        ],
      },
      { note: 'Kaldıraçla marjininizi hızla, çapraz marjinde daha fazlasını kaybedebilirsiniz. RXN yazılımdır, tavsiye değil.', tone: 'warn' },
    ],
  },

  map: {
    title: 'Ürün haritası',
    description: 'RXN’in her özelliği ve durumu — canlı, erken erişimde, demo işlemde, geliştiriliyor veya planlandı — ve tam açıklamasına bir bağlantı.',
    lead: 'RXN’in bugünü ve yarını: her özellik, durumu ve tam açıklamasına giden bir bağlantıyla.',
    blocks: [
      { note: 'Planlar değişebilir. Burada tarih yok; her durum, bu sayfanın derlendiği siteden okunur.', tone: 'info' },
      { scheme: 'states', labels: ['Şu anda çalışıyor', 'Erken erişim', 'Demo işlemde', 'Geliştiriliyor', 'Planlandı'], caption: 'Bu sitede her durumda kaç özellik olduğu, aşağıdaki haritayla aynı listeden sayılarak.' },
      { h2: 'Şu anda çalışıyor', id: 'live' },
      { p: 'Bugün rxn.gg’de, herkes için.' },
      { map: 'live' },
      { h2: 'Erken erişim', id: 'early' },
      { p: 'İlk kullanıcılara açık; işleyişi hâlâ değişebilir.' },
      { map: 'early' },
      { h2: 'Demo işlemde', id: 'practice' },
      { p: 'Canlı fiyatlarda demo parayla çalışır; gerçek hesapta işlem sonra gelecek.' },
      { map: 'practice' },
      { h2: 'Geliştiriliyor', id: 'building' },
      { p: 'Kodu yazıldı veya yazılıyor, henüz rxn.gg’de yok. Her bölüm nasıl çalışacağını anlatır.' },
      { map: 'building' },
      { h2: 'Planlandı', id: 'planned' },
      { p: 'RXN’in nereye gittiğini görebilmeniz için eksiksiz anlatıldı; çalışma henüz başlamadı.' },
      { map: 'planned' },
    ],
  },

  start: {
    title: 'Başlarken',
    description: 'RXN’de ilk bakıştan ilk işleme: {practiceBalance} ile demo işlem yapın, cüzdan bağlayın, para yatırın, RXN anahtarıyla alım satımı etkinleştirin.',
    lead: 'Her piyasaya cüzdansız bakın, parasız demo işlem yapın; dört adım sizi ilk gerçek işleminize götürür.',
    blocks: [
      {
        steps: [
          { title: 'Demo işlem', text: 'Canlı fiyatlarda {practiceBalance} demo para, aynı kurallarla.' },
          { title: 'Bağlanın ve yatırın', text: 'Herhangi bir tarayıcı cüzdanı; her zincirden Hyperliquid hesabınıza USDC.' },
          { title: 'Alım satımı etkinleştirin', text: 'RXN anahtarını bir kez imzalayın. Guard, likide edilebilecek her pozisyonda varsayılan olarak yerini alır.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'Telefonda terminal, Demo modunda: canlı fiyatlar, cüzdan yok, gerçek para yok.',
        alt: 'Telefonda demo modundaki RXN terminali: piyasa, fiyatı ve grafik.',
      },
      { h2: 'Cüzdansız bakın', id: 'look' },
      { p: '[rxn.gg/trade](/trade) adresini açın: her piyasanın fiyatları, grafikleri, defteri ve piyasa tarayıcısı cüzdansız canlıdır.' },
      {
        more: 'Piyasalar ve görünümler',
        body: [{ p: 'Terminal BTC ile açılır. Aramadan veya **Piyasalar** sekmesinden herhangi bir piyasayı seçin: sekme, her Hyperliquid platformunun her piyasasını bir saatlik ve bir günlük hareket, hacim, açık pozisyon (tüm açık pozisyonların toplam büyüklüğü), fonlama ve en yüksek kaldıraçla listeler. Üç görünüm — **İşlem**, **Scalping** ve **Analiz** — blokları yaptığınız işe göre yerleştirir; blokları taşıyabilir, ekleyebilir ve ayrı pencereye alabilirsiniz.' }],
      },
      { h2: 'Demo işlem', id: 'practice' },
      { p: 'Canlı fiyatlarda, gerçek işlemle aynı kurallarla demo para. [Demo işleme başlayın](/trade?practice=1).' },
      { note: 'Demo işlem Hyperliquid’in kendi vadelilerinde açılır; hisseler, altın ve petrol henüz yok.', tone: 'off' },
      {
        more: 'Gerçekleşmeler, Tekrar ve gerçek işleme geçiş',
        body: [
          { p: 'Gerçekleşmeler Hyperliquid’in kurallarını izler — defter, kayma, ücretler (taker {hlTaker}, maker {hlMaker}, üstüne RXN’in {feeStd} ücreti), saatlik fonlama ve likidasyon. Geri döndüğünüzde pozisyonlar ve emirler bu tarayıcıda durur; siz yokken piyasada olanlar onları da gerçekte nasıl etkileyecekse öyle etkiler.' },
          {
            ul: [
              '**Emir paneli** — Demo işlemin kendi paneli: tutar marj, miktar ya da risk olarak, nasıl dolduğu ve yalnızca azaltma (Demo’da piyasa fiyatından).',
              '**Tekrar** — dünü ×1 ile ×60 arası hızda, canlı hesabın yanında ayrı bir hesapta yeniden oynatın.',
              '**Grid** — grid botu demo işlemde çalışır. [Grid](/docs/tools#grid).',
              '**Gerçek / Demo** — üst çubuktaki anahtar. Demo yalnızca siz seçtiğinizde açılır: anahtarla, bir demo bağlantısıyla ya da ayarlardaki **Demo işlemle başla** ile; sayfayı yenilemek bulunduğunuz modu korur; yeni bir ziyaret Gerçek modda açılır, **Demo işlemle başla** açıksa demoda. Demo hesabınız her durumda kalır.',
            ],
          },
        ],
      },
      { h2: 'Demo işlemde beş adım', id: 'path' },
      { p: 'Vadeli işlemlerde yeni misin? Demo işlemde beş kısa adım seni iki düğmeden bir botun tutabileceği bir plana götürür.' },
      { note: 'Demo yolu bu sitede henüz açılmadı.', tone: 'off', when: '!path' },
      {
        more: 'Beş adım',
        body: [
          {
            ol: [
              '**İlk işlem** — bir tutar seç, sonra **Long** ya da **Short**. Dokunmadan önce bilet en fazla ne kaybedebileceğini ve ne ödeyeceğini gösterir.',
              '**Stop** — pozisyonuna bir stop koy ve kapanacağı fiyatı gör. Guard, bir pozisyonun likide olabileceği her yerde likidasyondan önce zaten bekler.',
              '**Çıkış** — önce yarısını, sonra kalanını kapat. Yarısını kapatmak sonucun bir kısmını sabitler; kalanı açık kalır.',
              '**Plan** — üç satır: neden giriyorsun, nerede yanılıyorsun ve istersen nerede alıyorsun.',
              '**Bot** — Demo işlemde bir bot başlat: tek cümleden bot, planını stop’uyla, varsa take’iyle alır; grid biletten başlar, telefonda Botlar bölümünden. Demo’daki botlar RXN açıkken çalışır. Sonra, hazır olduğunda bir cüzdan bağla.',
            ],
          },
          { p: 'Her adım terminalde ilgili olduğu bölümü ışıklandırır ve sen orada yaptığında tamamlanır. **Geç** bir adımı sonraya bırakır, beşli sıra herhangi bir adımı geri getirir, çarpı ise yolu kalıcı olarak kapatır. Bilgisayarda biletin üstünde bir kart, telefonda grafiğin altında bir paneldir. Cüzdan bağlanmış bir cihazda görünmez. Hepsi deneme parasıyla: cüzdan yok, Hyperliquid’de hiçbir emir yok.' },
          { h3: 'Plan' },
          { p: 'Planın üç satırının yanında 1 saat, 4 saat ve bir günlük trend yönü: fiyatın yaptığı, tahmin değil. Altında, stop tetiklenirse ücretler dahil maliyeti.' },
          {
            ul: [
              'Pozisyonda henüz stop yoksa «nerede yanılıyorum» likidasyondan hemen önceki Guard fiyatıyla başlar ve sen kendi fiyatını yazana kadar onu izler: Guard kayınca yeni fiyat, Guard’ı kapatınca boş alan.',
              'Alanın altındaki satır fiyatın kimin olduğunu söyler. Guard orada, likidasyondan önce, piyasa emriyle kapatır ve sıçrayan bir fiyat onun ötesinde gerçekleşebilir.',
              'Kendi stopunu daha yakına koy: Guard fiyatının ötesindeki, likidasyona daha yakın bir stop kaydedilmez, çünkü fiyat Guard’a daha önce ulaşır.',
              '**Planı kaydet** açık pozisyonuna stop’u koyar, take’i ise yalnızca girdiysen.',
            ],
          },
        ],
      },
      { h2: 'Cüzdan bağlayın', id: 'wallet' },
      { p: 'Rabby, MetaMask, Coinbase Wallet veya herhangi bir tarayıcı cüzdanı. Hyperliquid hesabınız o cüzdanın hesabıdır.' },
      {
        more: 'Telefonda',
        body: [
          { p: 'RXN, tarayıcınızda kendini sayfaya tanıtan EVM cüzdanlarıyla çalışır. Hyperliquid hesabınız o cüzdan adresinin hesabıdır — app.hyperliquid.xyz adresinde gördüğünüz hesabın ta kendisi.' },
          {
            ul: [
              'Telefonda **Cüzdan bağla**, bulunduğunuz sayfayı cüzdan uygulamanızın kendi tarayıcısında açmayı önerir — MetaMask, Coinbase, Trust veya Bitget tek dokunuşla: cüzdanınız oradadır ve bilgisayardaki gibi bağlanır.',
              'Başka bir cüzdan için bağlantıyı oradan kopyalayıp cüzdanın tarayıcısına yapıştırın. Cüzdanınız yalnızca imzalar; anahtarını RXN’e asla vermez.',
            ],
          },
        ],
      },
      { h2: 'Para yatırma', id: 'deposit' },
      { p: 'Hesap menüsünde **Yatır**’ı açın: her zincirden herhangi bir token gönderin, USDC olarak gelir. RXN ücret almaz.' },
      {
        more: 'Yatırma yolları ve geri çekme',
        body: [{ p: 'Hesap menüsünde ya da emir panelinde **Yatır**’ı açın: parası olmayan bir hesap orada dört adım görür — **Bağlayın**, **Para ekleyin**, **Alım satımı etkinleştirin**, **İşlem yapın** — ve bulunduğu adımda **Yatır** düğmesini. Herhangi bir zincirden herhangi bir token gönderin, Hyperliquid hesabınıza USDC olarak gelsin; ya da Arbitrum’dan USDC’yi resmi yoldan köprüleyin. [Para yatırma](/docs/account#deposit). Aynı menüden istediğiniz an çekin — işlemi cüzdanınız imzalar. [Para çekme](/docs/account#withdraw).' }],
      },
      { h2: 'Alım satımı etkinleştirin', id: 'enable' },
      { p: '**Alım satımı etkinleştir**’e basın; işlem yapan ama asla para çekemeyen RXN anahtarını ve ücret üst sınırını imzalayın.' },
      {
        more: 'Neyi imzalarsınız',
        body: [{ p: '{keyDays} gün geçerli **RXN anahtarını** (başka bir süre seçmezseniz {keyDefault} gün) ve bir kez, RXN ücretinin üst sınırını ({builderCeiling}) imzalarsınız. RXN bu sınırdan daha az alır: çoğu emirde {feeStd}. [RXN anahtarı](/docs/security#key).' }, { p: 'Standart bir hesapta düğmenin altındaki sade bir satır **tek bakiye** de önerir: USDC’niz o zaman tüm USDC piyasalarında geçerli olur ve paranız başka yerdeyken hiçbir piyasa $0 göstermez. İsteğe bağlıdır ve ayrı imzalanır: alım satım onsuz da açılır. [Birleşik hesap](/docs/account#unified).', when: 'trading' }],
      },
      { h2: 'İlk işleminiz', id: 'first' },
      { p: 'Tutarı girin, **Long** veya **Short**’a basın. 1× Long pozisyonun likidasyon fiyatı yoktur, bu yüzden otomatik stop konmaz.', when: 'simpleOpens' },
      { p: 'Tutarı girin, **Long** veya **Short**’a basın.', when: '!simpleOpens' },
      {
        more: 'Adım adım ve nasıl kapatılır',
        body: [
          { p: 'Yeni bir cihazda önce [basit emir paneli](/docs/trading#simple) açılır: tek tutar ve iki düğme, 1× kaldıraç ve izole marjinle. Short pozisyonda Guard pozisyonu likidasyondan önce kapatır, ama sıçrayan bir fiyat — açılışta, bir haberle — onu geçebilir. **Gelişmiş** tam emir panelini açar; adım adım:', when: 'simpleOpens' },
          {
            ol: [
              'Bir piyasa seçin ve yönü belirleyin: **Long** (fiyat yükselirse kazanırsınız) veya **Short** (fiyat düşerse kazanırsınız).',
              '**Paranızı** USDC olarak girin — marjin; altında, aynı çerçevede, kaldıracınızla açtığı pozisyon ve coin miktarı. Alanın sonundaki menü bunun yerine **pozisyon büyüklüğünü** ya da **coin** miktarını alır.',
              '**Kaldıracı** emir panelinin başında ayarlayın (siz seçmezseniz {defaultLeverage}; Hyperliquid’de piyasanın üst sınırına kadar, {consentAbove} üstünde tek bir onayla), yanında da **İzole** ya da **Çapraz**’ı seçin.',
              'Düğmenin üstündeki satırı okuyun: likidasyon fiyatı ve toplam ücret; gerisi **Ayrıntılar**’da.',
              'Düğmeye basın: düğme paranızı ve açtığı pozisyonu söyler. Grafikten verilen bir emirde önce bir **onay ekranı** görürsünüz. Pozisyonunuz aşağıda görünür; likide edilebiliyorsa Guard varsayılan olarak yerini alır.',
            ],
            when: 'ticket2',
          },
          {
            ol: [
              'Bir piyasa seçin ve yönü belirleyin: **Long** (fiyat yükselirse kazanırsınız) veya **Short** (fiyat düşerse kazanırsınız).',
              '**Marjini** USDC olarak girin — ortaya koyduğunuz para — ya da coin cinsinden büyüklüğe veya **Risk tutarı**’na geçin: stop’unuzda kaybetmeyi göze aldığınız en yüksek tutar.',
              '**Kaldıracı** ayarlayın (siz seçmezseniz {defaultLeverage}; Hyperliquid’de piyasanın üst sınırına kadar, {consentAbove} üstünde tek bir onayla).',
              'Düğmenin üstündeki satırı okuyun: likidasyon fiyatı, maliyet, stop’ta ne kaybedeceğiniz.',
              'Düğmeye basın. Grafikten verilen bir emirde önce bir **onay ekranı** görürsünüz. Pozisyonunuz aşağıda görünür; likide edilebiliyorsa Guard varsayılan olarak yerini alır.',
            ],
            when: '!ticket2',
          },
          { p: 'Kapatmak için pozisyondaki **Kapat**’a basın (ya da yarısını veya bir kısmını kapatın). **Panik**, tek bir onaydan sonra her pozisyonu kapatır ve her emri iptal eder. [İşlem](/docs/trading).' },
        ],
      },
      { h2: 'Emir panelindeki seçenekler', id: 'switches' },
      { p: 'Long ya da Short ve tutar; **Diğer seçenekler** içinde emir türü ve başta kapalı anahtarlar: TP, SL, başabaş, iz süren, DCA.' },
      {
        more: 'Her seçenek ne yapar',
        body: [
          {
            ul: [
              '**Tutar** — kendi paranız, yani marjin; altında, aynı çerçevede, kaldıracınızla açtığı pozisyon ve coin miktarı. Birim menüsü bunun yerine pozisyon büyüklüğünü ya da coin miktarını alır — işlem aynı kalır — ve seçiminizi bu cihazda hatırlar. %25 · 50 · 75 · 100, kullanılabilir paranızın paylarıdır.',
              '**Tutarın yanındaki «i»** — tutarın kendi paranız olduğunu, pozisyonun da tutar × kaldıraç olduğunu söyler.',
              '**Kâr Al** — bir fiyat ya da girişinizden bir yüzde; en fazla 5 hedef, her biri bu emrin dolduğu miktarın eşit bir kısmını kapatır, emir dolunca diğer çıkışlarınızın yanına konur: sizinkilerin hiçbiri kaldırılmaz. Birden çok hedef Piyasa ya da Limit ile gider; Stop girişi tek bir kâr al taşır.',
              '**Zarar Durdur** — bir fiyat ya da girişinizden bir yüzde; emirle birlikte gider. Fiyatsız açıksa emir siz fiyat girene kadar bekler.',
              '**Stop’u başabaşa taşı** — bu işlemin kârı belirlediğiniz yüzdeye ulaşınca kendi stop’u, girişine artı iki yönün ücretine taşınır; Zarar Durdur gerekir. Onu sayfa taşır: sayfa açıkken çalışır.',
              '**İz süren stop** — Hyperliquid’in kendi emri, emir dolunca bu emrin dolduğu miktara konur; RXN ücreti yok. Diğer altında **İz süren stop**, zaten tuttuğunuz pozisyona bir tane koyar.',
              '**DCA emirleri** — girişinizin aleyhine birer adım arayla 2 ila 10 sadece maker emir, her biri bir öncekinin çarpanınızla çarpımı, Kademeli olarak dizilir. Her biri kendi büyüklüğünde Kâr Al ve stop taşır, stop son emrin ötesindedir; giriş ve tüm DCA emirleri bir şey gitmeden kurallarınız ve serbest teminatınızla kontrol edilir. DCA ile: bir Kâr Al ve bir stop. Gerçekleşmeleri RXN’e {feeAlgo} öder. Stoptaki zarar, en fazla kaybedebileceğiniz tutar, likidasyon fiyatı ve Guard tüm işlem için, her DCA emri gerçekleşmiş olarak hesaplanır.',
              '**Sadece azalt** — emir pozisyonunuzu yalnızca küçültebilir; tutarı pozisyon büyüklüğüdür, dolar ya da coin olarak.',
            ],
          },
          { p: 'Düğmeden önce tek satır: likidasyon fiyatı ve toplam ücret, Hyperliquid’in ve RXN’in; gerisi Ayrıntılar’da; düğme iki rakamı da söyler: paranızı ve pozisyonu. Piyasa ve Limit’in yanındaki Diğer’de Kademeli, TWAP, Takip ve Stop var. Gerçekleşmeyi bekleyen ayar, o emrin kendi gerçekleşmesine konur: işlem daha önce kapanırsa — stopu, kâr alı ya da elinizle — sonra açtığınız pozisyona hiçbir şey konmaz.' },
        ],
      },
      { h2: 'RXN’in TWAP’ı ve takip eden stopu', id: 'own-algos' },
      { p: 'TWAP ve takip eden stop, borsa yerine RXN üzerinde çalışabilir: her parça RXN ücretli sıradan bir emirdir. Bu sekme açık olduğu sürece çalışır.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!ownAlgos' },
      {
        more: 'RXN bunları nasıl yürütür',
        body: [{ p: 'Bilette TWAP ya da takip eden stopta RXN’i seçin. TWAP süresi boyunca parçalara bölünür: her parça hemen gerçekleşir ve defterin ortasından fiyat sınırınızdan daha uzağa gitmez; bir parçanın dolduramadığı kısım sonrakilere geçer, zarar sınırınıza gelindiğinde yürütme durur.' }, { p: 'Takip eden stop, RXN’in en iyi fiyatın arkasından yukarı (kısa pozisyonda aşağı) taşıdığı sıradan bir stoptur: yeni stop, eskisi kaldırılmadan önce konur.' }, { p: 'Her emir RXN’e elle verilen bir emir gibi {feeStd} öder (büyüme modundaki HIP-3 piyasasında {feeGrowth}) ve limitleriniz onu her emir gibi denetler. Sekmeyi kapatırsanız TWAP durur, son stop olduğu yerde kalır. «Borsa» bunları doğrudan Hyperliquid üzerinde, RXN ücreti olmadan yürütür.' }, { p: 'TWAP, bu sekme onu iki dakika yürütemediğinde (bilgisayar uykuya geçtiğinde), RXN işlemleri duraklattığında veya bu tarayıcının herhangi bir sekmesinde Panic’e basıldığında da durur. Yanıtı kaybolan bir emir, başka bir şey gönderilmeden önce kimliğiyle aranır. Ne yaptığı yaklaşık bir buçuk dakika içinde öğrenilemezse çalışma durur ve bunu söyler: dolmuş olabilecek bir parçanın yanına asla yeni bir parça göndermez.' }, { p: 'Her emir Hyperliquid saatine göre bir son kullanma süresi taşır: yolda takılan emir reddedilir, asla geç gerçekleşmez. Parçalar arka plandaki bir sekmede de zamanında gider. Biten bir takip eden stop önce fazladan stopunu kaldırır; kaldıramazsa stopun hâlâ durduğunu söyler.' }],
      },
      { h2: 'RXN nerede çalışır', id: 'apps' },
      { p: 'Bugün her tarayıcıda, web uygulaması olarak ve telefon sürümünde; Windows ve Telegram botu erken erişimde, Android geliştiriliyor.', when: 'monitor' },
      { p: 'Bugün her tarayıcıda, web uygulaması olarak ve telefon sürümünde; Windows erken erişimde, Android ve Telegram botu geliştiriliyor.', when: '!monitor' },
      {
        more: 'Her uygulama ve durumu',
        body: [{ p: 'rxn.gg bilgisayarda veya telefonda her tarayıcıda çalışır ve [rxn.gg/apps](/apps) adresinden web uygulaması olarak yüklenir. Telefon sürümü, Seeker için Android uygulaması, Windows uygulaması ve Telegram botu, her biri durumuyla, [Telefon ve uygulamalar](/docs/apps) bölümünde anlatılır.' }],
      },
      { h2: 'Bugün', id: 'today' },
      { p: 'rxn.gg/today: bugün neye bakmalı ve gününüzün listesi.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!today' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Tek satırda piyasa** — BTC ve hareketi, yükselen piyasaların payı ve en uç fonlama ile onu ödeyen taraf. Piyasaların çoğu yükselirken BTC düşmüyorsa (ya da tersi), piyasanın tek bir yönü vardır; değilse ortak bir yön olmadığını söyler — bugün seçici olun.',
              '**Olaylar** — bugünün ve yarının ABD enflasyonu, istihdam ve Fed açıklamaları, ham petrol raporları ve şirket bilançoları, kendi takviminizdeki güne göre: takvimde saat varsa saat, yoksa ABD piyasası açılmadan önce, kapandıktan sonra ya da yalnızca gün.',
              '**Bugün göz atmaya değer** — kripto, hisseler, endeksler ve emtialardan üç ila beş piyasa, tarayıcının aktivite puanına göre sıralanır (hacim, hareket, fonlama, açık pozisyon, seviyeler); piyasanın bugün kendi olayı varsa birkaç puan eklenir ve hareketli bir hisse, endeks ya da emtia için en fazla iki yer ayrılır.',
              '**Neden ve nerede bozulur** — tek bir sade neden, son 24 saati bir çizgi olarak ve bu durumun nerede sona erdiği: bir seviyenin uzak kenarının ötesi ya da büyük bir hareketten sonra son dört saatin en düşüğünün (en yükseğinin) ötesi — asla piyasanın olağan dalgalanmasından daha yakın değil. Yönü olmayan bir neden dört saatlik aralığı gösterir.',
              'Alım ya da satım sinyali değildir: **Ayrıntılar** arkasındaki rakamları gösterir.',
              '**Okuma sabit kalır** — piyasalar yüklendiğinde bir kez alınır; fiyatlar, nedenler ve grafikler canlı kalır, piyasalar ise siz **Yeniden oku** düğmesine basana dek yerinde durur.',
              '**Bugünün listesi** — bir ila üç piyasa, bu cihazda saklanır: terminalde ve masada ★ ile sabitlenir, grafikten tek dokunuş uzaktadır.',
              '**Bugünkü kurallarım** — işlem başına riskiniz, günlük zarar sınırınız ve «Yalnızca planla», Kurallarım’da ayarladığınız gibi; **Düzenle** aynı ekranı açar. Burada yeni hiçbir şey zorunlu kılınmaz.',
              '**Ücretsiz** — abonelik yok; veriler Hyperliquid’in kendi verileridir.',
            ],
          },
        ],
      },
    ],
  },

  account: {
    title: 'Hesap ve para',
    description: 'Herhangi bir zincirden veya Arbitrum’dan yatırma, her zincire çekme, birleşik Hyperliquid hesabı ve rxn.gg/bridge’de ücretleriyle takas ve köprü.',
    lead: 'Hesabınız kendi Hyperliquid hesabınızdır: RXN onu doldurup boşaltmanıza yardım eder, parayı yolda asla tutmaz.',
    blocks: [
      {
        steps: [
          { title: 'Yatırın', text: 'Her zincirden her token USDC olarak gelir. RXN ücret almaz.' },
          { title: 'İşlem yapın', text: 'Bu USDC marjininizdir. Emir paneli ne kadarının serbest olduğunu gösterir.' },
          { title: 'Çekin', text: 'Her zincire, istediğiniz an. RXN anahtarı değil, cüzdanınız imzalar.' },
        ],
      },
      {
        flow: [
          { title: 'Her zincir, her token', text: 'Solana, Ethereum, Base, Arbitrum ve daha birçoğu.' },
          { title: 'Relay veya Arbitrum', text: 'İmzalamadan önce tamamını gördüğünüz bir rota.' },
          { title: 'Hyperliquid hesabınız', text: 'Marjin olarak hazır USDC.' },
        ],
        caption: 'Baştan sona bir yatırma. Çekim aynı yoldan geri döner ve onu cüzdanınız imzalar.',
      },
      { h2: 'Hyperliquid hesabınız', id: 'hl-account' },
      { p: 'Her cüzdanın Hyperliquid’de tek bir hesabı vardır; içindeki USDC marjininizdir. Hepsi [rxn.gg/portfolio](/portfolio) adresinde.' },
      {
        more: 'Diğer platformlardaki bakiyeler',
        body: [{ p: 'Birleşik bir hesapta (yeni hesapların çoğu) aynı USDC, trade[XYZ] gibi USDC ile mutabakat yapan HIP-3 platformlarının da marjinidir. Standart bir hesapta her platform kendi USDC bakiyesini tutar: emir paneli nerede ne kadar olduğunu gösterir ve tek imzayla aktarır. Başka bir tokenla mutabakat yapan bir platform o tokenı gerektirir. Terminal bakiyenizi, ne kadarının serbest olduğunu ve ne kadarının marjin olarak tutulduğunu hesap menüsünde ve [rxn.gg/portfolio](/portfolio) adresinde gösterir — her bakiye, pozisyon, emir, işlem, fonlama ödemesi, yatırma ve çekme, doğrudan Hyperliquid’den okunur.' }],
      },
      { h2: 'Birleşik hesap', id: 'unified' },
      { p: 'Yeni hesapların çoğu birleşiktir: her token için tek bakiye; “spot” ile “vadeli” arasında taşınacak bir şey yok.' },
      {
        more: 'Marjin nasıl hesaplanır',
        body: [{ p: '**Birleşik** bir hesapta her token için tek bir spot bakiye vardır ve içindeki USDC, Hyperliquid’in vadelileri ve USDC ile mutabakat yapan HIP-3 platformları için marjindir. Serbest olan, bakiyeden açık pozisyonların ve emirlerin tuttuğu kısım düşüldükten sonra kalandır. RXN hesabınızın hangi modda olduğunu okur ve marjini Hyperliquid’in hesapladığı gibi hesaplar.' }],
      },
      {
        more: 'Standart bir hesapta',
        when: 'trading',
        body: [
          { p: 'Bir piyasanın kendi bakiyesi boşsa ve USDC’niz başka bir yerdeyse, emir paneli nerede ne kadar olduğunu gösterir ve parayı tek imzayla getirir. Bu tüm piyasalarda geçerlidir: hisseler, endeksler, altın ve Hyperliquid’in kendi vadelileri.' },
          { ul: ['**Tek bakiye** tüm hesabı birleşik hesaba geçirir, böylece bir daha aktaracak bir şey kalmaz. Hyperliquid bunu çoğu kişiye önerir ve günde {unifiedActions} işlemle sınırlar; yüksek hacimli botlar için standartta kalın. RXN bunu kendi builder adresine asla önermez: Hyperliquid builder ücretlerini yalnızca standartta öder.', '**Aktar**, ana hesabınızdan, spottan ya da başka bir platformdan o piyasaya istediğiniz tutarı veya tamamını gönderir. Başka hiçbir şey değişmez ve RXN komisyon almaz.'] },
          { p: 'İkisini de yalnızca siz bastığınızda cüzdanınız imzalar. RXN anahtarı ikisini de imzalamaz.' },
        ],
      },
      { h2: 'Para yatırma', id: 'deposit' },
      { p: 'Hesap menüsünde **Yatır**’ı açın: herhangi bir ağdan herhangi bir token ya da resmi yoldan Arbitrum’dan USDC.' },
      { note: 'Arbitrum’daki Hyperliquid köprüsüne {arbitrumMin} altında gönderilen tutar kaybolur: Hyperliquid onu yatırmaz.', tone: 'warn' },
      { note: 'Relay üzerinden her zincirden yatırma bu sitede açık değil.', tone: 'off', when: '!bridge' },
      {
        more: 'İki yol, süreleri ve ücretleri',
        body: [
          { scheme: 'money', labels: ['Arbitrum’daki cüzdanınız', 'Hyperliquid hesabınız', 'Yatırma · {arbitrumMin}+ · ~1 dk', 'Çekme · {hlWithdrawFee} ücret · ~5 dk'], caption: 'İki yönde de resmî yol: her birini cüzdanınız imzalar, çekme ücreti Hyperliquid’indir ve RXN hiçbir şey almaz.' },
          { p: 'Cüzdan bağlıyken **Yatır** tek bir kartla açılır. Para zaten Hyperliquid hesabınızdaysa **Burada işlem yap** alım satımı etkinleştirir, yatırma gerekmez. Para cüzdanınızdaysa RXN Arbitrum, Base, Ethereum, Solana ve hizmet verdiği diğer ağları okur, en ucuz bakiyeyi fiyatlar (önce USDC) ve **$100 taşı ve işlem yap** önerir; maliyet, en az ne geleceği, süre ve imza sayısı basmadan önce görünür. Alım satım aynı akışta etkinleşir ve emir fişi gelen parayla açılır. Diğer tüm yollar **Diğer yollar** altındadır.', when: 'bridge' },
          {
            when: 'bridge',
            table: {
              head: ['Yol', 'Nereden', 'Ne gelir', 'Süre', 'Ücretler'],
              rows: [
                ['**Herhangi bir ağ** (Relay)', 'Relay’in hizmet verdiği herhangi bir zincirdeki herhangi bir token — Solana, Ethereum, Base, Arbitrum, Robinhood Chain ve daha birçoğu', 'Hyperliquid hesabınıza USDC', 'Genellikle birkaç saniye ile birkaç dakika arası', 'RXN 0. Relay ücreti ve ağ ücreti imzalamadan önce gösterilir'],
                ['**Arbitrum · resmi**', 'Arbitrum’da USDC', 'Hyperliquid hesabınıza USDC', 'Yaklaşık bir dakika', 'RXN 0. ETH cinsinden Arbitrum gas ücreti. En az {arbitrumMin}'],
              ],
            },
          },
          { p: '**Herhangi bir ağ** ile zinciri ve tokenı seçer, tutarı girer ve bir kez imzalarsınız (token önce bir onay gerektiriyorsa iki kez). Bir çözücü (solver) USDC’yi hesabınıza öder; emir gerçekleşmezse para geldiği zincirde iade edilir. Yeni bir Hyperliquid hesabına ilk yatırma, Hyperliquid’in kendi tek seferlik $1 aktivasyon ücretini içerir.', when: 'bridge' },
          { p: 'Pencere, Arbitrum’daki Hyperliquid köprüsüne {arbitrumMin} altında göndermenize izin vermez.' },
        ],
      },
      {
        more: 'Borsadan ve BTC gibi coin’lerden',
        body: [
          { p: 'Bir borsadan, USDC’yi önce Arbitrum’daki (veya başka bir zincirdeki) cüzdan adresinize çekin, sonra yukarıdaki gibi yatırın. Bir borsadan asla doğrudan Hyperliquid’in köprü sözleşmesine göndermeyin: Hyperliquid gönderene yatırır ve gönderen borsa olur.' },
          { p: 'Yerel BTC, ETH, SOL ve diğer coin’ler, Hyperliquid’in varlık katmanı **Unit** üzerinden de spotta UBTC, UETH, USOL olarak gelebilir. RXN bu yolu kodunda tutar ama size doğrudan USDC — yani marjin — veren yukarıdaki iki yolu gösterir.' },
        ],
      },
      { h2: 'E-posta ve kart', id: 'email-card' },
      { p: 'Cüzdanınız yok mu? **E-posta ile devam et** size ait bir cüzdan açar, **Kartla öde** ise ona USDC satın alır.' },
      { note: 'E-posta ile giriş ve kartla ödeme bu sitede açık değil.', tone: 'off', when: '!privy' },
      {
        more: 'Nasıl çalışır ve ne kadar tutar',
        body: [
          {
            ul: [
              '**Giriş** — e-postanızı ve gelen altı haneyi yazın ya da Google’ı kullanın. İlk seferde sizin için bir cüzdan oluşturulur ve hep aynı kalır. Android için RXN’de yalnızca e-posta sunulur.',
              '**Cüzdan sizin** — anahtarını mühürlü olarak Privy saklar, RXN değil. Kendi penceresi yoktur; bu yüzden yalnızca az önce bastığınız şey sessizce imzalanır: RXN’in işlem anahtarı, RXN’in ücreti ve kartın aktarımı. Geri kalan her şey önce RXN’in kendi penceresinde tutar ve alıcıyla gösterilir. Hesaptaki **Anahtarı dışa aktar** anahtarı gösterir; onunla cüzdan MetaMask veya Rabby’de açılır.',
              '**İkinci bir adım** — cüzdanı e-postanız açar; yani gelen kutunuzu okuyabilen biri de açabilir. Para hesaptan çıkmadan, bir tarayıcıda işlem açılmadan ve anahtar gösterilmeden önce RXN bir kimlik doğrulama uygulamasından kod ister.',
              'RXN onu ilk girişinizden hemen sonra eklemenizi ister; ekleyene kadar cüzdana para girmez, hesaptan para çıkmaz ve anahtar gösterilmez. Çekimler sizin yazdığınız adrese gider.',
              '**Kartla ödeme** — bir tutar seçin, MoonPay penceresi açılır: kendi ücretini gösterir ve kartı alır. İlk ödemede MoonPay kimliğinizi doğrular. USDC, Arbitrum’daki cüzdanınıza dakikalar içinde ulaşır. Meld de sunuluyorsa, dolar veya euro ile ödemek için tutarın üstünden onu seçin: penceresi aynı şekilde çalışır.',
              '**Hesabınıza, gas yok** — USDC geldiğinde, üzerinde tutar yazan tek düğme onu taşır: tek imza, ve saniyeler içinde Hyperliquid hesabınızdadır. Hiçbir şey kendiliğinden taşınmaz. Maliyet ödemeden önce ekrandadır: yaklaşık bir sent, ilk seferde ise yaklaşık $1,20 — Hyperliquid’in yeni hesap için aldığı $1 buna dahildir. RXN ücret almaz. Kartla ödeme, RXN’in sunulmadığı yerlerde gizlenir; hangi kartlara ve ülkelere hizmet verileceğine MoonPay karar verir.',
            ],
          },
        ],
      },
      { h2: 'Para çekme', id: 'withdraw' },
      { p: 'Yatır’ın yanındaki **Çek**’i açın. İşlemi cüzdanınız imzalar; RXN bir çekimi durduramaz veya bekletemez.' },
      {
        more: 'İki yol, süreleri ve ücretleri',
        body: [
          { p: 'Pencere şu an ne kadar çekebileceğinizi gösterir: açık pozisyonların ve emirlerin marjin olarak tuttuğu kısım hesapta kalır. İki sekme var:', when: 'withdraw' },
          {
            when: 'withdraw',
            table: {
              head: ['Yol', 'Nereye', 'Süre', 'Ücretler'],
              rows: [
                ['**Herhangi bir ağ** (Relay)', 'Relay’in hizmet verdiği herhangi bir zincir ve token, kendi cüzdanınıza veya başka bir adrese', 'Genellikle birkaç saniye ile birkaç dakika arası', 'USDC başka bir zincirde USDC olarak giderse RXN {bridgeBridge}, token değişirse {bridgeSwap}. Relay ve ağ ücretleri imzalamadan önce gösterilir'],
                ['**Arbitrum · resmi**', 'Arbitrum’da USDC, aynı cüzdana', 'Yaklaşık 5 dakika', 'Hyperliquid {hlWithdrawFee}. RXN 0'],
              ],
            },
          },
          { p: 'Çekimi cüzdanınız kendisi imzalar — RXN anahtarı imzalayamaz. Tutar serbest olandan fazlaysa pencere ne kadarının serbest olduğunu ve bir pozisyonu kapatmanın veya küçültmenin daha fazlasını serbest bırakacağını söyler.', when: 'withdraw' },
          { note: 'Birleşik hesapta Relay spot USDC’yi ayrı bir varlık olarak görür; bu yüzden USDC’den USDC’ye bir çekim takas oranından fiyatlanabilir. Teklif, imzalamadan önce RXN ücretini belirtir.', tone: 'info', when: 'withdraw' },
          { p: 'Aynı cüzdanla app.hyperliquid.xyz adresinden de her zaman çekim yapabilirsiniz.' },
        ],
      },
      { h2: 'Köprü ve takas', id: 'bridge' },
      { p: '[rxn.gg/bridge](/bridge) tokenları zincirler arasında ve Hyperliquid’e taşır; her ücret imzalamadan önce görünür.', when: 'bridge' },
      { note: 'rxn.gg/bridge bu sitede açık değil.', tone: 'off', when: '!bridge' },
      {
        when: 'bridge',
        more: 'Rotalar ve her birinde RXN ücreti',
        body: [
          { p: 'Tek zincirde takas, zincirler arasında köprü, Hyperliquid hesabınıza yatırma veya hesaptan çekme; Relay’in rotalarıyla, RXN’in kendi penceresinde.' },
          {
            table: {
              head: ['Rota', 'Örnek', 'RXN ücreti', '{exBridgeSize} için'],
              rows: [
                ['Hyperliquid’e yatırma', 'Herhangi bir token → hesabınızda USDC', '0', '$0'],
                ['Köprü — aynı token başka bir zincire', 'Base’de USDC → Arbitrum’da USDC', '{bridgeBridge}', '{exBridgeBridge}'],
                ['Takas — token değişir', 'Base’de ETH → USDC; SOL → ETH', '{bridgeSwap}', '{exBridgeSwap}'],
              ],
            },
          },
          { p: 'Relay’in kendi ücreti, ağ ücretleri, diğer zincirdeki gas, fiyat etkisi, toplam maliyet ve alacağınız en az tutar imzalamadan önce satır satır gösterilir. Önce ana zincirler — Solana, Robinhood Chain, Hyperliquid, Ethereum, Base, Arbitrum — gelir, Relay’in hizmet verdiği diğer her zincir aramayla bulunur. **Transferleriniz**, cüzdanınızın Relay’de verdiği her emri listeler, burada ya da başka yerde: tamamlanan, süren, başarısız olan veya iade edilen.' },
        ],
      },
      {
        more: 'İmzalamadan önce RXN neyi kontrol eder',
        body: [
          { p: 'RXN, Relay’in sözüne hiçbir şeyi bırakmaz. Bir adım cüzdanınıza ulaşmadan önce RXN onu çözümler ve herhangi bir adım okuyamadığı bir şey yapıyorsa rotanın tamamını reddeder:' },
          {
            ul: [
              'yalnızca tutar kadar ve yalnızca bir sonraki sözleşmeye verilen onay;',
              'Relay’in depository sözleşmesine tam tutarda, yatıran olarak sizin göründüğünüz bir yatırma;',
              'bayt bayt yeniden kurulan bir takas: Relay’in ücreti kendi tavanı içinde, takas sözleşmesi 0x’in kendi kaydından, alacağınız en az tutar gösterilenden az değil, çıktı size;',
              'Solana’da yalnızca Relay’in programı veya Jupiter, tek yetkili siz, gizli platform ücreti yok, çıktı kendi hesabınıza, öncelik ücreti 0,005 SOL içinde;',
              'Hyperliquid’den, Relay’in depository sözleşmesine tam tutar;',
              'sağlama toplamıyla (checksum) kontrol edilen bir Bitcoin adresi; Relay’in sözleşmeleri RXN’in kodunda sabittir, asla Relay’in yanıtından alınmaz;',
              '%30’u aşan fiyat etkisi veya Relay’in geleceğini söylediği tutarın %90’ının altında bir taban — reddedilir.',
            ],
          },
          { p: 'Sınırlar: 0x’in rotası olmayan zincirde takas yok (HyperEVM’de köprü ve yatırma var, takas yok); Bitcoin yalnızca hedef olarak; Tron, TON ve XRP desteklenmez.' },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'Elysium, Hyperliquid hesabınız ve diğer zincirler arasında HYPE ve USDC, [rxn.gg/bridge](/bridge) üzerinde, Relay ile.', when: 'bridgeElysium' },
      { note: 'rxn.gg/bridge’de Elysium yapım aşamasında ve bu sitede açık değil.', tone: 'off', when: '!bridgeElysium' },
      { note: 'Elysium’dan çıkarken imzadan önce iki fiyat görürsünüz: Relay ile hızlı rota ve Elysium’un kendi köprüsü.', tone: 'warn', when: 'bridgeElysium' },
      {
        more: 'Elysium nedir, nasıl çıkılır ve RXN ücreti',
        body: [
          { p: 'Elysium, Kinetiq’in Hyperliquid üzerindeki L2’sidir: zincir 99901, gas’ı HYPE. Vulcan Forged’un 1339 numaralı zinciri de Elysium adını taşır; o başka bir zincirdir.' },
          { p: 'Elysium’dan çıkmanın iki yolu var ve teklif ikisini de imzalamadan önce gösterir. Hızlı olan Relay’in rotasıdır: bir çözücü size diğer zincirde hemen öder ve bunun için kendi fiyatını alır — teklifin kendi rakamı; {elysiumExitWarn} üstündeyse sarı bir satırla. Elysium’dan çıkan ya da Elysium’a giden ve size {elysiumMaxLoss} oranından fazlasına mal olacak bir rota sunulmaz. Elysium’un kendi köprüsü yaklaşık {elysiumExitDays} gün sürer ve hız için ücret almaz; RXN onu sizin yerinize göndermez.' },
          { p: 'RXN ücreti köprününkiyle aynıdır: Hyperliquid hesabınıza 0, HYPE veya USDC başka bir zincirde aynı tokene giderken {bridgeBridge}, token değişirken {bridgeSwap}. Elysium’daki bir takas yalnızca 0x üzerinden geçer, sözleşmesi oradaki 0x’in kendi kaydından okunur; her adım, her zincirde olduğu gibi imzalamadan önce kontrol edilir.' },
        ],
      },
      { h2: 'Kazan', id: 'earn' },
      { p: '[rxn.gg/earn](/earn): Hyperliquid havuzları — HLP, HYPE staking, trader vault’ları — her biri getirisi, kilidi ve riskiyle.', when: 'earn' },
      { note: 'rxn.gg/earn bu sitede henüz açılmadı.', tone: 'off', when: '!earn' },
      { note: 'Yatırma ve staking, testnet’teki bir denetimden sonra RXN’de açılır. O zamana kadar her havuzun düğmesi onu Hyperliquid’de açar.', tone: 'warn', when: 'earn' },
      {
        more: 'Havuzlar, kilitleri ve rakamların nasıl hesaplandığı',
        body: [
          {
            ul: [
              '**HLP** — Hyperliquid’in kendi vault’u: piyasa yapar ve tasfiyeleri devralır. Rakamı, son 30 gününün olduğu gibi hâlidir; yanında aynı hızın bir yıllık karşılığı durur. Son yatırmanızdan 4 gün sonra çekebilirsiniz. Risk: Orta.',
              '**HYPE staking** — HYPE cinsinden ödüller için bir doğrulayıcıyı destekleyin; oran, toplam stake’ten Hyperliquid’in belirlediği orandır, doğrulayıcının komisyonu düşülür. Stake’iniz HYPE olarak kalır, bu yüzden dolar değeri HYPE fiyatıyla hareket eder; çıkış doğrulayıcıdan 1 gün ve kuyrukta 7 gün sürer, aynı anda en fazla 5 çekim bekleyebilir. Risk: Orta.',
              '**Trader vault’ları** — en büyükler arasında en az bir aylık tüm açık vault’lar, büyükten küçüğe; zarar, kâr kadar açık gösterilir: her birinin bir yatırımcı için son 30 günü, liderin kârdaki %10’u zaten düşülmüş, asla yıla çevrilmemiş. Son yatırmanızdan 1 gün sonra çekebilirsiniz. Risk: Yüksek.',
              '**Vault başına bir kilit** — her yeni yatırma o vault’taki tüm tutarı yeniden kilitler.',
            ],
          },
          { p: 'Yatırdıklarınız, kazandıkları ve şimdi çekebilecekleriniz, bağlı adres için Hyperliquid’in herkese açık verilerinden okunur; hiçbir şey imzalanmaz. Geçmiş sonuçlardır, söz değildir: bir havuz para kaybedebilir.' },
        ],
      },
    ],
  },

  trading: {
    title: 'İşlem',
    description: 'RXN’de emirler, basit emir paneli, piyasanın üst sınırına kadar kaldıraç, marjin, likidasyon, Guard, fonlama, işlem saatleri ve hafta sonları.',
    lead: 'Her Hyperliquid piyasası için tek emir paneli: maliyeti, likidasyon fiyatını ve riski önceden gösterir.',
    blocks: [
      {
        steps: [
          { title: 'Piyasayı ve yönü seçin', text: 'Fiyat yükselirse **Long**, düşerse **Short** kazanır.' },
          { title: 'Tutarı yazın', text: 'Kendi paranız; açtığı pozisyon altında görünür. Kaldıraç {defaultLeverage} ile başlar.' },
          { title: 'Satırı okuyun, sonra gönderin', text: 'Düğmenin üstünde likidasyon fiyatı ve ücret; gerisi **Ayrıntılar**’da.' },
        ],
      },
      {
        shot: 'ticket2',
        caption: 'BTC için emir paneli: Long ya da Short, paranız ve düğmenin üstündeki satır.',
        alt: 'BTC için RXN emir paneli: 5× izole marjin ve Guard anahtarı, Long ve Short, bir saatlik, dört saatlik ve günlük trend, yazılmış 250 $ kendi paranız ve altında, aynı çerçevede, 5× ile açtığı pozisyon ve coin miktarı, %25’ten %100’e hızlı paylar, Diğer seçenekler, likidasyon fiyatı ve RXN payı dahil ücretin satırı ve paranızla pozisyonu söyleyen Long düğmesi.',
      },
      { h2: 'Saatler ve hafta sonları', id: 'hours' },
      { p: 'Her piyasa günün her saati işlem görür, ABD hisseleri de: New York kapalıyken bile fiyatları hareket etmeye devam eder.' },
      { note: 'Açılışta bir hissenin fiyatı stop’unuzun ötesine sıçrayabilir. Bu durumda stop sonraki fiyattan gerçekleşir.', tone: 'warn' },
      {
        more: 'Borsa saatleri ve olay takvimi',
        body: [
          { p: 'Hyperliquid’de vadeli işlemler her gün, günün her saati işlem görür — New York Borsası kapalıyken ABD hisseleri ve endeksleri de (borsa hafta içi New York saatiyle 09:30–16:00 arası açıktır). Terminal NYSE’nin açık olup olmadığını, tatillerini ve erken kapanışlarını gösterir.' },
          { p: 'Emir panelinin yanındaki **takvim**, kripto dışındaki piyasaları hareket ettiren olayları listeler: şirket bilançoları, New York saatiyle 08:30’da ABD enflasyonu (TÜFE) ve istihdam raporları, 14:00’te Fed kararları. Bir olaydan önce emir paneli sizi uyarır ve daha düşük kaldıraç önerir: bilanço boyunca {eventEarnings}, makro rapor boyunca {eventMacro}, kapalı seans boyunca {eventClosed}. Bu bir öneridir, tahmin değil.' },
        ],
      },
      { h2: 'Emirler', id: 'orders' },
      { p: '**Piyasa** hemen gerçekleşir, **Limit** fiyatınızda bekler, **Stop** fiyat tetik seviyenize ulaşınca devreye girer.' },
      {
        more: 'Tüm emir türleri ve büyüklüğü belirlemenin üç yolu',
        body: [
          {
            table: {
              head: ['Emir', 'Ne yapar'],
              rows: [
                ['Piyasa', 'Defterdeki en iyi fiyatlardan, orta fiyatın {marketSlippage} içinde hemen gerçekleşir; orada gerçekleşemeyen kısım iptal edilir.'],
                ['Limit', 'Fiyatınızda bekler. **GTC** — gerçekleşene veya iptal edilene kadar; **IOC** — şu an gerçekleşebileni alır, kalanını iptal eder; **Post-only** (sadece maker) — yalnızca defterde bekler, asla likidite almaz (kendiniz verdiğinizde RXN’e hiçbir şey ödemez).'],
                ['Stop', 'Fiyat tetik seviyenize ulaştığında piyasa (veya limit) emrine dönüşür.'],
                ['TP / SL', 'Emre eklenen Kâr Al ve Zarar Durdur, açılan kısım için. Piyasada açık bir pozisyon varken bilet, pozisyonun kendi TP/SL’sini de koyar — tamamına ya da parça parça, yeni emir olmadan.'],
                ['Sadece azalt', 'Pozisyonunuzu yalnızca küçültebilir; asla yeni pozisyon açamaz veya yönünü çeviremez.'],
              ],
            },
          },
          { p: 'Piyasa ve Limit’in yanındaki **Diğer**’de Kademeli, TWAP, Takip, Stop ve pozisyonunuz için bir iz süren stop var. [Araçlar](/docs/tools).', when: 'ticket2' },
          { p: '**Gelişmiş** içinde Takip (Chase), Kademeli (Scale), iz süren stop ve TWAP var. [Araçlar](/docs/tools).', when: '!ticket2' },
          { p: 'Bir emri üç şekilde boyutlandırabilirsiniz: **Marjin** (ücretler dahil ortaya koyduğunuz USDC), **Büyüklük** (coin cinsinden) veya **Risk tutarı** (Zarar Durdur’unuz kendi fiyatından gerçekleşirse kaybedeceğiniz tutar — büyüklüğü emir paneli hesaplar; stop’u aşan bir fiyat boşluğu daha pahalıya mal olabilir). Hyperliquid’de en küçük emir {minOrder}.', when: '!ticket2' },
          { p: 'Tutarı alanın sonundaki menüden üç şekilde girersiniz: **Param** (marjin, ortaya koyduğunuz USDC), **Pozisyon büyüklüğü** (paranız × kaldıraç) ya da **Coin**. %25 · 50 · 75 · 100, kullanılabilir paranızın paylarıdır. **Risk tutarı** ile boyutlandırma Demo işlemin emir panelinde kalır. Hyperliquid’de en küçük emir {minOrder}.', when: 'ticket2' },
          { p: 'Birkaç platformda işlem gören bir piyasada, tutarın altındaki bir satır bu büyüklükle girişin en ucuz nerede olduğunu söyler, karşılaştırma yanında. [En iyi platform](/docs/markets#venue).', when: 'venueLine' },
        ],
      },
      { h2: 'Basit emir paneli', id: 'simple' },
      { p: 'Tutar için tek alan ve iki düğme: “$50’lık NVDA al”, 1× kaldıraç ve izole marjinle.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Bu sitede gerçek para [yeni emir panelinde](/docs/start#switches) işlem görür; basit emir paneli Demo işlemde açılır.', when: 'simpleDemo' },
          { note: 'Basit emir paneli bu sitede açık değil.', tone: 'off', when: '!simple' },
          { p: 'İlk işlem için tam emir paneli fazla şey sorar. Basit emir paneli tek bir alan — ne kadar koyduğunuz — ve iki düğme bırakır: **Al** ve **Sat** (kriptoda **Long** ve **Short**); bilgisayardaki terminalde de telefonda da.' },
          {
            ul: [
              '**Düğmenin altında üç satır** — ne kadar kaybedebileceğiniz, ne kadar ücret ödeyeceğiniz ve piyasanın asıl borsasının kapalı olup olmadığı.',
              '**Temkinli varsayılanlar** — 1× kaldıraç, izole marjin, olağan kayma sınırı içinde bir piyasa emri: en fazla koyduğunuz kadarını, açılış ücretiyle birlikte kaybedersiniz.',
              '**Guard yalnızca likidasyon olan yerde** — 1× alış pozisyonunun likidasyon fiyatı yoktur, bu yüzden otomatik stop konmaz. Satış pozisyonunun vardır, giriş fiyatının yaklaşık iki katında. Satış pozisyonunda Guard pozisyonu likidasyondan önce kapatır, ama sıçrayan bir fiyat — açılışta, bir haberle — onu geçebilir. Bu piyasada Guard’ı kapattıysanız **Aç** bir dokunuş uzakta.',
              '**Profesyonel alanlar bir dokunuş uzakta** — emir türü, kaldıraç, TP/SL ve coin cinsinden büyüklük tam emir panelini açar; rakamlar ikisinde de aynıdır.',
              '**Kimin için** — vadeli işlemlerde yeni olanlar ve bir hisseyi aracı kurum uygulamasındaki gibi 1× ile almak isteyen herkes.',
              '**Cüzdansız telefon** — iki butonun yerinde önce **Demo’da dene**, altında **Cüzdan bağla**; tutar ve satırları üstte kalır.',
            ],
          },
        ],
      },
      { h2: 'Akıllı emir', id: 'smart' },
      { p: 'Piyasa sekmesinde aynı emri gerçekleştirmenin üç yolu — Pasif, Dengeli, Acil —, her biri basmadan önce büyüklüğünüz için toplam maliyetiyle.' },
      {
        more: 'Üç yol ve her birinin maliyeti',
        body: [
          {
            table: {
              head: ['Yol', 'Ne gönderir', 'Bedeli'],
              rows: [
                ['Pasif', 'En iyi alış fiyatında (satarken en iyi satış fiyatında) tek bir sadece maker emri', 'Hyperliquid maker ücreti; bekler ve fiyat uzaklaşırsa hiç gerçekleşmeyebilir'],
                ['Dengeli', 'Takip: en iyi fiyatta sadece maker, {chaseCap} uzağa kadar onu izler; {smartTake} saniye sonra kalan kısım piyasadan gider, o fiyatı asla geçmez', 'Beklerken maker ücreti, aldığında taker ücreti; sayfa açıkken çalışır'],
                ['Acil', 'Şimdi piyasa emri, orta fiyatın {marketSlippage} içinde', 'Hemen gerçekleşir; taker ücreti ve kayma'],
              ],
            },
          },
          { p: 'Her yol, yazdığınız büyüklük ve o anki defter için dolar cinsinden toplam fiyatıyla tek bir düğmedir; seçilenin altında tek satır, gerçekleşmenin ne kadar kesin olduğunu ve RXN ücretini söyler.' },
          {
            ul: [
              '“Nasıl gerçekleşir” yanındaki “i”nin arkasında: her yol için baz puan olarak toplam fiyat, gerçekleşme fiyatı, Hyperliquid ve RXN ücretleri.',
              'Dengeli bir aralık gösterir: tamamının en iyi fiyatta beklemesinden aynı defterde sonunda tamamının alınmasına kadar.',
              'Defter bu büyüklük için çok sığsa düğme sayı yerine bunu söyler. Her yolda RXN’in oranı [Ücretler](/docs/fees) sayfasındakidir.',
            ],
          },
          { p: 'Siz seçene kadar bilet her zamanki gibi piyasa emri gönderir; seçiminiz bu cihazda kalır. Dengeli bir Takip’tir, bu yüzden TP/SL ve riske göre büyüklük taşımaz; kendi en kötü fiyatınız ve zamanlamanızla Takip için **Diğer seçenekler** içindeki Takip’i kullanın. Bu bir karşılaştırma, tavsiye değil: emir gerçekleşmeden defter hareket edebilir.' },
        ],
      },
      { h2: 'Kaldıraç ve marjin', id: 'leverage' },
      { p: 'Kaldıraç marjininizi katlar: {exLeverage} kaldıraçta {exMargin} marjin, {exSize} büyüklüğünde bir pozisyonu taşır; kâr ve zarar da onunla büyür.' },
      { scheme: 'leverage', labels: ['Marjininiz · {exMargin}', 'Pozisyonunuz · {exSize}', '{exLeverage} kaldıraç'], caption: 'Her piyasanın kendi üst sınırı var. {consentAbove} üstünde emir paneli bir kez onayınızı ister.' },
      {
        more: 'İzole ve çapraz marjin',
        body: [
          { p: 'RXN her piyasanın Hyperliquid’deki kendi üst sınırını sunar; {defaultLeverage} ile başlar ve {consentAbove} üstünde emir paneli sizden bir kez “Anlıyorum” kutusunu işaretlemenizi ister.' },
          { p: 'Emir panelinde kendi paranızı, yani marjini yazarsınız; altında açtığı pozisyon ve coin miktarı görünür. Hyperliquid’in en küçük pozisyonu olan {minOrder} altında panel, kaldıracınızla bir pozisyon açmak için paranızdan ne kadar gerektiğini söyler.' },
          {
            ul: [
              '**İzole** — pozisyon yalnızca kendi marjinini riske atar. ± ile marjin ekleyebilir veya çıkarabilirsiniz. Varsayılan budur.',
              '**Çapraz** — pozisyon tüm hesabınızı kullanır; zarar eden tek bir pozisyon hesabın geri kalanını da beraberinde götürebilir.',
              'Bazı HIP-3 piyasaları yalnızca izoledir. Bir pozisyon, açıldığı marjin modunu korur.',
            ],
          },
        ],
      },
      { h2: 'Likidasyon', id: 'liquidation' },
      { p: 'Zararlar marjininizi bakım seviyesine kadar eritirse Hyperliquid pozisyonu kapatır ve marjin kaybedilir.' },
      {
        more: 'Likidasyon fiyatı nasıl belirlenir',
        body: [{ p: 'Bakım marjini, piyasanın en yüksek kaldıracındaki başlangıç marjininin yarısıdır. Zararlar marjini bu seviyeye indirdiğinde Hyperliquid pozisyonu kapatır: buna **likidasyon** denir. Emir paneli ve pozisyon likidasyon fiyatını gösterir; çapraz marjinde bu bir tahmindir (≈), çünkü hesabın geri kalanına bağlıdır. Bir pozisyon likidasyona giden yolun {riskWay} kadarını katettiğinde RXN sizi uyarır.' }],
      },
      { h2: 'Guard', id: 'guard' },
      { p: '**Guard**, RXN’in sizin için likidasyona giden yolun {guardWay} noktasına koyduğu stop’tur: zarar eden işlem, marjinin bir kısmı kalmışken kapanır.' },
      { scheme: 'guard', labels: ['Giriş', 'Guard · yolun {guardWay} noktası', 'Likidasyon'], caption: 'Fiyat düşer, Guard pozisyonu kendi çizgisinde kapatır ve marjinin kalanını korursunuz.' },
      { note: 'Guard bir stop emridir, kesin bir koruma değildir: hızlı bir piyasada veya hafta sonu sonrası açılışta fiyat onun ötesine sıçrayabilir.', tone: 'warn' },
      {
        more: 'Guard nerede durur ve sizi nasıl izler',
        body: [
          { p: 'Likide edilebilecek bir pozisyon açtığınızda RXN, Hyperliquid’de pozisyonun tamamı için sadece azaltan bir stop market emri verir: girişinizden likidasyon fiyatınıza giden yolun {guardWay} noktasında ve likidasyona asla fiyatın {guardRoom} kadarından daha yakın olmadan. Fiyat onun ötesine sıçrarsa pozisyon sonraki fiyattan kapanır — ya da likide olur.' },
          {
            ul: [
              'Her piyasada varsayılan olarak açık. Bir piyasa için tek dokunuşla kapatın; cihazınız tercihinizi hatırlar.',
              'Pozisyonunuzu izler: marjin eklediğinizde, kaldıracı veya büyüklüğü değiştirdiğinizde RXN onu kaydırır — RXN açık ve alım satım etkinken.',
              'Hyperliquid’de duran bir emirdir: RXN’i kapatsanız bile orada kalır.',
              'Gerçekleştiğinde kapatmadaki RXN ücretini öder ({feeStd}; büyüme modundaki piyasada {feeGrowth}). Geçmiş onu “Guard tarafından kapatıldı” olarak işaretler.',
            ],
          },
        ],
      },
      { h2: 'Günlük hesap sınırı', id: 'day-limit' },
      { p: 'Tüm hesap için günde tek sınır: zarar, hacim, kaldıraç — elle verilen emirler, algoritmalar, botlar ve ajanlar için.' },
      {
        more: 'Neyi durdurur, neyi asla durdurmaz',
        body: [
          {
            ul: [
              '**Bir kez belirlersiniz** — emir panelinde, bu cihazdaki bu hesap için: bir günde en fazla ne kadar kaybedebileceği, en fazla ne kadar işlem yapabileceği ve en yüksek kaldıraç. Her parça isteğe bağlıdır.',
              '**Tek sayım** — cihazınızda gece yarısından beri tüm gerçekleşmelerin kapanan işlemleri, ücretleri ve fonlaması, işlemi kim yapmış olursa olsun: siz, bir algoritma, grid ya da ajanınız. Açık pozisyon kapandığında sayılır.',
              '**Sınıra ulaşınca** — gece yarısına kadar yeni pozisyon açılmaz: ne emir panelinden ne bir algoritmadan, ne gridden ne de bir ajandan. Emir paneli nedenini, öncesinde de ne kadar kaldığını söyler.',
              '**Çalışmakta olan Takip (Chase) ya da grid** — ulaşılan sınırı, sizin gönderdiğiniz emirden en çok {dayAlgoLag} saniye sonra görür.',
              '**Çıkış yolu asla engellenmez** — kapatma, iptal, sadece azalt emirleri, stop, Guard ve Panik her zaman gider. Bekleyen emirler sizin yerinize iptal edilmez.',
              '**Sıkısı hemen, gevşeği yarın** — daha düşük bir sınır hemen geçerli olur; daha yüksek bir sınır ya da kapatmak bir sonraki gece yarısından itibaren.',
              '**Ajanınız** — emir paneli yapılandırması için tek bir satır verir (`RXN_MCP_DAY_LIMIT`), `get_mandate` de ne kadar kaldığını gösterir.',
              '**Neyi kapsamaz** — bu RXN’in kuralıdır, Hyperliquid’in değil: cüzdanınızla Hyperliquid’in kendi uygulamasında verilen bir emir onu görmez ve bir fiyat boşluğu yine de sınırdan fazlasına mal olabilir.',
            ],
          },
        ],
      },
      { h2: 'Fonlama', id: 'funding' },
      { p: 'Her saat long’lar short’lara ya da short’lar long’lara öder. Emir paneli pozisyonunuzun ne ödeyeceğini veya alacağını gösterir.' },
      {
        more: 'Fonlama neden var ve RXN ne zaman uyarır',
        body: [{ p: 'Vadeli işlemlerin vadesi yoktur; bunun yerine her saat long’lar short’lara ya da short’lar long’lara, vadeliyi varlığın fiyatına yakın tutan bir **fonlama** oranı öder. Fonlama bloğu piyasaları karşılaştırır. Pozisyonunuzun aleyhine fonlama saatte {fundingAlert} seviyesine (yılda yaklaşık %88) ulaştığında RXN sizi uyarır.' }],
      },
      { h2: 'Onaylar ve güvenlik anahtarları', id: 'confirm' },
      { p: 'Emir paneli, maliyeti marjinin {costShare} kadarından fazlasını alacak bir emri reddeder. **Panik** tek bir onaydan sonra her şeyi kapatır.' },
      {
        more: 'Tüm kontroller ve anahtarlar',
        body: [
          {
            ul: [
              '**Dürüst satır** — düğmenin üstünde: likidasyon fiyatı, maliyet, stop’ta ne kaybedeceğiniz ve işlemin her şey dahil maliyeti.',
              '**Maliyet kontrolü** — iki yönlü ücretler, fiyat etkisi ve bir günlük fonlama marjinin {costShare} kadarından fazlasını alacaksa emir paneli emri reddeder ve daha düşük kaldıraç ister.',
              '**Onay ekranı** — grafikte hazırlanan emirler gönderilmeden önce “Ücret · Lik. · Risk altında” satırıyla bir onay ekranı açar.',
              '**Tek tıkla işlem** — emirleri grafikten, defterden veya bir tuştan onay ekranı olmadan gönderir; bağlantıyla doldurulan bir fişin ilk emri hariç. Sayfayı yenileyince yeniden kapanır.',
              '**Ayarlar** (dişli simgesi) — her açma veya kapatmada onay isteyin ve Panik için “Tümünü kapatmak için basılı tut” seçeneğini açın.',
              '**Panik** — tek bir onaydan sonra her pozisyonu kapatır, her emri iptal eder ve her TWAP’ı durdurur.',
              '**Oracle’dan uzak defter** — Hyperliquid, fiyat oracle’dan çok uzak olduğu için piyasadan kapatmayı reddederse aynı kapatma defterde reduce-only limit olarak yeniden gider; satırdaki Kapat, Panik ve Hepsini durdur ve bot pozisyonlarını kapat için.',
            ],
          },
          { h3: 'Oracle’dan uzak defter' },
          { p: 'Satır, gerçekleşene kadar neyin açık kaldığını söyler.' },
          {
            ul: [
              'Yalnızca mark fiyatının %1’i içinde: defter daha uzaktaysa limit bırakılmaz ve satır nedenini söyler. Yeni bir kapatma önceden bırakılan limitin yerini alır — pozisyon başına bir tane, asla pozisyondan büyük değil.',
              'Kopya da aynı şekilde, yalnızca kendi coinlerini kapatır. Yeni limit ikisinden büyük olanıdır: pozisyonun tamamını kapattıktan sonra %25 kapatmak tamamını korur ve satır iki büyüklüğü de söyler.',
              'Tek sekmede aynı piyasadaki iki kapanış sırayla gider. Sekmeler ve pencereler arasında her biri limitini göndermeden hemen önce emirleri yeniden okur ve zaten duranın yanına yenisini koymaz: bu aralığı daraltır ama tamamen kapatamaz; Hyperliquid’in reduce-only işareti yine de pozisyondan fazlasının dolmasına izin vermez.',
              'Bir kopyanın limiti defterde beklerken kopya orada piyasa fiyatından kapanış göndermez: önce o limit kaldırılır, kapanış da Hyperliquid ne kadarının dolduğunu söyledikten sonra gider.',
              'Limit konamadığında «Hepsini durdur ve bot pozisyonlarını kapat» nedenini söyler: defter mark fiyatından çok uzak, defter okunamadı ya da eski limit kaldırılamadı. Ajanın gece nöbeti (MCP) kendi limitini de aynı şekilde değiştirir.',
              '**Hepsini durdur ve bot pozisyonlarını kapat**, bir kopyanın limitini defterde bırakır: o, kopyanın kapanışıdır ve satır orada beklediğini söyler. O limit kopyanın coin’lerinin yalnızca bir kısmını karşılıyorsa, kalanı piyasaya gider; orada da reddedilirse, kopyanın tüm coin’leri için tek bir yeni limit onun yerini alır, fazlası asla.',
              'Emirler okunamazsa kopyadan hiçbir şey piyasaya gitmez ve satır bunu söyler. Kapatmadan **Hepsini durdur** da kopyanın limitini defterde bırakır ve bunu söyler.',
              'Bir kopyanın limiti defterden çıktıysa ve gerçekleşmeleri henüz okunmadıysa, o coin’ler piyasaya gönderilmez ve satır bunu söyler. Hyperliquid’in hiç verilmediğini söylediği bir limit hiçbir şey gerçekleştirmemiştir.',
              'Hyperliquid’in gerçekleştiğini söylediği, ama gerçekleşmeleri 10 dakika içinde okunamayan bir limit kendi fiyatından gerçekleşmiş sayılır ve komisyonu gerçekleşme okununca gelir: Hyperliquid’in sözü olmadan işlem uydurulmaz.',
              'Yeni limit gitmeden hemen önce emirler yeniden okunamazsa, limit yine de gider ve satır bunu söyler. Takılan bir kapanış piyasasını en fazla 30 saniye tutar.',
            ],
          },
        ],
      },
    ],
  },

  markets: {
    title: 'Piyasalar',
    description: 'RXN’deki her piyasa — kripto, ABD hisseleri, endeksler, halka arz öncesi, altın, petrol, döviz — vadelinin yanında spot, bilanço senaryoları, en iyi platform, sepetler.',
    lead: 'Her Hyperliquid piyasası tek yerde; hisse, altın ve dövizde günün her saati işlem için araçlarla.',
    blocks: [
      {
        steps: [
          { title: 'Piyasayı bulun', text: 'Adıyla arayın ya da bir sınıfa göz atın: hisse, altın, döviz, kripto.' },
          { title: 'Platformlarını karşılaştırın', text: 'Aynı hisse birkaç platformda işlem görebilir.' },
          { title: 'Takvime bakın', text: 'Bilançolar ve kapalı seanslar işlemden önce işaretlenir.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid’in vadelileri', text: 'BTC, ETH, SOL, HYPE ve yüzlercesi.' },
          { title: 'Diğer ekiplerin platformları', text: 'Başka ekiplerin kurduğu hisse, endeks, altın, petrol ve döviz piyasaları.' },
          { title: 'RXN’de tek liste', text: 'Her piyasa platformu, fiyat kaynağı ve saatleriyle.' },
        ],
        caption: 'Hyperliquid yeni bir piyasayı listelediği anda piyasa RXN’de görünür.',
      },
      { h2: 'Her piyasa', id: 'classes' },
      { p: 'Kripto, ABD hisseleri, endeksler, halka arz öncesi, altın, petrol, döviz ve faiz; her Hyperliquid platformundan, tek listede.' },
      { note: 'Halka arz öncesi bir piyasanın borsa fiyatı yoktur: fiyatı platformun kendi fiyat kaynağı belirler.', tone: 'warn' },
      {
        more: 'Sınıflar, platformlar ve HIP-3',
        body: [
          {
            table: {
              head: ['Sınıf', 'Ne', 'Nerede'],
              rows: [
                ['Kripto', 'BTC, ETH, SOL, HYPE ve yüzlercesi', 'Hyperliquid’in kendi vadelileri ve HIP-3 platformları'],
                ['Hisseler', 'NVDA, TSLA, AAPL gibi ABD şirketleri', 'HIP-3 platformları, ör. trade[XYZ]'],
                ['Endeksler', 'S&P 500, Nasdaq 100 ve diğerleri', 'HIP-3 platformları'],
                ['Halka arz öncesi', 'Henüz borsada listelenmemiş şirketler', 'HIP-3 platformları'],
                ['Emtialar', 'Altın, gümüş, petrol ve daha fazlası', 'HIP-3 platformları'],
                ['Döviz', 'EUR/USD gibi döviz çiftleri', 'HIP-3 platformları'],
                ['Faiz', 'Faiz oranı piyasaları', 'HIP-3 platformları'],
              ],
            },
          },
          { p: 'Bir HIP-3 piyasasını Hyperliquid dışındaki bir ekip (bir **platform**) kurar; piyasanın kendi teminatı, Hyperliquid’inkinin üstüne kendi ücreti ve kendi fiyat kaynağı vardır. Aynı varlık birkaç platformda işlem görüyorsa RXN onu her platformun fiyatıyla birlikte tek satırda gösterir. İşlem gören her piyasanın, platformu onu listelediği andan itibaren [rxn.gg/markets](/markets) adresinde bir sayfası vardır. Saatler ve hafta sonları: [İşlem](/docs/trading#hours).' },
        ],
      },
      { h2: 'Piyasa seçmek', id: 'picker' },
      { p: 'Grafiğin üstündeki piyasa adı tüm piyasaları tablo olarak açar: herhangi bir sütunu sıralayın, piyasa değerini görün, favorileri işaretleyin.' },
      {
        more: 'Sütunlar, sıralama, boyut ve kaynaklar',
        body: [
          {
            shot: 'picker',
            caption: 'Grafiğin üstünde tek listede tüm piyasalar: arayın, sınıf seçin, her sütuna göre sıralayın, izlediklerinizi yıldızlayın.',
            alt: 'Grafiğin üstünde açık RXN piyasa listesi: arama alanı; kripto, meme, hisse, endeks, pre-IPO, emtia ve döviz sekmeleri; fiyat, 24 saatlik değişim, piyasa değeri, hacim, açık pozisyon ve fonlama sütunları.',
          },
          {
            ul: [
              '**Sütunlar** — fiyat, günlük değişim, piyasa değeri, hacim, açık pozisyon ve fonlama. Gerekmeyenleri gizleyin; dar bir pencerede önce sağdakiler çekilir.',
              '**Sıralama** — bir sütunun başlığına basın: önce en büyükler, tekrar basınca en küçükler, üçüncüde hacme göre olağan sıra. O sayısı olmayan piyasa her iki yönde de en altta kalır.',
              '**Piyasa değeri** — canlı fiyat çarpı dolaşımdaki arz. Kripto: CoinGecko; CoinGecko’da yoksa CoinPaprika. ABD hisseleri: şirketin SEC EDGAR’daki son 10-Q veya 10-K raporundan dolaşımdaki hisseler, tüm sınıflar birlikte. HYPE ve PURR, ikisinde de yoksa: Hyperliquid’in kendi kaydı. Endeksler, emtialar, FX, faizler ve fonlar tire gösterir: kaynak yoksa sayı da yok.',
              '**Boyut** — pencerenin sağ kenarını, altını ya da köşesini sürükleyin; çift tıklama olağan boyuta döndürür. RXN boyutu bu cihazda saklar. Telefonda liste tüm ekranı kaplar.',
              '**Tuşlar** — aramak için yazın, ↑ ↓ ile gezinin, Enter ile açın, ← → ile gruplar, Esc ile kapatın.',
            ],
          },
        ],
      },
      { h2: 'Canlı fiyatlar', id: 'feed' },
      { p: 'Her Hyperliquid platformundaki her piyasanın fiyatı, tek akıştan, yaklaşık saniyede bir.' },
      {
        more: 'RXN bunları nasıl okur',
        body: [
          { p: 'Bu sitede tek bir Hyperliquid akışı, her platformdaki her piyasanın işaret fiyatını ve orta fiyatını taşır ve yalnızca değişeni gönderir; yaklaşık saniyede bir. Her piyasanın günü — hacim, fonlama, açık pozisyon — tüm platformlar için dakikada bir, tek mesajla gelir.', when: 'oneFeed' },
          { p: 'Bu sitede henüz açık değil: RXN her platforma ayrı ayrı sorar; bu yüzden grafiğinizin dışındaki piyasaların fiyatları yaklaşık 12 saniyede bir gelir, her platformun listesi de dakikada bir okunur.', when: '!oneFeed' },
          { p: 'Grafiğinizdeki piyasa iki durumda da her saniye güncellenir. Cüzdan bağlıyken aynı bağlantı, tüm platformlardaki bakiyenizi ve pozisyonlarınızı da taşır. Bir akış kesilirse RXN kendiliğinden her platforma ayrı ayrı sormaya döner.' },
        ],
      },
      { h2: 'Bilanço ve hafta sonu senaryoları', id: 'playbooks' },
      { p: 'Bilanço veya hafta sonundan önce, hisse pozisyonunuzdaki bir kart neler olabileceğini ve bunun neye mal olacağını söyler.' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Ne zaman** — bir HIP-3 pozisyonunda: şirketin bilançosundan önce, ABD piyasası hafta sonu veya tatil için kapanmadan önce; yalnızca adı belli bir kaynaktan gelen güncel bir tarihle.',
              '**Ne söyler** — ne olacağını ve ne zaman; bu kaldıraçta hangi hareketin pozisyonu likide edeceğini; Guard’ın nerede durduğunu.',
              '**Ne yapabilirsiniz** — her biri onay ekranlı olağan bir emir: kaldıracı düşürün, stop’u taşıyın, varsa bir olayla hedge edin ya da olduğu gibi bırakın. Hiçbiri pozisyonu büyütmez.',
              '**Olaydan sonra** — kart ne olduğunu gösterir: fiyat boşluğu olup olmadığını, stop’un gerçekleşip gerçekleşmediğini ve hangi fiyattan.',
            ],
          },
          { note: 'Stop ve Guard açılıştaki fiyat boşluğuna karşı korumaz: fiyat ikisinin de ötesine sıçrayabilir.', tone: 'warn' },
        ],
      },
      { h2: 'Grafiğin yanında haberler ve olaylar', id: 'wire' },
      { p: 'Grafiğin üstünde tek satır: piyasada ne yeni; bir dokunuş akışı açar.' },
      {
        more: 'Ne gösterir',
        body: [
          {
            ul: [
              '**Takvimden** — şirket bilançoları (Nasdaq), ABD enflasyonu, istihdam ve Fed kararları (BLS, Fed), petrol için EIA ve OPEC+ tarihleri ve ABD borsa tatilleri (NYSE). Takvimdeki gibi kriptoda yok.',
              '**Hyperliquid’den** — ilk {wireListing} gündeki bir piyasa, kapanmış haftanın en yükseğini aşan ya da en düşüğünün altına inen fonlama ve {wireVolume} işlemle bir günde {wireMove} üstü hareket eden hisse ya da endeks.',
              '**RXN’den** — piyasa hakkında bir [rxn.gg/news](/news) makalesi ve RXN editörünün okuduğu bir SEC başvurusu.',
              '**Ne zaman** — akış {wireBack} gün geriye ve {wireAhead} gün ileriye bakar; satır önce bir gün içinde gelecek ya da olmuş olanı gösterir.',
              '**Taze bir şey yokken satır** — satır sakin bir şekilde yaklaşan en yakın olayı gösterir; yaklaşan da yoksa akışın kapısı olur: **Haberler ve olaylar** ve içindeki gelişme sayısı. Satır hiç kaybolmaz, bu yüzden grafik kaymaz; yanıt vermeyen kaynak yanında işaretlenir.',
              '**İki okuma biçimi** — sade cümleler ya da kesin saat ve türüyle yoğun bir liste. **Tüm pozisyonlarım** pozisyon tuttuğunuz her piyasayı tek akışta toplar. Her olgu kaynağını açar.',
              '**Ajanlar için** — aynı olgular RXN’in MCP sunucusundan (`get_market_wire`) ve REST yolu `/v1/markets/BTC/wire` üzerinden.',
            ],
          },
          { note: 'Saati ve kaynağıyla olgular: tavsiye ya da tahmin değildir.', tone: 'info' },
        ],
      },
      { h2: 'Grafik seviyeleri', id: 'chart-levels' },
      { p: 'Fiyatın döndüğü yerler, trend çizgileri, büyük emirler.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!levels' },
          {
            ul: [
              '**Seviyeler** — piyasanın 1 saatlik, 4 saatlik veya günlük mumlarda en az iki kez döndüğü fiyat; çizgi kaç kez olduğunu yazar. Neredeyse aynı fiyattaki dönüşler tek seviyedir. Grafik, fiyatın üstünde ve altında en yakın ikisini gösterir.',
              '**Gün içi en yüksek ve en düşük** — 00:00 UTC’den beri; Hyperliquid günü böyle sayar.',
              '**Trend çizgileri** — üç dönüşten geçen ve o zamandan beri hiçbir kapanışın kesmediği eğik çizgi. Grafik henüz eğim çizmez: çizginin şu anki fiyatını ↗ veya ↘ ile gösterir.',
              '**Büyük emirler** — emir defterinde olağanın en az beş katı büyüklükte ve günlük hacmin bir payı değerinde, fiyata %5 mesafedeki bir seviye: tutarı, uzaklığı ve ne kadar süredir durduğu.',
              '**Sığ piyasalar** — işlem çok az ya da geçmiş kısa olduğunda kart bunu söyler ve hiçbir şey çizmez.',
              '**Veriler** — Hyperliquid’in kendi mumları ve defteri, tarayıcınız okur; işlemler her zaman önce gelir. Büyük emirler, ekranınızdaki piyasanın emir defteri ya da emir paneli açıkken o defterden okunur: her yanda yirmi seviye.',
              '**Tarayıcıda** — rxn.gg/screener’daki Seviyeye yakın seçkisi: bir seviyeye {nearLevel} yakınlıktaki piyasalar, en yakını önce; her grafikte seviye, mesafe ve temaslar.',
              '**Tarayıcı verileri** — her piyasanın saatlik mumlarından sayılır, grafikteki mumların aynısı; 4 saatlik ve günlük mumlar bunlardan kurulur, bu yüzden günlük seviyeler bir ay geriye uzanır. RXN’in sunucusu bunları saatte bir tüm ziyaretçiler için okur; tarayıcınız yalnızca sunucunun onun için okumadığını okur.',
            ],
          },
          { note: 'Fiyatın daha önce durduğu yerler: tavsiye ya da tahmin değildir.', tone: 'info' },
        ],
      },
      { h2: 'Bir piyasa için en iyi platform', id: 'venue' },
      { p: 'Aynı hisse birkaç platformda: emir paneli girişin en ucuz olduğu yeri söyler.', when: 'venueLine' },
      { p: 'En ucuz platformu söyleyen bir emir paneli satırı: bu sitenin emir panelinde yok.', when: '!venueLine' },
      {
        more: 'Neler karşılaştırılır',
        body: [
          {
            ul: [
              '**Toplam giriş** — her platformda şimdi piyasadan aynı dolar tutarıyla giriş, tek bir fiyattan, biletinizin bulunduğu platformun oracle fiyatından: makas ve derinlik, oradaki Hyperliquid ücreti (HIP-3 platformunun payı ve büyüme modu dahil), RXN ücreti ve fiyatının o oracle fiyatından uzaklığı. Büyüklüğü karşılamayan defter sayı değil “çok sığ” der.',
              '**Funding ve derinlik** — tarafınız için bu saatin funding’i, kararın yanında, ve emrinizin aldığı tarafta orta fiyatın {marketSlippage} içinde bekleyen dolarlar.',
              '**Tek satır** — “… üzerinde giriş daha ucuz”, ne kadar ve neden: daha iyi fiyat, daha derin defter, daha düşük ücretler ya da büyüme modu; veya “En ucuz giriş burada”. Yalnızca giriş karşılaştırılır; Pasif ya da Dengeli seçiliyken de karar piyasa emrine göredir ve yönteminiz yanında gösterilir.',
              '**Karşılaştırılmayanlar** — {venueApart} fazla uzaktaki bir fiyat başka bir kontrattır, teminatı USDH gibi başka bir tokende tutan platform da sizinkini atıl bırakır: ikisi de böyle belirtilir, Geç düğmesi olmadan.',
              '**Seçen sizsiniz** — RXN emrinizi asla taşımaz: Geç piyasayı değiştirir ve emri her zamanki gibi gözden geçirirsiniz. Bu bir karşılaştırmadır, tavsiye değil: defterler, ücretler ve funding değişir.',
            ],
          },
        ],
      },
      { h2: 'Bir piyasada Hyperliquid kuralları', id: 'venue-rules' },
      { p: 'Bazı piyasalar yalnızca izole marjin kabul eder, bazı platformlar kimin işlem yapacağını sınırlar. RXN bunu Hyperliquid’den okur ve imzadan önce söyler.' },
      {
        more: 'Hyperp’ler, yalnızca izole piyasalar ve listeli platformlar',
        body: [
          {
            ul: [
              '**Hyperp** — dış fiyatı olmayan bir perp: oracle, kendi işaret fiyatının 8 saatlik ortalamasıdır; bu yüzden fonlama kalabalık tarafın aleyhine sert işleyebilir. XTEN bunlardan biri: yalnızca izole marjin, kaldıraç en fazla 3×. Piyasa sayfasında işareti görünür.',
              '**Yalnızca izole** — böyle bir piyasada çapraz marjin sunulmaz. Katı izole bir piyasada marjin ayrıca pozisyon kapanana kadar geri çekilemez.',
              '**HIP-3 platformları** — dağıtıcı çapraz marjini piyasa piyasa açar; bu yüzden bir platformun sayfası, çaprazın kaç piyasasında açık olduğunu söyler.',
              '**Listeli platformlar** — dağıtıcı yalnızca onaylı hesapları kabul edebilir ya da bir hesabı yalnızca azaltmaya sınırlayabilir. Hyperliquid’de bu şimdilik yalnızca testnet’te var.',
              '**Fiyat sınırlı bir TWAP** — Hyperliquid’de azami veya asgari fiyatla verilen bir TWAP artık o fiyat aşıldığında iptal edilmiyor: bekliyor ve fiyat geri dönünce devam ediyor. [Gece bekçisi](/docs/agents#watch) ondan kalanı sayar.',
            ],
          },
          { h3: 'Listeli platformlar' },
          { p: 'Bu sürümün bu kurallara uyduğu yerde, açabilecek bir emir — biletten, TWAP’tan, bottan, gridden ya da ajandan — imzalanmadan önce denetlenir; bilet ve ajanın önizlemesi sonucu göndermeden önce söyler: orada yalnızca açan emir gönderilmez ve nedeni tek cümleyle söylenir; pozisyonunuza karşı olan emir reduce-only gider ve onu aşan kısım açılmaz.' },
          {
            ul: [
              'Kapatma, Panik, Guard ve TP/SL yalnızca azaltır: asla denetlenmez ya da bekletilmez.',
              'Kurallar bir anda okunamazsa emir yazıldığı gibi gider ve Hyperliquid karar verir.',
              'Bir grid adımı gibi birkaç emirli bir işlemde yalnızca orada açacak emir dışarıda kalır: yanındaki kapanışlar gider ve hangi emrin gitmediği ve nedeni size söylenir.',
            ],
          },
        ],
      },
      { h2: 'Sepetler ve çiftler', id: 'baskets' },
      { p: 'Tek emir panelinde birkaç piyasa: bir hisse sepeti ya da long-short bir çift.' },
      {
        more: 'Nasıl çalışacak',
        body: [
          {
            ul: [
              '**Tek onay ekranı** — her bacak büyüklüğü, marjini, ücreti ve likidasyon fiyatıyla; bir de bütünü: maliyeti ve riski.',
              '**Birlikte imzalanır** — Hyperliquid’de her emir tek bir ücret oranı taşıdığı için bacaklar ayrı emirler olarak gider; bir bacak başarısız olursa emir paneli hangisi olduğunu söyler ve kalanları kapatmayı önerir.',
              '**Her platformda marjin** — birleşik olmayan bir hesapta her HIP-3 platformu kendi USDC’sini tutar; emir paneli imzalamadan önce her birini kontrol eder.',
              '**Sınırı** — bir çiftin oranına konan stop borsada bir emir değildir: bir İzleyici kuralı ya da iki bacaklı bir bottur.',
            ],
          },
        ],
      },
      { h2: 'Vadelinin yanında spot', id: 'spot' },
      { p: 'BTC, ETH, SOL ve HYPE için terminal, vadelinin yanında spot fiyatı, spot defterini ve baz değerini gösterir.' },
      {
        more: 'Baz size ne söyler',
        body: [{ p: 'Vadelinin yanında spot piyasanın fiyatını, defterini ve **baz** değerini — ikisi arasındaki farkı — görürsünüz. Baz olağan aralığından uzaklaştığında terminal bunu işaretler.' }],
      },
      { h2: 'Spot emir paneli', id: 'spot-ticket' },
      { p: 'Bir piyasanın spot tokeninin kendisi, aynı anahtarla alınıp satılır.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Panelin üstündeki **Vadeli · Spot** onu açar.', when: '!spotLine' },
          { p: 'Bu sitede rxn.gg/spot’ta işlem görür: panelin altındaki **Spot …** satırı çiftini açar.', when: 'spotLine' },
          { p: 'Piyasa veya limit; tutar coin ya da dolar cinsinden. Düğmeden önce panel, ödediğinizi ve aldığınızı, Hyperliquid spot ücretini, RXN ücretini, kaymayı ve tam fiyatı gösterir.' }, { p: 'Spot emri spot bakiyenizden tamamen ödenir: kaldıraç yok, tasfiye yok, fonlama yok. Satış için elinizdeki token gerekir; elinizdekinden büyük bir satış hiçbir şey imzalanmadan reddedilir.' }, { p: 'RXN ücreti yalnızca satışta alınır: likidite alabilecek bir satışta {feeStd}, Sadece maker emirlerde 0. Alış hiçbir şey ödemez: Hyperliquid’in builder kodları spotun alış tarafına uygulanmaz ve spotta builder ücretinin tavanı %1’dir.' }, { p: 'Spot işlemleriniz [portföyde](/docs/portfolio#history) vadelilerinizin yanında durur.' }],
      },
      { h2: 'Spot sayfası', id: 'spot-page' },
      { p: 'Spotun rxn.gg/spot’ta kendi sayfası var: bir çift seçin, defterini ve işlemlerini görün, alın veya satın.' },
      {
        more: 'Nasıl çalışır',
        body: [{ p: 'Al veya Sat, Piyasa veya Limit ve elinizdekinin %5 · %10 · %25 · %50 · %100’ü — alışta USDC, satışta token. Alacağınız ve ücret düğmeden önce, gerisi Ayrıntılar’da durur. Emir ve ücretleri [spot emir panelindekiyle](/docs/markets#spot-ticket) aynıdır.' }],
      },
      { h2: 'Spot piyasası', id: 'spot-market' },
      { p: 'Tam bir piyasa olarak rxn.gg/spot: çiftler, grafik, defter, bakiyeler.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!spotPro' },
      {
        more: 'Sayfada neler var',
        body: [{ ul: ['**Çiftler** — işlem gören tüm USDC spot çiftleri, bildiğiniz adlarıyla (UBTC değil, BTC): arama, yıldızlar, fiyat, 24s değişim ve hacim. Sekmeler: Tümü, Favoriler, Kripto, Memeler, Hisseler, Yeni. Liste çiftin adından, sürekli vadeli terminalinin piyasalarıyla aynı pencerede açılır.', '**Çift** — 24s en yüksek, en düşük ve hacim, vadeliye göre baz ve «Kaldıraçla işlem yap»; coin Unit’ten geliyorsa bu bir kez, «i» arkasında söylenir.', '**Vadeli işlemler · Spot** — piyasa satırının sonunda iki sekme, terminaldekiyle aynı: tek dokunuş bu piyasayı diğerinde açar. Yanındaki düğme onu ikinci monitör için ayrı pencerede açar; bu pencere, içinde başka bir piyasa seçene kadar ilk pencerede seçtiğiniz piyasayı takip eder.', '**Grafik ve defter** — terminalin grafiği, çiftin kendi mumlarında; her yanda fiyat adımı, Toplam ve makasla on beş seviye; tıklanan seviye bilete orada bekleyen bir limit olarak girer — ask satış, bid alış olarak; işlemler yanında.', '**Emir** — Al veya Sat, Limit veya Piyasa, USDC veya coin, 25 · 50 · 75 · 100%; her fiyat Hyperliquid’in kendi spot ızgarasında — ucuz bir coin son ondalığına kadar; emirler $10’dan başlar.', '**Minimumun altında** — Miktar coinin lotuna aşağı kesilir ve piyasa emri fiyat hareketi için pay bırakır; ikisinden biri $10 üstü bir tutarı minimumun altına düşürürse emir hangisi olduğunu ve geçen en az tutarı söyler.', '**Düğmeden önce** — ne alacağınız, Hyperliquid’in ücreti (USDT0/USDC gibi iki dolarlık bir çiftte beşte biri) ve RXN’inki (yalnız satışta) ile tam fiyat. Defterin içinden yazılan bir limitin hemen dolacağı söylenir — kaç seviye alacağı ve ortalama hangi fiyattan; canlı defter yoksa hiçbir şey gönderilmez.', '**Sizinkiler** — değer, ortalama maliyet ve sonuçla bakiyeler; İptal ile açık emirler; bittikleri haliyle işlemler ve emirler, her emir bir kez; tek dokunuşla Perp ⇄ Spot ya da birleşik hesap için tek satır; Unit üzerinden gerçek BTC, ETH ve SOL — her coinin kendi yatırma adresi yanında minimumuyla, ve kendi adresinize dönüş yolu.', '**Demo** — aynı emir, bu cihazda saklanan $10.000 oyun parasıyla; hiçbir şey gönderilmez. Telefonda: grafik, iki büyük düğme, ardından sekmelerde defter, işlemler ve sizinkiler.'] }],
      },
      { h2: 'Tarayıcı', id: 'screener' },
      { p: 'rxn.gg/screener: canlı grafikler, en çok hareket edenler önde.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!screener' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Seçkiler** — Yükselenler ve Düşenler, 24 saatlik değişime göre; Hacim patlaması — son 5 dakika, önceki iki saatin olağan 5 dakikasına karşı, olağanın iki katından itibaren; Volatilite — son 14 beş dakikalık mumun ortalama aralığı, fiyatın yüzdesi olarak; Yeni — son 30 günde listelenenler; Favoriler — yıldızladığınız piyasalar.',
              '**Filtreler** — sınıf (kripto, hisseler, endeksler, emtialar…), 24 saatlik hacim (başta $1M’dan itibaren), her iki yönde değişim, günlük işlem sayısı. Beğendiğiniz bir seçki bu cihazda ayrı bir sekme olarak kaydedilir.',
              '**Grafik** — Yükselenler, Düşenler ve Yeni için 15 dakikalık mumlar (tüm gün), patlama ve volatilite için 5 dakikalık; isterseniz 1 dakika ya da 1 saat. Altında: hacim, volatilite ve işlemler; olağanın iki katı ve üzeri bir patlama işaretlenir. Bir grafiğe dokunun, piyasa terminalde açılır.',
              '**Veriler** — Hyperliquid’in kendi verileri: her piyasa için bir günlük 5 dakikalık mumlar, ardından canlı. Önce ekrandaki grafikler gelir, birkaçı birlikte; yeri olduğu sürece bunları tarayıcınız değil RXN’in sunucusu okur. Geri kalanı birkaç dakikada dolar; başka sekmedeki bir terminal ya da scalping masası her zaman önce gelir.',
              '**Ücretsiz** — abonelik yok: RXN yalnızca işlemlerden kazanır.',
              '**Gün Planı ve Yapay Zekâ Analisti** — dört çalışma alanı (Plan, Scalp, Smart Money, Botlar), Terminal, Pro Desk ve telefonla ortak Gün Planı (★) ile yatırım tavsiyesi olmadan canlı Hyperliquid verileriyle gün özeti ve 4 bloklu analiz sunar.',
              '**Stratejiler, Backtest ve Replay** — sürümlü kurallar (v1.0 → v1.1) kaydedin, gerçek geçmiş mumlarda komisyon ve kaymayla test edin, $10.000 demo bakiye ile mum mum çalışın ve tek tıkla Grid veya DCA bot taslağı açın.',
              '**Alarmlar ve sunucu seviyeleri** — fiyat ve strateji alarmları tarayıcıda çalışır ve doğrudan açma bağlantısıyla bağlı Telegram’a iletilir; Seviyeye yakın ekranı RXN sunucusundan anında yüklenir.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium-hub' },
      { p: 'Elysium’un kendi bölümü rxn.gg/elysium adresinde: risk işaretleri olgu olarak gösterilen yeni tokenler, almadan önce simüle edilen bir satış ve gerçek takaslara göre sıralanan Elysium trader’ları.', when: 'elysiumHub' },
      {
        more: 'İşaretler ne söyler, takas nasıl kontrol edilir, sıralama nasıl yapılır',
        body: [
          { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!elysiumHub' },
          {
            ul: [
              '**Yeni havuz** — havuzu bir saatten kısa süre önce oluşturuldu (tokenin değil, havuzun yaşı). **Düşük likidite** — havuzunda 1.000 dolardan az var. **İlk 10 sahipte %X** — veri kaynağı veriyorsa en büyük on sahibin payı; tokenin havuzları ve yakım adresi de bunlara dahil, bu yüzden kırmızıyla işaretlenmez.',
              '**Basılabilir** — sözleşmesinde ya da proxy’sinin arkasındaki sözleşmede bilinen adlardan biriyle bir basım (mint) fonksiyonu var: yeni token basılabilir. **Yükseltilebilir** — kodu değiştirilebilir. **Kilitli likidite %X** — veri kaynağına göre havuz likiditesinin kilitli olan payı; ne kadar süre kilitli kalacağı okunmaz. RXN’in okuyamadığı şeyler **Kontrol edilmedi** olarak işaretlenir, asla “işaret yok” olarak değil.',
              '**Kontrollü takas** — almadan önce RXN, Hyperliquid hesabınızdan tokene giden rotanın fiyat teklifini alır ve Elysium’un kendisinde bir satışı simüle eder: token havuzundan bir alıcıya gönderilir, başka bir cüzdana aktarılır ve havuzuna geri satılır; her adımın vergisi ölçülür.',
              '**Liderlik tablosu** — Elysium’un en hareketli havuzlarındaki takaslar: her trader’ın hacmi ve işlem sayısı, gidiş-dönüşlerinin bıraktığı sonuç — yalnızca bu aralıkta alınıp geri satılan tokenler sayılır, her havuz için aynı aralık. Relay’in solver’ı trader sayılmaz; iki havuzdan geçen bir takas bir kez sayılır.',
            ],
          },
          { p: 'Kasalar, zincir üstü ajanlar ve Elysium bakiyenizden vadeli işlem “Yakında” olarak işaretli: çalışana kadar onlar için hiçbir rakam gösterilmez.' },
          { h3: 'Kontrollü takas' },
          {
            ul: [
              'Ardından tokeni hemen geri satmanın fiyat teklifini alır ve tüm gidiş-dönüşü tokenin vergisi ve HYPE cinsinden gas ile birlikte hesaplar.',
              'Satış başarısız olursa ya da simüle edilemezse, geri dönüş sınırı aşarsa ya da gas için yeterli HYPE yoksa takas sunulmaz.',
              'İmzayı burada, kendi cüzdanınızda atarsınız; fiyat teklifi önce yenilenir.',
            ],
          },
        ],
      },
    ],
  },

  tools: {
    title: 'Araçlar',
    description: 'RXN’de TWAP, Takip, Kademeli, iz süren stop’lar, TP/SL merdivenleri, kısayol tuşları, fiyat merdivenli scalping masası ve grid botu, her biri ücretiyle.',
    lead: 'Sizin için emir veren algoritmalar, scalper için bir masa ve grid botu; her birinin ücreti göndermeden önce görünür.',
    blocks: [
      {
        steps: [
          { title: 'Emir panelinde bir araç seçin', text: 'Kademeli, TWAP, Takip ve İz süren; Piyasa ve Limit’in yanında.' },
          { title: 'Büyüklüğü ve aralığı girin', text: 'Emir paneli, o aracın RXN ücretini göndermeden önce gösterir.' },
          { title: 'Çalışsın, istediğinizde durdurun', text: 'TWAP ve İz süren Hyperliquid’de kalır; Takip yalnızca sayfa açıkken çalışır.' },
        ],
      },
      {
        shot: 'algo',
        caption: 'Diğer seçenekler’de Takip: en iyi fiyatı, koyduğunuz sınıra kadar izleyen sadece maker emir.',
        alt: 'RXN emir panelinin Takip’te açık Diğer seçenekler bölümü: piyasa, limit ya da Takip, fiyat sınırı, kalan için ne yapılacağı — defterde kalır ya da 30 saniye, 2 veya 10 dakika sonra piyasadan gider — ve sayfa açıkken çalıştığını söyleyen satır.',
      },
      {
        more: 'Her araç ve RXN ücreti',
        body: [
          {
            table: {
              head: ['Araç', 'Ne yapar', 'RXN ücreti'],
              rows: [
                ['TWAP', 'Hyperliquid’in kendi algoritması: büyük bir emri zamana yayılmış dilimlerle verir', '0'],
                ['Takip (Chase)', 'En iyi fiyatı takip eden sadece maker emir', '{feeAlgo}'],
                ['Kademeli (Scale)', 'Bir fiyat aralığına yayılmış sadece maker emir merdiveni', '{feeAlgo}'],
                ['İz süren stop', 'Hyperliquid’in kendi emri: fiyatı izleyen bir stop', '0'],
                ['TP/SL merdiveni', 'Tek pozisyonda birkaç Kâr Al ve stop', 'Kapatma oranı'],
                ['Sıfırla · Çevir · Başabaş', 'Tek tuşla pozisyon araçları', 'Emir oranı'],
                ['Grid', 'İki fiyat arasında düşükten alıp yüksekten satan bir bot', 'Maker + {feeAlgo}'],
              ],
            },
          },
        ],
      },
      { h2: 'TWAP', id: 'twap' },
      { p: 'Büyük bir emir {twapMin} dakikadan {twapMaxDays} güne kadar dilimlere bölünür. Hyperliquid’in kendi aracıdır; RXN bundan hiçbir şey almaz.' },
      {
        more: 'Dilimler, büyüklük ve ücretler',
        body: [{ p: 'TWAP büyük bir emri {twapMin} dakikadan {twapMaxDays} güne kadar bir süreye dilimler halinde yayar: her 30 saniyede bir dilim, her biri %3 içinde piyasadan. Hyperliquid’in kendi algoritmasıdır; bu yüzden RXN’i kapattığınızda da çalışmaya devam eder. En küçük büyüklük {twapMinUsd}. Her dilim Hyperliquid’in taker ücretini öder; RXN TWAP’tan hiçbir şey almaz.' }],
      },
      { h2: 'Takip', id: 'chase' },
      { p: 'En iyi fiyatla birlikte hareket eden sadece maker emir: likidite almak için ödemek yerine maker olarak girersiniz.' },
      {
        more: 'Sınırlar ve takibin sonu',
        body: [{ p: 'Takip (Chase) en iyi fiyata bir sadece maker emir koyar ve defter hareket ettikçe onu her saniye taşır. Ne kadar uzağa takip edebileceğini sınırlayabilir ve 30 saniye, 2 veya 10 dakika sonra kalanı piyasadan almasını söyleyebilirsiniz. Sayfa açıkken çalışır; aynı anda en fazla 3 tane. Gerçekleşmeleri RXN’e {feeAlgo} öder.' }],
      },
      { h2: 'Kademeli', id: 'scale' },
      { p: 'Bir aralık içinde pozisyon kurmak için iki fiyat arasına dizilen sadece maker emirlerden bir merdiven.' },
      {
        more: 'Kaç emir, hangi büyüklükte',
        body: [{ p: 'Kademeli (Scale) iki fiyat arasına 3, 5 veya 10 (en fazla 50) sadece maker emirden oluşan bir merdiven kurar; büyüklükler eşit veya artan, her biri en az {minOrder}. Gerçekleşmeleri RXN’e {feeAlgo} öder.' }],
      },
      { h2: 'İz süren stop', id: 'trailing' },
      { p: 'Fiyatı belirlediğiniz mesafeyle izleyen ve fiyat dönünce pozisyonu kapatan bir stop. RXN ücreti yok.' },
      {
        more: 'Ne kadar geriden izleyebilir',
        body: [{ p: 'Mesafe en fazla %50 olabilir. Pozisyonun tamamını kapatır. Hyperliquid’in kendi emridir, sadece azaltır ve RXN ücreti yoktur.' }],
      },
      { h2: 'Pozisyon araçları', id: 'position' },
      { p: 'Kâr Al ve stop merdivenleri, başabaş, sıfırlama, çevirme ve bir kısmını kapatma — her biri tek dokunuşla.' },
      {
        more: 'Her araç',
        body: [
          {
            ul: [
              '**TP/SL** — pozisyonun tamamına ya da en fazla 5 Kâr Al veya stoptan oluşan merdivenle, payların toplamı %100; pozisyonun satırından ya da doğrudan piyasasının biletinden (demo işlemde pozisyonun tamamına).',
              '**Başabaş** — stop’u giriş fiyatınıza artı iki yönün ücretine taşır.',
              '**Sıfırla** (Flatten) — takipleri durdurur, piyasadan kapatır, kalan emirleri iptal eder.',
              '**Çevir** (Flip) — iki kat büyüklükte tek bir piyasa emri: long, short’a döner.',
              '**Bir kısmını kapat** — tek dokunuşla %25, %50 veya %75.',
            ],
          },
        ],
      },
      { h2: 'Scalping masası ve kısayol tuşları', id: 'scalp' },
      { p: '**Scalping masası** olağan defterin yerine scalper’ın defterini koyar. Kısayol tuşları siz açana kadar kapalıdır.' },
      {
        more: 'Masa, her tuş ve Scalp Guard',
        body: [
          { p: 'Masa, defteri Hyperliquid’in kendi tick’inde ve her fiyattaki işlemlerle birlikte gösterir; yanında görünür derinlik, büyük işlemlerin akışı ve işlem sayısına göre çubuklardan oluşan bir grafik vardır. Kısayol tuşları yalnızca tek tıkla işlem açıkken emir gönderir:' },
          {
            table: {
              head: ['Tuş', 'Eylem'],
              rows: [
                ['B / S', 'Takipli al / Takipli sat'],
                ['C', 'Takibi durdur'],
                ['F · R · E · H', 'Sıfırla · çevir · başabaş · yarısını kapat'],
                ['X', 'Piyasadaki emirleri iptal et'],
                ['Shift B / Shift S', 'Scalping masasında piyasa emri (defter 1 saniyeden eskiyse reddedilir)'],
                ['Shift C · Shift X', 'Kapat · tümünü iptal et'],
              ],
            },
          },
          { p: '**Scalp Guard** gerektiğinde sizi yavaşlatır: dakikada en fazla 30 emir, art arda 3 zarardan sonra 5 dakikalık mola, %0,1’i aşan spread’e emir yok.' },
        ],
      },
      { h2: 'Fiyat merdiveni', id: 'ladder' },
      { p: 'Scalping masasında, grafiğin yanında bir fiyat merdiveni: bir satıra tıklayın, oraya emir panelindeki büyüklükte bir limit emir konsun.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Merdiven (DOM), Hyperliquid’in tick’indeki her fiyatı, orada bekleyen büyüklükle birlikte listeler. Bir satırın alış veya satış tarafına tıklamak, o fiyattan emir panelindeki büyüklükte bir limit emir hazırlar: onay ekranını açar ya da tek tıkla işlem açıksa hemen gönderir; Demo işlemde demo hesapta işlem yapar.' },
          { p: 'Merdiven açıkken yanındaki blokta tam defter ve işlemler ayrı sekmelerdedir: blok defterle açılır ve seçtiğiniz sekmeyi hatırlar.' },
          { p: 'Yan yana birkaç piyasa: [Birkaç piyasa](/docs/tools#multi). Bir tıklamanın süresi ve en iyi fiyata tuşlar: [Masada hız](/docs/tools#speed). Windows uygulamasında masa: [Telefon ve uygulamalar](/docs/apps#desktop).' },
        ],
      },
      { h2: 'Birkaç piyasa', id: 'multi' },
      { p: 'Scalp masasında yan yana en fazla dört sabitlenmiş piyasa; her birinin kendi defteri ve işlemleri var.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Bir piyasanın başlığındaki **Sabitle** onu masada tutar: grafiğin üstünden başka bir piyasa seçin ve onu da sabitleyin, en fazla dört. Her birinin Hyperliquid adımında, her fiyattaki işlemleriyle kendi defteri ve kendi işlem akışı vardır. Liste bu cihazda kalır; her sekmede ve pencerede aynıdır.' },
          { p: 'Bir piyasa **Grafikte**: grafik, fiyat merdiveni, emir paneli ve kısayollar onda işlem yapar. Başka bir piyasanın adına, defterine ya da işlemlerine tıklayarak onu grafiğe getirin; tek tıkla işlem açıkken yalnızca adına tıklamak ya da çift tıklamak getirir.' },
          {
            ul: [
              'Emir sonra her zamanki yoldan gider: grafiğin kartı, ardından onay ekranı ya da tek tıkla hemen; değişimden sonraki bir saniye pozisyon açan, kapatan ya da her şeyi iptal eden kısayollar bekler.',
              'Grafikte olmayan bir piyasanın içinde yalnızca Esc ile terminalin iptal (çıkışlar kalır) ve takibi durdurma kısayolları çalışır, grafikteki piyasada; stopunu ve kâr al emrini de kaldıracak Shift X ile pozisyon açan ve kapatan kısayollar hiçbir şey yapmaz.',
            ],
          },
          { p: 'Windows uygulamasında her masa penceresinin grafikte kendi piyasası ve aynı sabitlenmiş piyasaları vardır. Sabitlenmiş defterler canlı akıştan gelir; sekme gizliyken sabitlenmiş piyasalar durur. Hyperliquid’in artık listelemediği bir piyasa yalnızca adı ve «Sabitlemeyi kaldır» ile kalır.' },
        ],
      },
      { h2: 'Masada hız', id: 'speed' },
      { p: 'En iyi alış ya da satış fiyatına emir koyan tuşlar ve bir tıklamanın Hyperliquid’e ulaşma süresi, tarayıcınızda ölçülür.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: '**Q** en iyi alış fiyatından alır, **W** en iyi satış fiyatından satar: emir panelindeki büyüklükte, onun kaldıracıyla, TP ve SL olmadan sadece maker bir limit emir. Sadece maker emir defterde bekler ya da iptal edilir; asla likidite almaz, bu yüzden RXN ondan ücret almaz. Her kısayol tuşu gibi yalnızca tek tıkla işlem açıkken gönderir. Q ve W yeni bir tuş setiyle gelir; tuşlarınız zaten açıksa onları **?** altında atayın ya da **Varsayılanlar**’a basın. Demo’da kısayol tuşları kapalıdır: onun emir panelinde yoktur.' },
          { p: 'Scalp masasının defterinin üstünde **Tık → Hyperliquid**, son yeni emrinizin onu gönderen tıklama ya da tuştan Hyperliquid’in yanıtına kadar ne kadar sürdüğünü ve bu sekmedeki son 20 emrin medyanını gösterir.' },
          {
            ul: [
              'Ölçülenler: emir panelinden, grafikten, fiyat merdiveninden ve Q ile W tuşlarından gönderilen emirler ile takibin ilk emri.',
              'Ölçülmeyenler: kapanışlar, pozisyon çevirme, iptaller, TP/SL ve tıklamayla yanıtı arasında Hyperliquid’e başka herhangi bir işlem giden emir (takibin hareketi, Guard, bir kapanış).',
              '**i** arkasında: bunun ne kadarı burada geçti (kontroller, hesabın okunması, imza), ne kadarı Hyperliquid’e gidip gelmede.',
              'Sayılar tarayıcınızda kalır. Demo emirleri kâğıt üzerinde kalır ve ölçülmez.',
            ],
          },
          { p: 'Piyasa emrini öne almak için Hyperliquid’e ücret ödemek: [Emir önceliği](/docs/fees#priority).' },
        ],
      },
      { h2: 'İşlem merdivenleri', id: 'dom' },
      { p: 'Scalping masasında yan yana emir defterleri: sol tuş alır, sağ tuş satar.' },
      {
        more: 'Fare, tuşlar ve korumalar',
        body: [
          { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!dom' },
          {
            table: {
              head: ['Merdivende', 'Tuş = yön (varsayılan)', 'Sütun = yön'],
              rows: [
                ['Al ya da sat', 'Sol alır, sağ satar; satırın her yerinde', 'Al ya da Sat sütununa tık'],
                ['Limit ya da piyasa', 'Makastan önce o fiyattan sadece maker limit; ötesinde piyasadan', 'Sadece maker limit; Shift+tık piyasadan'],
                ['İptal', 'Emrinizin yanındaki çarpı ya da satırda tekerlek', 'Sağ tık, tekerlek, Delete ya da çarpı'],
                ['V + tık', 'Stop emri: en iyi satış fiyatının üstünde alış, en iyi alış fiyatının altında satış', 'Aynısı, yönü sütuna göre'],
                ['C + tık', 'Tüm pozisyon için Kâr Al ya da Zarar Durdur, satırın fiyatın hangi tarafında olduğuna göre', 'Aynısı'],
                ['Sürükle', 'Limitiniz, Kâr Al ya da Zarar Durdur emriniz bıraktığınız satıra taşınır', 'Aynısı'],
              ],
            },
          },
          { p: 'Yöntemi masaya ilk girişinizde ya da daha sonra masanın ayarlarından seçin. Her merdivenin üstünde, 1–5 tuşlarıyla dolar ya da coin cinsinden beş çalışma hacmi durur; değiştirmek için birine çift tıklayın. Kaldıraç ve marjin emir panelinden ya da pozisyonunuzdan gelir. Sadece maker limit RXN’e hiçbir şey ödemez; piyasa emri ve stop, elle verilen bir emrin ücretini öder.' },
          { p: 'Tuşlar imlecin altındaki merdivende çalışır: **T** ve **Y** piyasadan, **A** ve **S** en iyi fiyattan, **F** kapatır, **X** tümünü iptal eder, **Z** fiyata döner, **+** ve **−** adımı değiştirir, **V** ve **C** tıkla birlikte basılı tutulur. Onları masadaki **Kısayollar** altında ya da **?** altında değiştirin. Tarayıcının kendine ayırdığı tuşlar — Ctrl, Alt ya da Cmd ile, F1–F12, Boşluk, Enter, Tab — sunulmaz.' },
          { p: 'Her merdiven 1080p ekranda 40 ve daha fazla satır gösterir; satırlar imlecin altında yerinde durur. Yanlarında akış vardır: her taker emri, kendi fiyatında bir daire. Altlarında: satırın en iyi fiyattan ne kadar uzak olduğu ve tıkın ne vereceği, ücreti, likidasyonu ve riskiyle. En altta: pozisyonunuz, dolar, yüzde ve tick olarak PnL’i, ayrıca **Kapat**, **Çevir**, **Tümünü iptal** ve Guard.' },
          { p: 'Siz **Tıklamayla işlem** düğmesini açana kadar tıklamalar bir cihazda işlem yapmaz. Tek tıkla işlem kapalıyken her emir onay ister ve onay defteri yeniden kontrol eder. Bir tık asla bir tık için limitinizden fazlasını göndermez; siz değiştirmedikçe bu limit $2.500’dür.' },
          { p: 'Masa, adresinizin Hyperliquid isteklerini sayar — 10.000 ve işlem gören her dolar için bir tane — ve 2.000’in altına inince uyarır; son 200’ü kapatmak için ayrılır. Bir saniyeden eski defterden hiçbir şey verilmez ya da taşınmaz ve bir tık bir emir gönderir.' },
          { p: 'Her merdivenin başı en iyi fiyatlarının yaşını ve yanında derinliğinin yaşını gösterir: her merdivenin derinliği her saniye ya da birkaç saniyede bir yeniden okunur. Kendi emrinize ya da işaretinize basmak asla emir vermez; merdivenin dışında bırakılan sürükleme hiçbir şeyi taşımaz. Alttaki dolar ve yüzde ücretlerden sonradır; Kapat ve Çevir ancak hesabınız bunu gösterince tamam der.' },
          { p: 'En iyi fiyatı kıpırdamayan sakin bir piyasa, bağlantı canlı kaldıkça canlı kalır: fiyatları Hyperliquid’in son haberinden sayılır ve C, Kâr Al ya da Zarar Durdur’u yalnızca canlı fiyatlardan koyar.' },
          { p: '**Grafik** grafiği katlar; **Emir paneli** tam emir panelini açar. Birden fazla piyasa sabitlendiğinde her birinin kendi merdiveni olur ve bir tık grafiği kaydırmadan o merdivenin piyasasında işlem yapar. Demo’da masa demo hesabında işlem yapar. Telefonda yoktur: merdivenler bilgisayar içindir.' },
          { p: 'Her merdiven kendi penceresidir: başından sürükleyin, diğerlerine yapıştırın, uzatın, tam ekrana ya da başka bir monitöre taşıyın. Masa satırındaki **+ Merdiven** herhangi bir piyasanın merdivenini ekler; **Yan yana** onları yeniden yan yana dizer; bir merdivenin penceresini kapatmak piyasasının sabitlemesini kaldırır. Ayrı bir tarayıcı penceresindeki merdiven yalnızca defteri gösterir: işlemi masanın penceresinden yapın.' },
        ],
      },
      { h2: 'Grid', id: 'grid' },
      { p: 'İki fiyat arasında, her birinde bir emir duran çizgiler: long grid bir çizgide alır, bir üst çizgide satar.' },
      { note: 'Canlı grid rxn.gg’de açık değil: Demo işlemde, canlı fiyatlarda ve parasız çalışır.', tone: 'off', when: '!grid' },
      { note: 'Bu sitede grid gerçek hesapta da işlem yapar, en fazla 2 grid: **Botlar** bölümünden başlatın.', tone: 'info', when: 'grid' },
      {
        more: 'Çizgiler, kaldıraç ve ne zaman durur',
        body: [
          { p: 'Short grid, long gridin tersini yapar. 3 ile 41 arası çizgi, aritmetik veya geometrik aralık, Hyperliquid’in 10 $ alt sınırından başlayarak emir başına istediğiniz tutarı ve piyasanın kendi üst sınırına kadar istediğiniz tam sayı kaldıracı seçersiniz; marjin izoledir (siz seçene kadar 2×).' },
          {
            ul: [
              'Bu kaldıraç stoptan önce bir likidasyon getiriyorsa panel bunu başlamadan önce söyler: fiyat aralığı geçerken pozisyonun nerede ve kaç emirden sonra likide olacağını ve stopun fiyatını.',
              'Her dolum kendi marjinini ekler, bu yüzden gridin bir kısmı tam gridden daha önce likide olur; stop hiç tetiklenmez ve en kötü durum o emirlerin marjinini kaybetmektir. Pozisyonu likide olan grid sona erer ve emirlerini kaldırır.',
              'Zarar bütçesine ulaşıldığında, serbest marjin belirlenen tabana indiğinde veya **Gridi durdur**’a bastığınızda kendiliğinden durur. Fiyat aralıktan çıkınca aralığı kaydırır: [Grid fiyatı izler](/docs/tools#grid-follow).',
              'Sonuç; kapanan çiftleri, işaret fiyatından açık pozisyonu, fonlamayı ve her ücreti hesaba katar.',
            ],
          },
          { p: 'Gerçek hesapta grid, Hyperliquid’deki test çalışmasını ve sahibin onayını bekliyor.', when: '!grid' },
          { p: 'Gerçek hesapta çizgiler sadece maker, kapatma emirleri sadece azaltan olur ve likide edilebiliyorsa pozisyonda Guard durur.', when: 'grid' },
        ],
      },
      { h2: 'Grid fiyatı izler', id: 'grid-follow' },
      { p: 'Aralık dışında grid, aralığı kendiliğinden yeni fiyata kaydırır.' },
      {
        more: 'Nasıl kayar',
        body: [
          { p: 'Demoda aralık fiyatı izler. Canlı grid, Hyperliquid’deki denemeye kadar aralığın dışında yine durur.', when: '!gridFollow' },
          { p: 'Bu sitede canlı grid de fiyatı izler.', when: 'gridFollow' },
          { p: '**Uzak uçtan çıkış** — long grid aralığının üstünde, short grid altında. Orada hiçbir şey tutmaz: her çift yol boyunca kapandı. Fiyat ucun ötesinde {gridPause} dakika kalırsa grid emirlerini kaldırır ve aralığı fiyatın çevresine kurar: aynı çizgiler, aralık ve genişlik, emir başına aynı dolar, aynı en büyük pozisyon; zarar sınırından kalan, en kötü durumlarını karşılamazsa daha az emir.' },
          { p: '**Zarar durdurdan çıkış** — long grid aralığının altında, short grid üstünde. Önce zarar durdur çalışır, hemen: grid pozisyonu piyasadan kapatır, ardından emirlerini kaldırır. {gridPause} dakika sonra yeni bir aralık kurar; yalnızca zarar sınırından bir şey kaldıysa ve yalnızca kalandan: en kötü durumu sığmazsa yeni aralıkta daha az emir olur. Hiçbir şey kalmadıysa grid biter.' },
          { p: '**Testereye karşı** — ucun ötesine geçip bekleme bitmeden geri dönen fiyat hiçbir şeyi kaydırmaz. 24 saatte en çok {gridPerDay} kaydırma: bu sınırda grid olduğu yerde bekler ve ne zamana kadar beklediğini söyler; zarar durdur yine hemen çalışır.' },
          { p: '**Yalnızca kendi payı** — grid yalnızca kendi tuttuğunu kapatır, fazlasını değil. Zarar sınırında da tuttuğunu kapatır ve biter. Bir kapanıştan sonra elinde bir şey kalmadığında, o piyasada sizin açtığınız pozisyon sizindir: grid durur ve ona dokunmaz.' },
          { p: '**Her kaydırma söylenir** — grid panelinde tek cümleyle ve **Ayrıntılar** altındaki kaydırma listesinde: ne zaman, hangi yöne, önce zarar durdurun çalışıp çalışmadığı, yeni aralık.' },
          { p: 'Kurallar demoda ve canlıda aynıdır ve RXN açıkken çalışır.' },
        ],
      },
      { h2: 'İstek bütçesi', id: 'budget' },
      { p: 'Hyperliquid bir adresin gönderebileceği emirleri sınırlar; RXN, Guard ve Panik her zaman geçsin diye bir yedek tutar.' },
      {
        more: 'Rakamlar',
        body: [{ p: 'Hyperliquid, işlem gören her 1 USDC için bir istek, artı 10.000, sonra her 10 saniyede bir istek hakkı verir. Algoritmalar bu bütçeyi harcar; bu yüzden RXN, Guard ve Panik için 200 isteklik bir yedek tutar: çıkış yolu için her zaman yer kalır.' }],
      },
    ],
  },

  portfolio: {
    title: 'Portföy',
    description: 'RXN’de portföyünüz: Hyperliquid gerçekleşmelerinden geçmiş ve PnL, sonuç kartları, ücret sayacı, işlem dekontları, algoritma günlüğü ve ekip alanları.',
    lead: 'Hesabınızın yaptığı her şey, Hyperliquid kaydından: pozisyonlar, geçmiş, ücretler, fonlama, sonuçlar.',
    blocks: [
      {
        steps: [
          { title: 'Portföyünüzü açın', text: '[rxn.gg/portfolio](/portfolio) adresinde: her bakiye, pozisyon ve işlem.' },
          { title: 'Ne ödediğinizi görün', text: 'Hacminizin ve net sonucunuzun yanında ücretler ve fonlama.' },
          { title: 'Bir sonucu paylaşın', text: 'Bir işlemin veya bir dönemin kartı; dolar tutarları gizli.' },
        ],
      },
      {
        flow: [
          { title: 'Hyperliquid', text: 'Her gerçekleşme, ücret ve fonlama ödemesi zincirde.' },
          { title: 'RXN okur', text: 'Doğrudan borsadan, sizin adresiniz için.' },
          { title: 'Portföyünüz', text: 'Geçmiş, sonuçlar ve kartlar, tarayıcınızda.' },
        ],
        caption: 'Zararlar da kazançlar gibi gösterilir.',
      },
      { h2: 'Pozisyonlar ve geçmiş', id: 'history' },
      { p: 'Değer, PnL, pozisyonlar, emirler, işlemler, fonlama, yatırma ve çekmeler — her biri Hyperliquid’den okunur.' },
      {
        more: 'Neler, nasıl sayılır',
        body: [
          {
            shot: 'portfolio',
            caption: 'Bir adres için rxn.gg/portfolio: 30 günlük değeri ve sonucu, kurallarınız ve ilk likidasyona kalan pay.',
            alt: 'Bir cüzdanın RXN portföy sayfası: 30 günde hesap değeri, PnL, hacim ve en derin düşüş, değer grafiği, Kurallarım satırı ve Risk paneli — ilk likidasyondan önce yalnızca BTC’nin ne kadar hareket edebileceği; maruziyet, net ve günlük fonlamayla.',
          },
          { p: '[rxn.gg/portfolio](/portfolio) üzerindeki her şey cüzdan adresiniz için Hyperliquid’den okunur: her işlem ücretiyle, her fonlama ödemesi, her yatırma ve çekim. PnL, hesap değerinin dönem içindeki değişimidir; açık pozisyonlar dahil, yatırma ve çekimler hariç. Ücret ölçerdeki net sonuç yalnızca kapanan işlemleri sayar. Hacim Hyperliquid’in kendi rakamıdır ve gösterildiği her yerde aynıdır. Grafik, Hyperliquid’in bir noktasından diğerine basamaklarla ilerler; ölçeği ve imleç ya da parmağınızın altındaki değeri vardır. Henüz cüzdan yok mu: **Örneği gör** uydurma ve öyle işaretlenmiş bir hesap açar.' },
        ],
      },
      { h2: 'Bir sonucu paylaşın', id: 'share' },
      { p: '**Paylaş**, bir pozisyonu, kapanmış bir işlemi veya bir dönemi karta dönüştürür. Dolar tutarları siz açana kadar gizli kalır.' },
      {
        more: 'Kart neyi gösterir',
        body: [{ p: 'Bir işlemin kartı piyasayı, yönü ve ücretler sonrası yüzde getiriyi gösterir; fiyatlar ve dolar tutarları yalnızca siz açarsanız görünür. Bir dönemin kartı, seçtiğiniz tarihlerde hesabın, bir algoritmanın veya bir ajanın sonucunu gösterir. Kartlar tarayıcınızda çizilir: RXN’in sunucusu işlemi asla görmez.' }],
      },
      { h2: 'İşlem tekrarı', id: 'replay' },
      { p: 'Kapanan işleminiz kendi bağlantısında grafikte oynatılır. [Portföy](/portfolio) → İşlemler’de **Tekrar**’a basın.' },
      {
        more: 'Bir tekrar neyi gösterir ve neyi saklar',
        body: [
          {
            ul: [
              '**Hyperliquid’den okunur** — RXN sunucusu işlemin dolumlarını, fonlamasını ve emirlerini kendisi okur: tekrar gerçek işlemdir, bir resmi değil. Hyperliquid bir hesabın son 2.000 emrini saklar: daha eski bir işlemde sayfa stop’unun bilinmediğini söyler.',
              '**Cüzdanınız imzalar** — işlemin size ait olduğunu ve bağlantının neyi gösterdiğini, yalnızca sözcüklerle: zincir işlemi yok, onay yok, gas yok. Tekrar sizin adınıza konuşur; bu yüzden işleminizden başka kimse tekrar oluşturamaz.',
              '**Cüzdanınızın adı geçmez**, siz açmadıkça; dolar tutarları da gizli kalır. Ama Hyperliquid dolumları herkese açıktır: işlemin fiyatları ve saatlerinden cüzdanı herkes bulabilir.',
              '**Sonuç** ücretler ve fonlama sonrasıdır; giriş fiyatındaki en büyük pozisyonun yüzdesi olarak.',
              '**Bağlantı sizindir** — bir yıl kalır; onu oluşturan tarayıcıda sayfasından silebilirsiniz. X ve Telegram kartını gösterir.',
            ],
          },
        ],
      },
      { h2: 'Yayın modu', id: 'stream' },
      { p: 'Hesabınızın OBS için canlı katmanı: yüzde olarak açık pozisyonlar, merdiven ve son işlemleriniz.', when: 'stream' },
      {
        when: 'stream',
        more: 'OBS’e nasıl eklenir',
        body: [
          {
            ol: [
              'Terminalde piyasanın yanındaki anten simgesine, **Yayın** düğmesine basın; ardından **İmzala ve bağlantı oluştur** deyin. Cüzdanınız yalnızca sözcükleri imzalar: işlem yok, onay yok, gas yok.',
              'Bağlantıyı kopyalayın. OBS’te bir tarayıcı kaynağı ekleyin ve bağlantıyı adresi olarak yapıştırın.',
              'Genişliği ve yüksekliği ayarlayın: yatay yayın için 1920 × 1080, dikey yayın için 1080 × 1920. Arka plan saydamdır: yalnızca kartlar görünür.',
            ],
          },
          {
            ul: [
              '**Büyüklükleri, dolarları ve cüzdanı gizle** baştan açıktır: görüntüde piyasalar, yönler ve yüzdeler var — büyüklük, dolar, giriş, kaldıraç ve cüzdan yok, işlem saatleri yalnızca dakikaya kadar. Merdiven emirlerinizi yönüyle, büyüklükleri olmadan işaretler. Hyperliquid’in herkese açık işlem akışı her işlemin iki cüzdanını da gösterir; katmandaki işlemlerden birkaçını piyasa, yön ve dakikaya göre eşleştirmek yine de cüzdanınıza götürebilir. Anahtar kapalıyken görüntüye büyüklükler, dolarlar, giriş, kaldıraç, tam saatler ve kısaltılmış cüzdan eklenir.',
              '**Canlı** — RXN’in sunucusu hesabınızı adresinizle Hyperliquid’in herkese açık verilerinden, anahtarsız okur: pozisyonlar ve emir defteri 3 saniyede bir, emirler 30 saniyede bir, yeni bir işlem genellikle 10 saniye, en geç bir dakika içinde. Katman görüntüsünü 2 saniyede bir sunucudan ister; bağlantının arkasındaki sayfa cüzdan adresinizi hiç almaz. İşlemler kimlikleriyle tutulur: hiçbiri kaçmaz ya da iki kez görünmez.',
              '**Canlı · daha yavaş** — aynı anda çok sayıda katman canlıyken RXN, hepsi sığsın diye her birini daha seyrek okur: görüntü ekranda kalır, o hızla ilerler ve bunu söyler.',
              'Bir pozisyonun **yüzdesi**, Pozisyonlar’daki gibi komisyonlardan önceki teminat getirisidir; kapanan bir işlem de aynısını, açıkken RXN’in gördüğü kaldıraçla gösterir.',
              '**Ortaklar** — bir ortaklık kodunuz varsa görüntüde onun QR kodu ve kodlu kısa bağlantınız rxn.gg/r/ yer alır.',
              '**Hesap başına tek bağlantı** — bir yayın anahtarı gibi kendinize saklayın; terminal onu siz tıklayana kadar gizli gösterir. Anahtar onu yerinde değiştirir ve birkaç saniyede katmana ulaşır, **Bağlantıyı kapat** katmanı birkaç saniyede boşaltır ve yeni bir bağlantı öncekini kapatır.',
            ],
          },
        ],
      },
      { h2: 'Ücret sayacı ve haftanız', id: 'fee-meter' },
      { p: 'Son hacminiz, ücretleriniz, fonlamanız ve net sonucunuz tek bakışta — ve son 7 gününüz: günlük işlem, maker ve taker, Guard’ın devreye girmesi.' },
      {
        more: 'Neyi sayar',
        body: [
          {
            ul: [
              '**Ücretler, fonlama, net** — işlemlerden, yalnızca kapananlar, RXN ve Hyperliquid ücreti ayrı; **hacim** — Hyperliquid’in kendi rakamı, hesap değerinizin yanındakiyle aynı.',
              '**Hafta** — günlük işlem sayısı, maker ve taker payı, Guard’ın kaç kez devreye girdiği.',
              '**Yalnızca olgular** — skor yok, tavsiye yok.',
            ],
          },
        ],
      },
      { h2: 'İşlem dekontu', id: 'receipt' },
      { p: 'Her emirden sonra, emir panelinin söz verdiği ile gerçekleşen yan yana: fiyat, kayma, ücretler ve fark.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Bastığınız anda terminal, emir panelinin gösterdiğini saklar: beklenen ortalama fiyat, kayma, Hyperliquid ve RXN ücretleri, likidasyon — emrin id’siyle, yalnızca cihazınızda. Emir gerçekleşince dekont gerçekleşmeleri yanına koyar ve farkın nereden geldiğini söyler.' },
          {
            ul: [
              '**Nerede** — geçmişte emrin yanında, terminalin **Günlük** bölümünde ve [rxn.gg/portfolio](/portfolio) sayfasındaki **Günlük** sekmesinde.',
              '**Fark nereden** — basış ile gerçekleşme arasında defter hareket etti, emrin beklenenden büyük kısmı defterden aldı ya da defterde bekledi, veya yalnızca bir kısmı gerçekleşti. Bastıktan sonra taşıdığınız bir emir yalnızca ücretleriyle karşılaştırılır.',
              '**Yalnızca gerçekleşmelerden** — gerçekleşen kısım gerçekleşmelerle kuruşuna kadar tutar; daha pahalı bir gerçekleşme, daha ucuzu kadar açık söylenir.',
              '**Söz yoksa söylenir** — pozisyondan kapatma, başka uygulama veya cihazdan bir emir, Guard’ın stop’u, kâr al veya zarar durdur, bir algoritmanın ya da ajanın emri: yalnızca gerçekleşmeler.',
              '**Fonlama** emre değil pozisyona aittir: geçmişinizde ve ücret sayacında kalır.',
            ],
          },
        ],
      },
      { h2: 'Algoritma günlüğü', id: 'journal' },
      { p: 'Takip, Kademeli, TWAP, grid veya botun her çalıştırması: plan, emirlerinden gerçekleşenin yanında.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Bir algoritma başladığında terminal planını cihazınızda saklar: boyut, en kötü fiyat, defterin orta fiyatı ve emir panelinin onun için hesapladığı tam fiyat. Verdiği her emir kendi id’siyle kaydedilir ve gerçekleşmeleri Hyperliquid’de bu id ile bulunur.' },
          {
            ul: [
              '**Nerede** — terminalin **Günlük** bölümündeki ve [rxn.gg/portfolio](/portfolio) sayfasındaki **Günlük** sekmesindeki **Algoritmalar** listesi. Bir algoritma emrinin dekontu onun çalıştırmasını açar.',
              '**Gerçekleşen** — her emir ve defterle nasıl buluştuğu, maker ve taker payları, başlangıçtaki orta fiyata göre ortalama fiyat, Hyperliquid ve RXN ücretleri, kuruşuna kadar.',
              '**Kontrol** — emirlerinin gerçekleşmeleri, Hyperliquid’in algoritmanın etiketiyle işaretlediği gerçekleşmelerin yanına konur. Farklıysalar sayfa ne kadar farklı olduklarını söyler.',
              '**Yarıda kesildiyse söylenir** — takip sayfada çalışır. Sayfa kapanırsa çalıştırması yarıda kesilmiş olarak gösterilir, asla tamamlanmış olarak değil. Hyperliquid’in TWAP’ı ve kademeli emirler Hyperliquid’de yaşar.',
              '**Demoda** — Takip ve TWAP demo parayla, aynı günlükle; botlar ve gridler de orada. Demo kapalıyken çalıştırma bekler, demo yeniden açılınca devam eder; hesabı sıfırlamak onu bitirir.',
              '**Size özel** — çalıştırmalar bu tarayıcıda kalır ve her biri CSV olarak kaydedilebilir. Sunucuya hiçbir şey gönderilmez.',
            ],
          },
        ],
      },
      { h2: 'İşlem günlüğü', id: 'trader-journal' },
      { p: 'İşlemleriniz ve haftanız.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { note: 'İşlem günlüğü bu sitede henüz açılmadı.', tone: 'off', when: '!journal' },
          { p: '[rxn.gg/portfolio](/portfolio) sayfasındaki **Günlük** sekmesinde RXN, Hyperliquid’deki gerçekleşmelerinizi okur ve kendiniz açtığınız her işlemi — RXN’de ya da başka bir uygulamada — açıldığı anda piyasanın gösterdikleriyle yeniden kurar.' },
          {
            ul: [
              '**Girişte** — Hyperliquid mumlarından 1 saat, 4 saat ve 1 gün trendi, fiyat, o saatin fonlaması ve [RXN Haberler](/news) üzerinden o saatin en fazla üç başlığı, her biri kaynaklarıyla.',
              '**Planınız** — biletten planla açtığınız bir işlem onu saklar: neden girdiğiniz, stopunuz ve ne kadar riske girdiğiniz, emri gönderdiğinizde bilette olduğu gibi. Bu tarayıcıda, cüzdana göre kalır.',
              '**Notunuz** — bir işleme kendi tek satırınız. Bu tarayıcıda, cüzdana göre kalır; sunucuya hiçbir şey gönderilmez.',
              '**Tekrar** — kapanan bir işlem, işlem geçmişindeki gibi kendi [tekrarını](/docs/portfolio#replay) açar.',
              '**Hafta** — bu hafta kapanan işlemler, cihazınızın saatine göre pazartesiden pazara: üç zaman diliminde de trend yönünde, üçünde de trende karşı ve Guard aynı piyasayı ve yönü 6 saat içinde iki kez kapattıktan sonra açılanlar. Her biri bir sayı ve ücretler ile fonlamadan sonraki net sonuç; planlar olduğunda uyulan ve bozulan planlar. Pozisyon planın büyüklüğünü aşarsa ya da işlem riskinin 1,5 katından fazla kaybederse plan bozulur. Büyüklükle bozulan plan haftayı hiç bekletmez: fonlama ne olursa olsun bozulmuştur ve «Plan bozuldu» altındaki net, fonlaması okununca güncellenir. Bu haftanın, sonucu fonlamayla hâlâ değişebilecek herhangi bir planlı işleminin (uyulan ya da zararla bozulan plan) fonlaması yüklenirken, uyulan ve bozulan planlar — büyüklükle bozulanlar da — değişebilecek bir sonuç yerine «fonlama yüklenince» gösterir.',
              '**Sayılmayanlar** — 30 günden önce ya da Hyperliquid’in verdiği son 2.000 gerçekleşmenin en eskisinden önce açılan işlem günlükte yoktur ve hafta, kapanan işlemlerinden kaçının bu yüzden sayılmadığını söyler. Her sonuç, ücretlerden ve işlemin açık kaldığı saatlerin fonlamasından sonradır; İşlem geçmişi gerçekleşmeleri fonlama hariç gösterir. Fonlaması yüklenmeyen işlemde «fonlama hariç» yazar.',
              '**HIP-3** — xyz, io, para ya da mkts üzerindeki bir işlem fonlamasını diğerleri gibi taşır. Başka bir HIP-3 dex’inde Hyperliquid fonlamayı tam vermez: böyle bir işlem yalnızca ücretlerden sonradır; satırında «fonlama hariç», açıldığında «Hyperliquid bu piyasanın fonlamasını tam vermiyor» yazar.',
              '**Yalnızca gerçekler** — trend, fiyatın yaptığıdır; bir tahmin değildir. Puan yok, tavsiye yok.',
            ],
          },
        ],
      },
      { h2: 'Günlük', id: 'journal-page' },
      { p: 'Her işlem bütünüyle, grafiğiyle birlikte.' },
      {
        more: 'Ayrıntılar',
        body: [
          { note: 'Günlük sayfası bu sitede henüz açılmadı.', tone: 'off', when: '!journalPage' },
          { p: '[rxn.gg/journal](/journal) menüde Piyasalar’ın yanında, telefonda ise Ben bölümünde, hesabınızın hemen altında durur. Gerçek ve demo ayrıdır: demo için cüzdan gerekmez.' },
          {
            ul: [
              '**Bütün bir işlem** — RXN her işlemi Hyperliquid’deki dolumlarınızdan kurar: ilk dolumdan pozisyonu sıfıra döndüren doluma kadar; eklemeler, kısmi kapanışlar ve sıfırın ötesine yön değiştirme dahil. İşlem kapandığı anda görünür.',
              '**Grafiği** — terminalin kendi grafiği, işlemden biraz sonra durdurulmuş, araçlarıyla birlikte: her dolum büyüklüğüyle, ortalama giriş, ve stop ile hedef — her birinin konduğu andan kalktığı ana kadar.',
              '**Çizgileriniz** — kapanışa kadar o piyasada çizdiğiniz çizgiler, fonlama ödemeleri ve işlemin açık kaldığı süreyle birlikte işlemin grafiğinde durur. Kartta çizdiğiniz bir seviye işlemle birlikte kalır.',
              '**Saniyeler** — 15 dakikadan kısa bir işlem için RXN, işlem sayfasının işlem açıkken aldığı bir saniyelik mumları 2 dakika öncesinden 2 dakika sonrasına kadar saklar. Hyperliquid bir dakikadan ince veri vermez: sayfa kapalıysa ya da başka bir cihazsa kart bunu söyler ve dakikaları gösterir.',
              '**Seyri** — grafiğin altında, işlemin her an ne kadar kârda ve zararda olduğu, her birinin en fazlası zamanıyla ve çıkıştan sonra fiyatın ne yaptığı — örneğin hedefinizin ne zaman gerçekleşeceği.',
              '**Parası** — masraflar öncesi; Hyperliquid ücreti, uygulama ücreti ve fonlama ayrı ayrı; sonra masraflar sonrası, Hyperliquid’in yazdığı gibi sentine kadar. Bu cihaz sakladıysa biletteki fiyata göre kayma ve masrafları karşılamak için fiyatın ne kadar hareket etmesi gerektiği.',
              '**Fonlaması** — işlemin açık kaldığı her saatin fonlaması. Okunana kadar işlem «Yalnızca ücret sonrası» ve nedenini yazar: birkaç dakika önce kapandı; henüz tam okunmadı ve sonraki ziyaret devam eder; ya da Hyperliquid’in artık vermediği gerçekleşmelerden saklandı.',
              '**HIP-3** — xyz, io, para ve mkts üzerinde fonlama Hyperliquid’in kendi piyasalarındaki gibi sayılır. Başka bir HIP-3 dex’indeki işlem yalnızca ücret sonrasıdır ve Hyperliquid’in fonlamasını tam vermediğini söyler.',
              '**Plan ve gerçekleşen** — biletten planla açılan bir işlem onu saklar: neden, stop, hedef ve risk. R, sonucun o riskin birimleriyle ifadesidir; bilinen bir risk yoksa R de yoktur.',
              '**Emirlerinizden gerçekler** — planın ötesinde ekleme; stopun yaklaştırılması, başabaşa taşınması ya da uzaklaştırılması; stopla, hedefte ya da hedeften önce elle kapanış.',
              '**Notlarınız** — tek dokunuşla giriş ve çıkış nedenleri ve kendi nedenleriniz, bir satır, beş üzerinden bir puan ve akılda tutulacaklar. Notlar bu tarayıcıda durur; tüm cihazlarınızda — [Tüm cihazlarda notlar](/docs/portfolio#journal-notes).',
              '**Rakamlar** — 7 gün, 30 gün ya da tümü için: masraflar sonrası sonuç, kârlı işlemlerin payı, ortalama kâr ve zarar, her bir dolar zarar başına kâr, en derin düşüş, birikimli sonuç ve ayın her günü.',
              '**Yalnızca gerçekler** — saatler yerel saatinize göredir. Puan yok, tavsiye yok; zarar da kâr kadar açıkça gösterilir.',
              '**Emir defteri anlık görüntüsü (DOM)** — giriş ve çıkış anındaki canlı Hyperliquid L2 defterini kaydeder ve işlem tekrarıyla eşzamanlayarak derinliği, makası ve likidite duvarlarını gösterir.',
              '**İşlem kartı** — net sonuç, açık maliyetler, strateji sürüm etiketi ve giriş defteri alış oranıyla 1200×675 PNG kartı tek tıkla indirin veya panoya kopyalayın.',
              '**Canlı, Demo ve Replay** — gerçek işlemler, Demo ve Replay pratiği ayrı tutulur; antrenman seansları canlı istatistiklerinize asla karışmaz.',
            ],
          },
        ],
      },
      { h2: 'Nerede para kaybediyorsunuz', id: 'journal-insight' },
      { p: 'Size para kaybettirenler.' },
      {
        more: 'Ayrıntılar',
        body: [
          { note: 'Günlüğün bu bölümü bu sitede henüz açılmadı.', tone: 'off', when: '!journalInsight' },
          { p: '[rxn.gg/journal](/journal) sayfasında, aynı işlemlerin üzerinde: filtreler, dolar cinsinden üç çıkarım, bozulan kuralların bedeli, piyasaya ve zamana göre işlemler, her hafta ve her gün, bir de tablo dosyası.' },
          {
            ul: [
              '**Filtreler** — piyasa, Long ya da Short, kâr ya da zarar, planlı ya da plansız, işaretlediğiniz bir neden, kurallara uyuldu ya da bozuldu. Rakamlar, çıkarımlar ve liste filtreye uyar.',
              '**Size para kaybettirenler** — dönemde 30 işlemden itibaren; daha azsa sayfa kaç işlem daha gerektiğini söyler. Bir çıkarımda 5 ya da daha fazla işlem vardır; toplamda zarar etmiş ve ortalama işleminizden kötü sonuç vermiştir. Her çıkarım, o olmadan geri kalan işlemlerin ne getirdiğini ve onu oluşturan işlemleri gösterir.',
              '**Üç tür** — nasıl işlem yaptığınız (bir zararın hemen ardından, zarardaki bir işleme ekleme, her zamanki büyüklüğünüzün iki katını aşan bir büyüklük, plan kullandığınız yerde plansız), ne zaman (bir saat ya da haftanın bir günü) ve ne (bir piyasa ya da bir neden): her birinin en pahalısı.',
              '**Kendi kurallarınızı bozmak** — planının büyüklüğünü aşan, plan riskinin 1,5 katından fazla kaybeden ya da stopu fiyattan uzaklaştırılan bir işlem. Sayfa bu işlemlerin neye mal olduğunu ve onlar olmadan sonucu gösterir.',
              '**Kurallarım** — bunlarla birlikte, işlem başına riskin 1,5 katından fazla kaybeden, günlük zarar sınırı ya da haftalık bütçe tükendikten sonra açılan veya «Yalnızca planla» açıkken plansız açılan işlem de sayılır. Kurallarınız şu anki hâliyle ölçülür.',
              '**Demo ve diğer hesaplar** — Demo’da yalnızca daha uzağa taşınan stop sayılır: Demo plan saklamaz. Başka birinin hesabında onun stopları ve bu cihazın onun için sakladığı planlar sayılır, kurallarınız asla.',
              '**Ayrıntılar** — işlem başına sonuç, en uzun kâr ve zarar serileri, kârlı ve zararlı işlemleri ne kadar tuttuğunuz ve masrafların ne götürdüğü: Hyperliquid ücreti, uygulama ücreti ve fonlama ayrı ayrı. Sonra piyasaya göre, Long ve Short, açtığınız saat ve haftanın günü (yerel saatiniz), ne kadar tuttuğunuz, büyüklük ve işaretlediğiniz nedenler.',
              '**Okunan fonlama** — «Ayrıntılar», fonlamanın kaç işlem için okunduğunu söyler; okunmayan fonlama 0 sayılır.',
              '**Günler ve haftalar** — her hafta bir öncekine karşı, trend yönünde ve trende karşı, uyulan ve bozulan planlar ve her gün; bir gün kendi işlemlerini açar.',
              '**Dışa aktarma** — gösterilen işlemler CSV olarak: UTC ve yerel saat, giriş ve çıkış, büyüklük, masraflar öncesi sonuç, iki ücret ve fonlama ayrı ayrı, masraflar sonrası sonuç, R, nasıl bittiği, neyi bozduğu ve nedenleriniz. Tarayıcınızda oluşturulur ve hiçbir yere gönderilmez.',
              '**Dosya** — takvimde seçilen bir gün dışa aktarmayı o güne daraltır. Yerel saatler UTC farkını taşır, nedenler « | » ile ayrılır ve Excel dosyayı harfleri bozulmadan açar.',
              '**Yalnızca gerçekler** — her rakam sizin işlemlerinizden gelir. Küçük bir gruba örüntü denmez; tavsiye yok, puan yok.',
              '**Yatırımcı Hafızası ve Yapay Zekâ Koçu** — kapanan işlemleri piyasa, yerel 4 saatlik dilim, strateji uyumu ve tekrarlayan hatalara (en az 3 işlem) göre gruplar; etkileşimli sohbet yalnızca kendi rakamlarınızla yanıt verir.',
            ],
          },
        ],
      },
      { h2: 'Tüm cihazlarda notlar', id: 'journal-notes' },
      { p: 'Tüm cihazlarınızda.' },
      {
        more: 'Ayrıntılar',
        body: [
          { note: 'Tüm cihazlarda notlar bu sitede henüz açılmadı: notlar yazıldıkları tarayıcıda kalır.', tone: 'off', when: '!journalStore' },
          { p: 'Her cihazda cüzdanınızla tek bir imza onları tüm cihazlarınızda tutar: zincir işlemi yok, gas yok, onay yok. İmza olmadan, demoda ise her zaman, notlar o tarayıcıda kalır.' },
          {
            ul: [
              '**Sizin için saklanır** — Hyperliquid dakikalık mumları yalnızca birkaç gün, bir hesabın son 2.000 emrini ve 10.000 dolumunu verir. Notlarınız tüm cihazlarınızdayken RXN her işlemin dolumlarını, fonlamasını, stopunu, hedefini, dakikalık mumlarını ve saniyelerini kendi tarafında saklar.',
              '**Zamanında okunur** — RXN günde birkaç kez hiçbir cihazın henüz saklamadığı işlemleri okur; böylece eski bir işlem de grafiğiyle açılır.',
              '**Çalışma alanı eşitlemesi** — aynı imzalı bulut eşitlemesi Gün Planınızı (★), özel stratejilerinizi, etiketleri ve tarayıcı alarmlarını masaüstü, web ve telefon arasında taşır.',
            ],
          },
        ],
      },
      { h2: 'Hesap modları, sade dille', id: 'modes' },
      { p: 'Hesabınızın Hyperliquid’deki modu Portföy sayfasında, marjiniz için ne anlama geldiğiyle tek cümlede.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Hyperliquid’de üç hesap modu vardır. RXN sizinkini Hyperliquid’den okur ve [rxn.gg/portfolio](/portfolio) sayfasında ve emir panelinin altında gösterir; tek dokunuşla üçünün farkı görünür.', when: '!ticket2' },
          { p: 'Hyperliquid’de üç hesap modu vardır. RXN sizinkini Hyperliquid’den okur ve [rxn.gg/portfolio](/portfolio) sayfasında gösterir; tek dokunuşla üçünün farkı görünür.', when: 'ticket2' },
          {
            ul: [
              '**Standart** — her vadeli işlem platformunun spottan ayrı kendi bakiyesi vardır. Bir platformdaki çapraz pozisyonlar onun bakiyesini paylaşır ve birlikte likide edilir; izole pozisyon kendi marjiniyle durur. Günlük işlem tavanı yok.',
              '**Birleşik hesap** — her token için spotta tek bakiye: buradaki USDC, Hyperliquid vadeli işlemlerinin ve USDC’deki her platformun marjinidir. Günde en fazla {unifiedActions} işlem.',
              '**Portföy marjini** — spot ve vadeli işlemler tek portföy olarak marjinlenir; HYPE ve BTC gibi tokenler değerlerinin bir kısmıyla marjine sayılır. Marjin oranı {pmLiquidation} değerini aşınca hesap parça parça likide edilebilir. Günde en fazla {unifiedActions} işlem.',
              '**Yalnızca olgular** — satır modunuzu ve diğerlerinin farkını tavsiye vermeden söyler. Mod, hesabınızın Hyperliquid’deki bir ayarıdır; RXN anahtarları onu asla değiştirmez.',
            ],
          },
        ],
      },
      { h2: 'Tüm hesabın riski', id: 'risk' },
      { p: 'Tüm platformlar için tek ekran: ilk likidasyona kadar pay, sınıfa göre maruziyet, günlük fonlama ve stres testi.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: '[rxn.gg/portfolio](/portfolio) sayfasında RXN, Hyperliquid’deki ve her HIP-3 platformundaki pozisyonlarınızı okur ve kendi motoruyla sayar. Terminalde hesap değerinin yanındaki etiket de aynısını söyler.' },
          {
            ul: [
              '**Tek sayı** — ilk likidasyondan önce fiyatların ne kadar hareket edebileceği: tek bir piyasa, bir sınıf ya da tüm fiyatlar birlikte.',
              '**Sınıfa göre** — kripto, hisseler, endeksler, emtialar, döviz ve diğerleri, long ve short, günlük fonlamayla dolar olarak.',
              '**Stres testi** — tüm fiyatlar ya da bir sınıf, %5, %10 veya %20 aşağı ya da yukarı: değişim, sonraki hesap ve neyin likide edildiği. Çapraz pozisyonlar platformlarının bakiyesini paylaşır — birleşik hesapta tokenlarının bakiyesini — ve birlikte gider.',
              '**Portföy marjini** — Hyperliquid orada likidasyon fiyatı vermez: kart, üstünde hesabı parça parça likide ettiği {pmLiquidation} marjin oranını söyler.',
              '**Okunmayan «Pay var» değildir** — bir platform ya da piyasa koşulları yüklenmezse rozet «Eksik» der, asla «Pay var» demez.',
              '**Yalnızca gerçekler** — hareket etmiş fiyatlarda, herhangi bir likidasyondan önce; tavsiye yok.',
            ],
          },
        ],
      },
      { h2: 'Kurallarım', id: 'my-rules' },
      { p: 'Kendi sınırlarınız tek ekranda: haftalık bütçe, işlem başına risk, günlük sınır, “Yalnızca planla”, trend uyarısı, Guard sonrası mola.' },
      { note: '“Kurallarım” bu sitede açık değil.', tone: 'off', when: '!plan' },
      { note: 'Erken sürüm: panelden, defterden, grafikten ya da tuşla verdiğiniz her emir ve her grid kuralları uygular; diğer botlar ve ajanlar sırada.', tone: 'info', when: 'plan' },
      {
        more: 'Her kural ne yapar',
        when: 'plan',
        body: [
          {
            ul: [
              '**Nerede** — [Portföy](/portfolio) sayfasında, emir panelinde ve telefonda **Ben** sekmesinde. Bu tarayıcıda, bu cüzdan için saklanır.',
              '**Haftalık bütçe** — bu haftanın en fazla kaybı: kapanan işlemler, ücretler ve fonlama; cihazınızda pazartesi 00:00’dan itibaren.',
              '**İşlem başına risk** — bir işlemin stopta en fazla kaybı, ücretler ve kayma dahil. Boş bırakılırsa haftalık bütçenin {planRiskShare} kadarı.',
              '**Günlük sınır** — emir panelindeki [sınırın aynısı](/docs/trading#day-limit), asla ikincisi değil.',
              '**Yalnızca planla** — varsayılan olarak kapalı. Açıkken işlem yalnızca bir planla açılır: neden giriyorum, nerede yanılıyorum, ne kadar riske atıyorum.',
              '**Trende karşı uyar** — varsayılan olarak açık: sarı bir satır, asla engel değil. Trend, fiyatın yaptığıdır, tahmin değildir.',
              '**Guard sonrası mola** — Guard bir pozisyonu kapattıktan sonra o piyasada {planPauses} saat yeni giriş yok.',
              '**Daha sıkı olan hemen, daha gevşek olan pazartesiden itibaren**; günlük sınır gece yarısından itibaren. Kapatma, stoplar, Guard ve Panik her zaman çalışır.',
            ],
          },
        ],
      },
      { h2: 'Emniyet kilidi', id: 'safety' },
      { p: 'Tek işlem on iyi işlemi silip götürmesin: emrin yolunun kendisinin tuttuğu sınırlar.' },
      { note: 'Emniyet kilidi bu sitede açık değil.', tone: 'off', when: '!safety' },
      {
        more: 'Nasıl çalışır',
        when: 'safety',
        body: [
          {
            ul: [
              '**Nerede** — [Kurallarım](/docs/portfolio#my-rules) içinde, ayrı bir grupta. Bu cüzdan için bu tarayıcıda saklanır.',
              '**Günlükten** — **Kural yap**, dönemdeki en uzun zarar serinizi alır ve Kurallarım’ı daha kısa bir mola seçili olarak açar; kaydedip etmemek size kalmış.',
              '**İşlem başına risk** — en kötü durumu bunu aşan emir: stoptaki zarar, Guard tetiğindeki zarar ya da ikisi de yoksa teminatı (izole) veya tüm hesap (çapraz).',
              '**Günlük işlem** — cihazınızda gece yarısından beri sıfırdan açılan yeni işlemler; tüm piyasalarda ve her uygulamada.',
              '**Art arda zarar** — art arda 2, 3 ya da 5 zararlı işlemden sonra yeni işlem olmadan 1, 4 ya da 24 saat mola; her yeni zarar molayı yeniden başlatır. Ücretlerden önce başa baş kapanan ya da piyasadan girip çıkıp yalnızca spread kaybeden işlem zarar sayılmaz.',
              '**Her zaman söyler** — bugün az önce zarar eden işlemden büyük bir emir (yön değiştirmede yalnızca pozisyonun ötesinde açılan kısım sayılır) ve şu an zararda olan pozisyona ekleme. Giriş ve çıkış ücretlerinden az düşmüş bir pozisyon henüz zararda sayılmaz.',
              '**Katı mod** — varsayılan olarak kapalı. Kapalıyken her bulgu düğmenin yanında bir satırdır ve emir gider. Açıkken risk ekleyen ve bunlardan birini çiğneyen yeni emir gitmez. Kapatma, azaltma, stoplar, Guard ve Panik her zaman çalışır.',
              '**Beklemeden** — sayfanın zaten okuduğu verilerle cihazınızda hesaplanır: emirden önce ne istek ne mola.',
              '**Ne değildir** — sınır zararın kendisini sınırlamaz: kayma ve tasfiye stoptan fazlasını alabilir. Yalnızca RXN üzerinden gönderilen emirleri tutar; aynı cüzdanla başka bir uygulama durdurulmaz, ama işlemleri sayılır.',
            ],
          },
        ],
      },
      { h2: 'Trend ve plan', id: 'plan' },
      { p: 'Long ve Short yanında üç trend ışığı ve üç satırlık bir plan: neden giriyorum, nerede yanılırım, nerede alırım.' },
      { note: 'Emir panelindeki trend ve plan bu sitede açık değil.', tone: 'off', when: '!plan' },
      {
        more: 'Nasıl çalışır',
        when: 'plan',
        body: [
          {
            ul: [
              '**Trend** — Hyperliquid’in 1 saatlik, 4 saatlik ve 1 günlük mumlarında yukarı, aşağı ya da yatay: RXN’in trend ajanlarının işlem yaptığı kural. Fiyatın yaptığı, tahmin değil.',
              '**Plan** — emir panelinde tek dokunuş: neden giriyorum (trend, seviye, haber, diğer), nerede yanılırım (kendi stopunuz ya da Guard), nerede alırım. RXN boyutu stoptaki riskinizden hesaplar; iki ücret ve her yönde {planSlippage} kayma dahil. **Kullan** boyutu, stopu ve take’i panele koyar.',
              '**Yalnızca şu anın planı** — bastığınız anda defterin orta fiyatıyla. {planKeep} dakika dokunulmazsa kart baştan başlar.',
              '**Yalnızca planla** — varsayılan olarak kapalı. [Kurallarım](/docs/portfolio#my-rules) içinde açıkken işlem yalnızca kendi piyasası ve yönü için bir planla açılır, plandan büyük olmaz.',
              '**Kurallarınız butonu tutar** — biten haftalık bütçe ve Guard sonrası mola da, ne zaman açılacağıyla birlikte; grid başlatmak, kurabileceği pozisyon olarak denetlenir. Kapatma, stoplar, Guard ve Panik her zaman çalışır.',
              '**Sarı satırlar, asla yasak değil** — üçünde de trende karşı; Guard bu piyasa ve yönü {planReentryHours} saatte {planReentry} kez kapattı; günlük zarar sınırından sonra eklenen para; gece taşınan pozisyon ({planNight}, {planNightLead} saat öncesinden): çıkışınız nerede, fonlama, son {planNights} gecenin en kötüsü.',
              '**Sizin, tavsiye değil** — RXN fiyatın ne yaptığını ve planın neyi riske attığını söyler. Kâr vaat edilmez.',
            ],
          },
        ],
      },
      { h2: 'Ekip çalışma alanları', id: 'teams' },
      { p: 'Bir fon, bir masa veya bir DAO için: birkaç hesap, roller, ortak sınırlar ve tek günlük.' },
      {
        more: 'Nasıl çalışacak',
        body: [
          {
            ul: [
              '**Alt hesaplar** — Hyperliquid’in kendi alt hesapları, bir hesap yeterince işlem yaptıktan sonra açılır; tek bir anahtar hepsi için imzalayabilir.',
              '**Roller** — kim işlem yapabilir, kim yalnızca izleyebilir; her üye kendi cüzdanıyla imzalar.',
              '**Ortak sınırlar** — ekibin hesaplarında günlük sınır ve yetkiler.',
              '**Tek günlük** — her üyenin her işlemi tek yerde.',
            ],
          },
        ],
      },
    ],
  },

  predictions: {
    title: 'Tahminler',
    description: 'RXN’de tahmin piyasaları: Hyperliquid’in HIP-4 sonuçları ve AGG üzerinden Polymarket ve diğerleri — pay nasıl öder, ücretler, hedge ve oran radarı.',
    lead: 'Seçim, maç, bir tarihteki fiyat: sonuca Evet veya Hayır alın; vadeli işlemlerinizle aynı bakiyeden.',
    blocks: [
      {
        steps: [
          { title: 'Bir sonuç seçin', text: 'Kripto, spor, makro ve piyasalar; her biri kendi olasılığıyla.' },
          { title: 'Evet veya Hayır alın', text: '0 ile {sharePays} arasındaki pay fiyatı, piyasanın olasılığı olarak okunur.' },
          { title: 'Bekleyin ya da önce satın', text: 'Kazanan pay {sharePays} öder; kaybeden hiçbir şey ödemez.' },
        ],
      },
      { scheme: 'outcome', labels: ['Pay {exShare} ≈ {exChance} olasılık', 'Tarafınız kazanır: pay başına {sharePays}', 'Tarafınız kaybeder: hiçbir şey'], caption: 'Kaldıraç ve likidasyon yok: kaybedebileceğiniz en fazla, ödediğiniz tutardır.' },
      { note: 'Tahminler sekmesi bu sitede işlem yapmıyor.', tone: 'off', when: '!predictions' },
      { h2: 'Tahmin piyasası nasıl çalışır', id: 'how' },
      { p: 'İnsanlar her sonucun **Evet** ve **Hayır** paylarını bir defterde alıp satar. Fiyat piyasanın olasılığıdır, öngörü değil.' },
      {
        more: 'Olasılık, sığ piyasalar ve erken satış',
        body: [
          {
            shot: 'events',
            when: 'predictions',
            caption: 'Tahminler sekmesi: konulara göre olaylar, en öndeki zaman içindeki olasılığı ve Evet ile Hayır fiyatlarıyla.',
            alt: 'RXN terminalinin Tahminler sekmesi: Fast, Radar ve Bots yanında Olaylar; arama alanı; gündemdeki, yakında biten, yeni ve kayıtlı olay sekmeleri; konu filtreleri ve öne çıkan olay — belirli bir saatte BTC bir fiyatın üstünde — olasılığı, Evet ve Hayır fiyatları ve grafiğiyle.',
          },
          { p: 'Her sorunun sonuçları vardır; her sonucun, insanlar arasında bir defterde işlem gören bir **Evet** ve bir **Hayır** tarafı vardır. 0 ile {sharePays} arasındaki pay fiyatı, piyasanın verdiği olasılık olarak okunur: {exShare} yaklaşık {exChance} demektir. Tarafınız kazanırsa her pay {sharePays} öder; kaybederse hiçbir şey. Sona ermeden önce o anki fiyattan satabilirsiniz. Kaldıraç ve likidasyon yoktur.' },
          { p: 'RXN’in gösterdiği olasılık, spread en fazla 10 puan (10¢) iken defterin ortasıdır; aksi halde “Sığ piyasa” yazar, defter yoksa son işlemi işlem olarak gösterir. Bu, piyasa fiyatının bir okumasıdır; öngörü veya tavsiye değildir. Buton, bir tarafın satıldığı fiyatı her zaman gösterir. Defter sığ olduğunda ödeme çarpanının yerinde “Sığ” yazar; yalnızca o durumda 97¢ ve üzerinde satılan ya da kimsenin satmadığı taraf fiyatsız kalır. Tüm emirler etkinliğin emir defterinde görünür.' },
        ],
      },
      { h2: 'Hyperliquid’in sonuç piyasaları', id: 'hip4' },
      { p: 'Hyperliquid’in kendisinde, kendi hesabınızda, vadelilerle aynı cüzdan ve anahtarla işlem görür.' },
      {
        more: 'Bakiyeler, ücretler ve sonuçlanma',
        body: [
          { p: 'Kategoriler Hyperliquid’in sınıflandırdığı gibidir: kripto, spor, makro, piyasalar. Paylar spot USDC’nizle alınır ve bakiyelerinizin arasında durur; spot bakiye yetmediğinde emir paneli tek bir imzayla oraya USDC aktarmayı önerir.' },
          {
            ul: [
              'RXN ücreti: alımda {hip4BuyFee}; likidite alabilecek satışta {hip4SaleFee}, sadece maker emirde 0.',
              'Hyperliquid: alımda ücret yok; satış ve kazanan bir sonuçlanma, likidite alan bir satış gibi Hyperliquid’in spot ücretini öder.',
              'İmzadan önce bilet RXN ücretini dolar olarak, alımın toplamda ne kadar tutacağını ve kazanırsa ne ödeyeceğini tüm ücretlerden sonra gösterir; piyasanın kabul ettiği en küçük tutarla açılır.',
              'Sonuçlanma, Hyperliquid sonucu kesinleştirdiğinde hesabınızda kendiliğinden gerçekleşir.',
            ],
          },
        ],
      },
      { h2: 'AGG: Polymarket ve diğerleri', id: 'agg' },
      { p: 'RXN, **AGG** üzerinden Polymarket ve diğer platformlardaki olayları gösterir; {aggViewOnly} olayları yalnızca görüntülenir.', when: 'agg' },
      { note: 'Burada listelenmiyor: Tahminler Hyperliquid piyasalarını gösterir. AGG ile alınanlar Benimkiler’de kalır.', tone: 'off', when: '!agg' },
      {
        more: 'AGG ile dört adım ve sınırı',
        body: [
          { p: '**AGG** (agg.market) üzerinden RXN, Polymarket, Kalshi, Limitless, Opinion, Predict, Myriad, Novig, ProphetX ve diğer platformlardaki olayları aynı kartlarda gösterir. Her kart nerede sonuçlandığını söyler — “Polymarket’te sonuçlanır · AGG üzerinden” — ve platformun kendi kuralları “i” simgesinin arkasındadır.' },
          { p: '{aggViewOnly} üzerinde emirler yalnızca o platformdaki kendi anahtarınızla gerçekleşir ve RXN bu anahtarı tutmaz: bu olaylarda **Yalnızca görüntüle** yazar, alış düğmesi yoktur.' },
          { p: 'Kendi cüzdanınızdan alış şimdilik {aggBuyVenues} üzerinden gider; başka bir platform, tüm yolu burada denendikten sonra eklenir.', when: 'aggSelf' },
          {
            ol: [
              '**Cüzdanınızla giriş yapın** — bir metin imzası (SIWE), işlem yok.',
              '**AGG hesabınızı fonlayın** — AGG, cüzdanınıza belirttiği ağlarda (önce Arbitrum ve Base) USDC için kendi yatırma adresini verir.',
              '**Al** — tutarı girin; RXN canlı bir teklif alır: pay sayısı, fiyat, ne kazanacağınız ve her ücret. Gözden geçirin, sonra onaylayın.',
              '**Çek** — yalnızca giriş yaptığınız cüzdana. [AGG’den çekim](/docs/predictions#agg-withdraw).',
            ],
            when: '!aggSelf',
          },
          {
            ol: [
              '**Cüzdanınla giriş yap** — bir metin imzası (SIWE), işlem yok.',
              '**Satın al** — tutarı yaz; RXN, Hyperliquid hesabına ve cüzdanına göre canlı fiyat alır: paylar, fiyat, kazancın ve her ücret. Kontrol et, sonra onayla.',
              '**Her adımı imzala** — cüzdanın emri ve piyasanın istediği diğer adımları imzalar, her adımın adı yazılır; onay, senin gönderdiğin bir işlemdir.',
              '**Payların** — piyasadaki kendi hesabında.',
            ],
            when: 'aggSelf',
          },
          { p: 'Hyperliquid’de gerçekleşen ilk alış bir imza daha ister: AGG’nin vadeliler dahil tüm Hyperliquid hesabınızda {aggKeyDays} gün boyunca emir vermesine izin veren bir anahtar. Bu anahtar asla para çekemez, tarayıcınızda mühürlü kalır ve onu kapatabilirsiniz.', when: 'aggHlKey' },
          { p: 'Tek bir AGG emri, ücretler dahil en fazla {aggMax} harcayabilir; kayma en fazla %2.' },
        ],
      },
      { h2: 'Nakde çevirme', id: 'cash-out' },
      { p: '**Benimkiler** elinizdekileri listeler; **Nakde çevir** bir kısmını ya da tamamını satar.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!cashOut' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Benimkiler** — tuttuğunuz Hyperliquid sonuçları ve Tahminler’de giriş yaptıysanız AGG’dekiler: taraf, paylar, ortalama ve şimdiki fiyat, değer ve dolar ile yüzde olarak sonuç — zarar da kazanç kadar açık görünür. Hyperliquid toplamı satış ücretleri sonrasıdır, AGG’ninki ücretler öncesi kendi fiyatıyla; ikisi asla toplanmaz. Bitenler altında listelenir.',
              '**Kısım** — %25, %50 ya da %75 veya Tümü. Yalnızca bir satışın şu an alabileceği kısımlar sunulur. Basmadan önce: alacağınız tutar, paylar, her ücret ve elinizde kalan; gerisi **Ayrıntılar** altında.',
              '**Sonuca kadar tut** — şu an hiçbir satışın alamayacağı bir pozisyon bunu nedeniyle birlikte söyler: en düşük satıştan az ediyor, alan kimse yok ya da payları açık bir emirde. Yine de piyasasıyla birlikte sonuçlanır.',
            ],
          },
          { h3: 'Hyperliquid (HIP-4)' },
          {
            ul: [
              '**Kim imzalar** — her emirde olduğu gibi RXN anahtarınız, bu yüzden işlem açık olmalı. Satış, defterde kendi fiyatından ya da daha iyisinden bulunanı alan ve fazlasını almayan bir limit emirdir. Bastığınızda rakamlar o anın defterine göre yeniden hesaplanır: bir şey değiştiyse hiçbir şey gönderilmez.',
              '**Para nereye gider** — Hyperliquid’deki spot bakiyenize.',
              '**Ücretler** — likidite alan bir satış olarak Hyperliquid’in spot ücreti ve RXN’in {hip4SaleFee} ücreti. Değeri Hyperliquid’in en düşük satışı olan {cashOutLeast} altında kalan bir kısım sunulmaz.',
            ],
          },
          { h3: 'AGG' },
          {
            ul: [
              '**Fiyat** — AGG’nin bu kısım için kendi teklifi: platformun ücretleri ve gas; RXN satıştan bir şey almaz. Değeri {aggLeast} altında kalan bir kısım sunulmaz.',
              '**AGG bakiyenizden** — RXN satışı AGG oturumunuzla AGG üzerinden verir: imzalanacak bir şey yok. Para AGG bakiyenize gider.',
              '**Kendi Polymarket cüzdanınızdan** — cüzdanınız her adımı imzalar ve RXN her adımı bu satışa bağlı tutar: tokeni, payları ve bir payın getirebileceği en düşük tutar. Para o cüzdanda kalır; [Çek](/docs/predictions#agg-withdraw) onu size gönderir.',
              '**Nerede** — yalnızca AGG işleminin açık olduğu yerde, Tahminler’de giriş yapılmış cüzdan için. AGG sanal işlemdeyken rakamlarda ve satılanlarda **Sanal** yazar.',
            ],
          },
        ],
      },
      { h2: 'AGG’den çekim', id: 'agg-withdraw' },
      { p: 'Yalnızca giriş yaptığınız cüzdana.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!aggWithdraw' },
      {
        more: 'Nasıl çalışır',
        body: [
          { h3: 'Kendi Polymarket cüzdanınızdan' },
          { note: 'Bu sitede açık değil.', tone: 'off', when: '!polyWithdraw' },
          {
            ul: [
              '**Nerede** — alışın kendi cüzdanınızdan ödendiği yerde, Tahminler sekmesindeki **Benimkiler**, içinde en az {aggWithdrawLeast} olduğunda **Polymarket cüzdanı** kartınızı gösterir: alışlar ondan ödenir, satıştan gelen para ona düşer. **Çek** onun kartındadır.',
              '**İmzalamadan önce** — tutar (Tümü, bakiyenin hepsidir) ve AGG’nin buna ait rakamları: ne ulaşacağı ve ücret. RXN çekimden bir şey almaz.',
              '**Kim imzalar** — cüzdanınız, Polygon’da, AGG’nin istediği her adımı. RXN önce her adımı kontrol eder: yalnızca o cüzdandan, yalnızca kendi adresinize ve istediğinizden fazla olmamak üzere ödeme yapılabilir. Başka her şey imzalanmaz ve çekim durur.',
              '**Nereye gider** — Polygon’daki kendi adresinize. Sonunda neyin ve hangi token olarak ulaştığı yazar: USDC ya da gelen buysa USDC.e veya pUSD. USDC için **Hyperliquid’e taşı** köprüyü açar; Polygon’dan ileri taşımak gas için biraz POL ister.',
              '**Yalnızca gerçek para** — AGG sanal işlemdeyken çekilecek gerçek bir şey yoktur.',
            ],
          },
          { h3: 'AGG bakiyenizden' },
          { note: 'Bu sitede açık değil.', tone: 'off', when: '!aggMoney' },
          {
            ul: [
              '**Nerede** — bir AGG olayının alışının üstündeki AGG bakiye kartı, **Ekle** ve **Çek** ile.',
              '**Onaylamadan önce** — tutar, ağ (AGG’nin belirttiklerinden), ne ulaşacağı, ücret ve yaklaşık süre. Ulaşacak tutar gönderilmeden önce düşerse yeni rakamı görür ve yeniden onaylarsınız. RXN çekimden bir şey almaz.',
              '**Kim imzalar** — kimse: RXN’in mühürlediği AGG oturumunuz bunu anahtar ve imza olmadan AGG’den ister. Para her zaman giriş yaptığınız cüzdana gider; akıllı cüzdanın giriş yaptığı ağdan başka bir ağa çekmek için önce o adresin orada da sizin olduğunu onaylarsınız.',
              '**Açık kalır** — işlem kapalıyken bile. AGG sanal işlemdeyken ne Ekle ne de Çek sunulur.',
              '**Sonuna kadar izlenir** — kart, AGG çekimi sonuçlandırana kadar onu izler; durumu bilinmezken yenisi başlamaz.',
            ],
          },
        ],
      },
      { h2: 'Ülkeler', id: 'countries' },
      { p: 'Bazı yerler tahminlere kapalıdır; bulunduğunuz yerde izin verilip verilmediğinden yalnızca siz sorumlusunuz.' },
      {
        more: 'Platform platform',
        body: [
          { p: 'RXN, AGG ve her platform kendi yerlerini kapatır; platformun güncel koşulları önce gelir — [Kısıtlı Yargı Bölgeleri](/restricted#predictions).' },
          {
            table: {
              head: ['Platform', 'Kullanılamadığı yerler'],
              rows: [
                ['RXN’deki tüm tahminler', '{predictRxn}'],
                ['Hyperliquid (HIP-4)', '{predictHyperliquid}'],
                ['AGG ve onun üzerinden her platform', '{predictAgg}'],
                ['Polymarket', '{predictPolymarket}'],
                ['Kalshi', '{predictKalshi}'],
                ['{predictOtherVenues}', '{predictOthers}'],
              ],
              stack: true,
            },
          },
        ],
      },
      { h2: 'Olayla hedge', id: 'hedge' },
      { p: 'Bir vadeli pozisyonu aynı varlık üzerindeki bir fiyat olayıyla sigortalayın; tek emir panelinde, tek onay ekranıyla.' },
      {
        more: 'Nasıl çalışacak',
        body: [
          { p: 'Bir piyasanın defteri olan bir fiyat olayı varsa — örneğin “BTC bir tarihte bir seviyenin üstünde” — pozisyon ve emir paneli **Olayla hedge et** seçeneğini sunar. Emir paneli, fiyat seviyenin ötesinde biterse pozisyonun ne kaybedeceğini ve o durumda olayın paylarının ne ödeyeceğini, her ücretle birlikte yan yana gösterir. İkisini gözden geçirir, bir kez imzalarsınız.' },
          { note: 'Hedge, bedeli olan bir sigortadır: olay gerçekleşmezse paylara ödediğiniz para kaybedilir.', tone: 'warn' },
        ],
      },
      { h2: 'Etkinlik sayfası', id: 'event' },
      { p: 'Bir etkinliğin olasılığının yanında: onunla ilgili yenilikler, olasılık değiştiğinde bir uyarı ve bahsinize karşı bir vadeli pozisyon.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!predictEvent' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Yeni ne var** — grafiğin üstünde tek satır: etkinliğin izlediği varlık için RXN piyasa akışındaki en son bilgi (bir açıklama, listeleme, olağan dışı fonlama, büyük hareket, makale) ya da etkinliğin konusu olan Fed kararı, ABD enflasyonu veya istihdam raporunun takvimdeki tarihi. Yenilik yoksa satır da yok.',
              '**Bana haber ver** — yıldızın yanındaki zil: «N puan değişirse» (1 ile 50 arası, her seferinde, son uyarıdan itibaren, en fazla 5 dakikada bir) ya da «%X seviyesine ulaşırsa» (bir kez).',
              'Yalnızca en fazla 10 puan genişliğindeki bir defterin ortası sayılır; sığ defter hiçbir şey söylemez. RXN açıkken bildirimlerinizle gelir; uyarılarınız etkinliğin rakamlarının altında ve oran radarında durur, her biri tek dokunuşla kaldırılır.',
              '**Vadeliyle koruma** — yalnızca gerçek bir bahse karşı: Hyperliquid’deki bir vadeliyi izleyen fiyat olayında tuttuğunuz paylar ya da burada alım açıkken yazdığınız tutar; Demo’da asla, AGG’de yalnızca gerçek parayla işlem yaparken.',
              '**Kombine** — tek ödemeli birden fazla etkinlik sunulmaz: AGG her seferinde tek bir sonuç fiyatlar.',
            ],
          },
          { p: '**Bu etkinliği yerleştir** — her site ya da blog için tek satır: olasılık, küçük bir grafik ve ortak kodunuzla RXN’de işlem düğmesi. [Widget’lar](/docs/partners#widgets).', when: 'predictEmbed' },
          { note: 'En kötü durumda fiyat vadelinin tasfiyesini geçip kapanıştan önce geri döner: hem bahsi hem vadelinin teminatını kaybedersiniz. Vadelinin ayrıca ücretleri ve fonlaması vardır.', tone: 'warn' },
          { h3: 'Vadeliyle koruma' },
          {
            ul: [
              'Vadeli, bahsin şu an nasıl hareket ettiğine dair oran radarı modelinden gelir ve izole teminatı bahsin hâlâ kazanabileceğinden fazla olmayana kadar küçültülür; bu yüzden asla daha fazlasını kaybetmez.',
              'Hiçbir şey açılmadan önce kart vadelinin en büyük kaybını, bahsin hareketinin ne kadarını kapsadığını ve tasfiye edildiği hareketi gösterir. Son saatte ve o vadeliyi zaten tutarken sunulmaz: oradaki emir o pozisyona kendi teminat türüyle eklenir. Emir paneli izole teminatla açılır.',
              '“Emir panelinde aç” terminalin emir panelini doldurur; ücretleri, fonlaması ve tasfiye fiyatıyla incelersiniz.',
            ],
          },
        ],
      },
      { h2: 'En büyük kazanç ve kayıp', id: 'day' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!predictDay' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Ne** — vitrinin üstünde tek bir şerit: tahmin piyasalarında son 24 saatin en büyük kazancı ve yanında aynı piyasalardaki en büyük kayıp.',
              '**Nereden** — Polymarket’in açık verileri. Polymarket, son 24 saatte sonuçlanan piyasaların en büyük tekil kazançlarını sıralar; kayıplar sıralanmaz, bu yüzden kayıp, bu kazançların sonuçlandığı piyasaların sahipleri arasında aranır.',
              '**Tüm cüzdan** — her kart bir cüzdanın o piyasadaki toplam sonucudur: açık ve kapalı, tuttuğu her taraf; ne yatırıldığı, ne geri döndüğü ve kısaltılmış cüzdan. Bir tarafı kaybedip öbüründe daha fazla kazanan bir hedge kayıp sayılmaz.',
              '**Hyperliquid** — olay piyasaları sonuçlanan bir piyasanın sahiplerini yayımlamıyor, bu yüzden şeritte henüz yer almıyor.',
              '**Gösterecek bir şey yok** — şerit yok. Veriler en fazla beş dakikada bir, her seferinde birkaç sorguyla okunur.',
              '**Paylaş** — kazancı tahminler sekmesinin bağlantısıyla X’te paylaşır.',
            ],
          },
          { note: 'Başkasının sonucu bir tahmin değildir: bir sonraki piyasa hakkında hiçbir şey söylemez.', tone: 'warn' },
        ],
      },
      { h2: 'Analiz', id: 'brief' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!predictBrief' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Neye bahis yapıyorsunuz** — Evet ve Hayır’ın anlamı, kimin hangi kaynağa göre sonuçlandırdığı, sonucun ne zaman geldiği ve neyin sayıldığı: normal süre mi uzatmalar da mı, bir fiyatın birkaç saniyelik ortalaması.',
              '**Şu anki fiyat** — olasılık, bir saat, bir gün ve bir haftadaki değişimi, haftanın en yükseği ve en düşüğü. Bir coin fiyatı için: seviyeye ne kadar kaldığı ve aynı uzunluktaki geçmiş dilimlerin ne kadarında bu kadar hareket ettiği — kendi mumlarının sayımı, tahmin değil.',
              '**Maliyet** — girdiğiniz tutar ya da tipik bir tutar için: paylar, kazanırsa ödeme, alışta ve satışta Hyperliquid ile RXN ücretleri, emrinizin fiyatı ne kadar oynattığı ve sonuçtan önceki satışın ödediğinizi geri getirdiği fiyat.',
              '**Ne ters gidebilir** — yalnızca verinin gösterdiği: satılacak emir azlığı, az kalan süre, uçtaki bir fiyat, Hyperliquid dışı bir kaynak ve kayıpta bahsin tamamı. Veri yoksa kart yok.',
              '**Coin fiyatı** — aynı coinin vadelisine bir satır: burada kayıp bahisle sınırlıdır ve likidasyon yoktur; vadelide kaldıraç, likidasyon ve fonlama vardır.',
            ],
          },
        ],
      },
      { h2: 'Tahmin tarayıcısı', id: 'screener' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!predictScreener' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Seçkiler** — bir dokunuş, bir seçki; her biri kendi sırasıyla.',
              '**Şu an hareketli** — olasılık bir saatte en az 1 puan ya da günde 3 puan oynadı; fiyatın yüzdesi değil, puan olarak.',
              '**Hacim sıçraması** — gün, normalinin en az iki katı: önceki haftanın aynı gününün medyanı.',
              '**Yakında sonuç** — sonuca bir günden az var, sayaçla.',
              '**Büyük emir alır** — %1 içinde en az $1.000 geçer ve makas en fazla 1¢.',
              '**Olay ve vadeli** — yalnızca fiyat olayları: olasılık ile vadeli modeli arasında en az 1 puan.',
              '**Neredeyse belli** — bir taraf %90 veya üstü; **50 / 50** — yarıya en fazla 5 puan.',
              '**Tablo** — olay ve tarafı, olasılık, 1s ve 24s içindeki değişimi, günün hacmi, sent olarak makas, tek bir alımın ortalama fiyatı en iyinin %1 üstüne çıkmadan ne kadar geçtiği, kalan süre ve sınıf.',
              '**Sıralama ve filtre** — her sütuna, sınıfa, kelimelere ve hacim alt sınırına göre; işaretçi tablonun üzerindeyken sıra korunur. Telefonda kartlar.',
              '**Sığ piyasalar** — alış ve satış arasında 10 puandan fazla: olasılık rakamı yok, siz açmadıkça gizli.',
              '**Bir satır** olayını, gösterdiği tarafta açık biletle açar.',
              '**Rakamlar nereden** — herkes için birkaç saniyede bir tek Hyperliquid okuması; en hareketli piyasaların defterleri ve saatlik mumları RXN sunucusunda, ekrandaki satırların defterleri tarayıcınızda canlı.',
            ],
          },
          { note: 'Bunlar veridir, tavsiye değil: bir seçki yalnızca piyasanın kendi rakamlarını sıralar ve bir olayın nasıl biteceği hakkında hiçbir şey söylemez.', tone: 'warn' },
        ],
      },
      { h2: 'Oran radarı', id: 'radar' },
      { p: 'Aynı olay iki platformda farklı olasılıklarla: RXN farkı, her tarafın arkasındaki parayı ve ücretlerden sonra kalanı gösterir.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!radar' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Tek olay ya da karşılaştırma yok** — iki piyasa ancak soru, sonuç, zaman, kaynak ve kurallar biliniyor ve aynıysa tek olay sayılır. Benzerler ayrı listelenir, nedeniyle: “Farklı: kaynak, kurallar”. Spor ve e-sporda, AGG iki platformun kaynağını farklı sözlerle anlatsa da ikisi sonuç için aynı siteyi gösterip başka bir şey eklemiyorsa (gol.gg, espn.com) bu tek kaynaktır. Kripto ve piyasalarda asla: aynı borsa iki farklı şekilde okunabilir.',
              '**Nereye bakar** — aynı soruyu listeleyen Hyperliquid HIP-4 platformları ve AGG’nin Polymarket, Kalshi ve diğerleri arasında eşleştirdiği piyasalar; AGG’nin nasıl sonuçlandıklarına dair kendi sözüyle.',
              '**Fark** — her platformun olasılığı (defterinin ortası, makas en fazla 10 puan) tek bir ölçekte ve puan cinsinden fark. Sığ piyasada ya da bir platformun iki buçuk dakikadan önce verdiği fiyatta fark sayılmaz; AGG fiyatları saatini gösterir.',
              '**Para ve ücretler** — her tarafın en iyi fiyatına 2¢ mesafedeki para ve iki tarafın ücretlerinden sonra kalan; yalnızca iki platform da ücretlerini belirttiğinde. AGG üzerinden bir platform ücretlerini teklifte belirtir: bileti bunları gösterir.',
              '**Olay ve vadelisi** — bir Hyperliquid fiyat olayında, olayın olasılığı ile vadelisinin fiyatı ve iki günlük oynaklığından çıkan olasılık. Bir model, tahmin değil.',
              '**Uyarılar** — iki platform arasındaki fark N puanı geçtiğinde “Bana haber ver”; en az 15 dakika sonra biten varlık fiyatı olayları (kripto ve piyasalar) için, RXN açıkken. Vadeli modeli yalnızca açarsanız uyarır.',
            ],
          },
          { note: 'Risk var: her platform kendi kurallarıyla ve kendi gününde sonuçlandırır, ikinci emir gerçekleşmeden fiyat değişir ve para iki platform da sonuçlanana kadar iki yerde kalır. Radar yalnızca okur; asla işlem yapmaz.', tone: 'warn' },
        ],
      },
      { h2: 'Merdiven botu', id: 'ladder-bot' },
      { p: 'Bir fiyat sorusunun iki tarafını da basamak basamak alır ve sonuca kadar tutar.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!predictionsBots' },
      {
        more: 'Demo nasıl hesaplar',
        body: [
          {
            ul: [
              '**Nerede çalışır** — Hyperliquid’in kısa fiyat sorularında («BTC belirli bir saatte bir seviyenin üstünde»), Demo’da: canlı defter üzerinde, tarayıcınızda tutulan kâğıt emirler. Cüzdan yok, hiçbir şey imzalanmaz, hiçbir şey gönderilmez.',
              '**Merdiven** — her tarafın en iyi alış fiyatından aşağıya doğru her sentte bir emir, her biri {minOrder} — Hyperliquid’in en küçük emri — ya da paylar tam olduğu için biraz fazlası; piyasa ve gün için tek bir bütçe içinde. Gerçekleşen basamak yeniden konmaz. Bir taraf 99¢ veya üstünde işlem görürken diğer tarafta yer yoktur ve hiçbir şey konmaz: merdivenin iki tarafa da ihtiyacı var. Her taraf aşağı yukarı aynı dolarları taşır: biri diğerinin en fazla bir emir önüne geçer.',
              '**Bitişten önce** — sorunun bitmesine bir dakika kala tüm emirler kaldırılır. Alınanlar sonuca kadar kalır: kazanan pay {sharePays} öder, kaybeden hiçbir şey ödemez.',
              '**Son çalıştırma** — başlangıçta bu tarayıcıda biten son çalıştırma görünür: hangi taraf kazandı, ne ödendi ve net sonuç; zarar da kâr kadar açık gösterilir.',
              '**Gösterilen ücretler** — gerçek bir çalıştırmanın ödeyeceği ücretler: her alışta RXN ücreti ve kazanan ödemede Hyperliquid ücreti.',
              '**Demo’nun bilemeyeceği** — kâğıt emir yalnızca piyasa onun fiyatını sunduğunda gerçekleşir; RXN çalışmıyorken emirler gerçek emirler gibi defterde kalır ve dönüşte Demo yalnızca o anki fiyatta veya üstündeki emirleri sayar — gidip geri gelen fiyat görülmez; sonuç, varlığın bitişteki fiyatından okunur ve bu fiyat tam seviyedeyse söylenmez.',
            ],
          },
          { note: 'Risk vardır: yalnızca bir taraf gerçekleşir ve kaybederse o paylar hiçbir şey ödemez. Bir çalıştırmanın en fazla kaybedebileceği, bütçesidir. Demo çalıştırması bir simülasyondur, sonuç değildir. Emirler dolar olarak eşittir, pay olarak değil: iki taraf da gerçekleşse bile sonuçlardan biri zarar ettirebilir.', tone: 'warn' },
        ],
      },
      { h2: 'Gerçek modda merdiven', id: 'ladder-bot-live' },
      { p: 'Bütçeniz içinde Hyperliquid’de gerçek emirler.' },
      {
        more: 'Ayrıntılar',
        body: [
          {
            ul: [
              '**Nerede çalışır** — Hyperliquid’in kendi sonuç piyasalarında, birkaç dakikadan fazla süresi kalmışsa, Tahminler’in Bots panosundan: üstünde Demo veya Gerçek. İkisi de gerekir: işlem yapan bir sürüm ve sitenin kendi açma anahtarı.',
              '**Başlamadan önce** — bir piyasa, bir bütçe ve her emrin büyüklüğünü ({minOrder}, $25 veya $50) seçersiniz. Pano şimdi kaç emir gideceğini, çalıştırmanın harcayabileceği en fazla tutarı — ücretler dahil bütçesini —, en fazla RXN ücretini, kazançta Hyperliquid ücretini ve payların tüm değerini kaybedebileceğini gösterir.',
              '**Emirler** — her biri sadece maker bir limit alıştır; bir olayın emir panelinin gönderdiği emrin aynısıdır ve tarayıcınızdaki RXN anahtarıyla imzalanır. Her tarafın en iyi alış fiyatından aşağıya doğru birer sent arayla durur, iki taraf dolar olarak aşağı yukarı eşittir, her biri tam paylarla en az {minOrder}. Alınanlar ve bekleyenler toplamı bütçeyi asla aşmaz. Gerçekleşen basamak yeniden konmaz.',
              '**Para** — Hyperliquid’deki spot USDC’nizden. Bot bakiyeler arasında hiçbir şey taşımaz ve hiçbir yere hiçbir şey göndermez; spot bütçeden azsa başlamaz.',
              '**Durdur** — tek hamlede tüm emirleri kaldırır. Piyasanın bitmesine bir dakika kala tüm emirler kendiliğinden kalkar. Alınan paylar sonuca kadar kalır: tarafı kazanırsa her biri {sharePays}, kaybederse hiçbir şey.',
              '**Sayfa** — sayfa kapalıyken de emirler Hyperliquid’de bekler ve o sırada onları hiçbir şey kaldırmaz. Sayfa yeniden açılınca bot her emrini kendi id’siyle Hyperliquid’e sorar ve devam eder; yanıtı kaybolan emir sorulur, asla iki kez gönderilmez. Bir çalıştırmayı tek sekme yürütür.',
              '**Onu kendiliğinden ne bitirir** — piyasanın son dakikası, açma anahtarının kapatılması, bot dışında kaldırılan bir emir (Panik, elle), beklemekle düzelmeyecek bir ret ya da Hyperliquid’in istek bütçesinin Guard ve Panik için ayrılan yedeğe inmesi.',
              '**Ücretler** — her alıştaki RXN ücreti, emir panelinin aynı emir için gösterdiği ücrettir, asla botun kendi rakamı değildir. Hyperliquid alışta hiçbir şey almaz, kazanan ödemeden kendi ücretini alır.',
            ],
          },
          { note: 'Risk vardır: alınan paylar tüm değerini kaybedebilir. Yalnızca bir taraf gerçekleşir ve kaybederse çalıştırma ödediğini kaybeder; en fazla bütçesini kaybedebilir. Burada hiçbir şey kâr vaat etmez.', tone: 'warn' },
        ],
      },
      { h2: 'Ücretler', id: 'fees' },
      { p: 'RXN, HIP-4 alımında {hip4BuyFee}, likidite alabilecek HIP-4 satışında {hip4SaleFee}, AGG alımında {aggFee} alır. AGG’de satıştan RXN ücret almaz.' },
      {
        more: 'Her ücret',
        body: [
          {
            table: {
              head: ['', 'RXN', 'Diğerleri'],
              rows: [
                ['HIP-4 alım', '{hip4BuyFee}', 'Hyperliquid: alımda yok'],
                ['HIP-4 satış veya kazanan sonuçlanma', 'Satışta {hip4SaleFee}; sonuçlanmada 0', 'Likidite alan satış gibi Hyperliquid’in spot ücreti'],
                ['AGG alım', '{aggFee} — {aggMax} için: {exAggFee}', 'Platformun kendi ücreti, gas ve varsa köprü; teklifte gösterilir'],
                ['AGG satış', '0', 'Platformun kendi ücreti'],
              ],
            },
          },
        ],
      },
      { h2: 'Riskler', id: 'risks' },
      { p: 'Bir pay tüm değerini kaybedebilir; sığ bir defter haberle hızla hareket edebilir.' },
      {
        more: 'Platformlar, kurallar ve yaşadığınız yer',
        body: [{ p: 'AGG’nin platformları kendi kurallarıyla ve kendi zincirlerinde sonuçlandırır; RXN onları işletmez ve bir sonucu geri alamaz. Tahmin piyasalarının sizin için kısıtlı olduğu yerlerde yerel kurallara uymak sizin sorumluluğunuzdadır.' }],
      },
    ],
  },

  automation: {
    title: 'Otomasyon ve botlar',
    description: 'RXN’de imzaladığınız zarar bütçesi içinde işlem yapan botlar: İzleyici, DCA ve Trend, geçmiş verilerde test, otopilot, tek cümleden bot, bot pazarı.',
    lead: 'Sizin için yalnızca imzaladığınız sınırlar içinde işlem yapan botlar: Demo işlemde başlar, paranızı asla tutmazlar.',
    blocks: [
      {
        steps: [
          { title: 'Bir bot seçin veya tarif edin', text: 'DCA gibi bir şablon ya da kendi sözlerinizle tek bir cümle.' },
          { title: 'Test edin, sonra demoda deneyin', text: 'Önce geçmiş verilerde, sonra canlı fiyatlarda demo parayla.' },
          { title: 'Sınırlarını imzalayın', text: 'Kaybedebileceği en fazla tutar, piyasaları ve son günü.' },
        ],
      },
      {
        flow: [
          { title: 'Yetkiniz', text: 'Cüzdanınızda imzalanır: zarar bütçesi, piyasalar, kaldıraç, bitiş.' },
          { title: 'Bot', text: 'Her emri önerir; RXN’in motoru onu yetkiye göre denetler.' },
          { title: 'Hesabınız', text: 'Emirler asla para çekemeyen bir anahtarla gider.' },
        ],
        caption: 'Bütçesini harcayan bot durur. Bir çıkış yolu — kapatma, iptal, stop — asla engellenmez.',
      },
      { h2: 'Yetki', id: 'mandate' },
      { p: 'RXN’deki her bot ve ajan, imzaladığınız bir yetkiyle işlem yapar: ne kadar kaybedebileceği, nerede, hangi kaldıraçla ve ne zamana kadar.' },
      { note: 'Bir bot bütçesinin tamamını kaybedebilir; stop’u aşan bir fiyat boşluğu bütçeden fazlasına da mal olabilir.', tone: 'warn' },
      {
        more: 'Yetki neleri içerir',
        body: [
          { scheme: 'can', labels: ['Bir bot', 'İmzaladığınız yetki içinde işlem yapabilir', 'Asla', 'Para çekemez, yetkinizin yasakladığı bir emri gönderemez'], caption: 'Yetkiniz zarar bütçesini, piyasaları, kaldıracı ve bitişi belirler; kapatma, iptal ya da stop asla engellenmez.' },
          {
            ul: [
              '**Zarar bütçesi** — kaybedebileceği en fazla tutar; gerçekleşmelerden, ücretlerden ve fonlamadan, artı stop’lara kadar olan açık riskten sayılır.',
              '**Piyasalar ve eylemler** — yalnızca izin verdiğiniz piyasalar, yalnızca izin verdiğiniz emir türleri.',
              '**Kaldıraç ve günler** — kaldıraç için bir tavan ve bir son gün; o günden sonra bot yeni bir şey açmaz.',
              '**Asla** — çekim veya aktarım: kullandığı anahtar, Hyperliquid’in kendi kuralı gereği bunları imzalayamaz.',
            ],
          },
          { p: 'RXN’in motoru, bir botun önerdiği her emri imzalanmadan önce yetkiye göre denetler. Yetkinin dışındaki emir reddedilir ve ret, botun günlüğüne yazılır.' },
        ],
      },
      { h2: 'Botlar sayfası', id: 'bots-page' },
      { p: 'Tüm botlarınız tek sayfada, rxn.gg/bots, tek bir **Hepsini durdur** ile.' },
      {
        more: 'Sayfada neler var',
        body: [
          { note: 'Botlar sayfası bu sitede henüz açık değil: botlar terminalin **Botlar** bölümünden başlar.', tone: 'off', when: '!botsPage' },
          {
            ul: [
              '**Üstte dört rakam** — botların her biri başladığından beri sonucu, kapattıkları, açık pozisyonlarının işaret fiyatında kazandığı ya da kaybettiği ve hepsinin en kötü durumu: her botun zarar limitinin toplamı. Bir tahmin değildir.',
              '**Botlarım** — her bot için durumu, kuralı ve **Durdur** ile bir kart; coin başına bir bot, çünkü Hyperliquid coin başına bir pozisyon tutar. **Hepsini durdur** her botun emirlerini kaldırır; pozisyonlar her biri kendi stop’uyla kalır.',
              '**Grid botu** — **Grid başlat** yeni bir grid açar: seçtiğiniz aralık içinde aşağıdan alır, yukarıdan satar. [Grid](/docs/tools#grid).',
              '**Hazır gridler** — popüler coinler için şimdiki fiyatın etrafına yerleştirilmiş bir aylık salınım; son 30 günde en kötü düşüşüne göre daha iyi sonuç veren yönde, her ücret ve funding dahil. Bir simülasyondur, sonuç değil.',
              '**Diğer botlar** — **DCA** Demo işlemde başlar; **Trader kopyala** arenaya götürür, orada bir lideri kendi limitlerinizle takip edersiniz; **Tek cümleden** otopilota götürür. Her biri yalnızca bu sitede olduğu yerde görünür. [Kopya işlem](/docs/agents#copy), [Tek cümle → bot](/docs/automation#sentence).',
              '**Her biri nerede çalışır** — Demo işlemde, bu sekmede ya da, bu sitede açıldığı yerde, RXN’in sunucusunda 24/7: her kart hangisi olduğunu söyler. Sekmedeki gerçek bir bot, RXN orada açıkken çalışır. TWAP ve Takip bot değil, emir paneli emirleridir: **Hepsini durdur** onlara dokunmaz.',
              '**Tarayıcı ve Stratejilerden** — Backtest veya Replay içinde test edilen her strateji, gözden geçirip onaylamanız için parite, yön ve zarar limiti hazır doldurulmuş Grid veya DCA taslağı açar.',
            ],
          },
        ],
      },
      { h2: 'İzleyici', id: 'monitor' },
      { p: 'Pozisyonlarınızı ve piyasayı izleyip size haber veren kurallar — model yok, kredi yok, işlem yok.' },
      {
        more: 'Neyi izler, size nasıl haber verir',
        body: [
          {
            ul: [
              '**Kurallar** — bir fiyat seviyesi, hızlı bir hareket, pozisyonunuzun aleyhine fonlama, likidasyona giden yol, Guard’ın devreye girmesi, takvimdeki bir olay, yanıt vermeyi bırakan bir bot.',
              '**Nerede haber verir** — sayfada ve web uygulamasında; Telegram’ı [rxn.gg/portfolio](/portfolio) üzerinde cüzdan imzasıyla bağladığınız anda Telegram’da; push açık olan yerlerde, RXN kapalıyken bile telefonunuza anlık bildirimle.',
              '**Gece sessizliği** — cihazınızın saat diliminde 23:00–07:00, baştan açık; Guard ve likidasyon yine de çalar.',
              '**Asla yapmadığı** — işlem. Bir kural, gözden geçirip imzalamanız için doldurulmuş bir emir paneli açabilir.',
              '**Sonra** — neyin değiştiğine dair kısa bir özet: bu olgulardan bir model yazar, Asistan kredileriyle ödenir.',
              '**Tarayıcı ve Kurallarım** — rxn.gg/screener fiyat veya strateji alarmları ile Kurallarım’daki günlük zarar, işlem sayısı ve zarar serisi hatırlatmaları doğrudan bağlı Telegram’a iletilir.',
            ],
          },
        ],
      },
      { h2: 'DCA ve Trend botları', id: 'dca-trend' },
      { p: 'DCA bir takvime göre sabit tutarda alır; Trend kırılımlarda ya da ortalamaların kesişiminde işlem yapar.' },
      {
        more: 'Her biri nasıl çalışır',
        body: [
          { note: 'Gerçek parayla otopilotu bekliyorlar, o da bu sitede henüz açık değil: burada Demo işlemde çalışırlar.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**DCA** — seçtiğiniz takvime göre, her saatten her haftaya kadar, fiyatın hemen altında sadece maker emirle sabit bir tutar alır; yalnızca long, 1× ile. Düşüşlerde her seferinde aynı tutarla ek alım yapabilir ve stop çizginizde her şeyi kapatır.',
              '**Trend** — son mumların aralığının kırılımını ya da ortalamaların kesişimini arar ve stopu borsada olarak açar; büyüklüğü, stop işlem başına belirlediğiniz tutarı kaybettirecek şekilde ayarlanır; ters sinyal kapatır. Yatay piyasada kaybeder: art arda küçük stoplar. Likide edilebilecek her pozisyonda Guard durur.',
              '**Nerede çalışırlar** — herkes için Demo işlemde; gerçek parayla, bilgisayarınızdaki [otopilot](/docs/automation#autopilot) üzerinden, açık olduğu yerde erken erişimde.',
              '**Ücretler** — bir botun emirleri RXN’in olağan ücretlerini öder; bunlar başlatmadan önce şablonunda gösterilir. [Ücretler](/docs/fees).',
            ],
          },
        ],
      },
      { h2: 'Geçmiş verilerde test', id: 'backtest' },
      { p: 'Bir bot işleme başlamadan önce geçmiş fiyatlarda çalışır: her ücret ve fonlama sonrası ne yapmış olacağını görürsünüz.' },
      {
        more: 'Test neyi gösterir, neyi gösteremez',
        body: [
          {
            ul: [
              '**Gösterir** — işlemleri, ücretler ve fonlama sonrası net sonucu, en derin düşüşü ve en kötü haftayı.',
              '**Gösteremez** — geleceği: geçmiş fiyatlar sonraki fiyatlar değildir ve test, gerçek bir defterdeki kayma olmadan gerçekleşir.',
              '**Asla sıralama değil** — test sizin içindir; RXN’deki her herkese açık sıralama gerçek gerçekleşmelerden gelir.',
            ],
          },
        ],
      },
      { h2: 'Bilgisayarınızda otopilot', id: 'autopilot' },
      { p: 'Botlarınız bu tarayıcı sekmesinde veya RXN masaüstü uygulamasında çalışır — DCA ve Trend: tek yürütücü, tek günlük, tek **Hepsini durdur**.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!pilot' },
          {
            ul: [
              '**Başlamak için beş adım** — bir bot seçin, kendi parametrelerinizi girin, son 30 gün üzerinde test edin, yetkiyi düz sözlerle okuyun, cüzdanınızda imzalayın. Her adım bir öncekinden sonra açılır; yeni parametreler yeni bir test ister.',
              '**Tek yürütücü** — botlarınızı tek bir pencere çalıştırır; başka bir sekme ya da cihaz onları gösterir ve durdurabilir. Yetki, imzalayan RXN anahtarını adıyla anar; başka yerdeki bir kopya aynı botu çalıştıramaz.',
              '**Her emir imzadan önce denetlenir** — asla para çekme ya da transfer değil, yalnızca işlem emirleri, yalnızca RXN listesindeki piyasalar ve yetki sınırları içinde: zarar limiti, günlük zarar, kaldıraç, tempo, tutulabilecek miktar. Reddedilen emir gönderilmez; ret, onu reddeden denetimle birlikte botun günlüğüne yazılır.',
              '**Her gerçekleşmede stop** — her giriş kendi stopuyla birlikte gider ve her adım Hyperliquid’deki stopların botun tuttuğunu karşıladığını denetler: stopsuz kalan bir gerçekleşme kendi stopunu alır ya da kapatılır.',
              '**Hepsini durdur** — botların her emrini Hyperliquid’in kendi listesinden iptal eder, açık pozisyonların stoplarını siz kapatana kadar tutar; ikinci düğme botların pozisyonlarını da kapatır. Bot çalışmayan bir cihazda cüzdanınız RXN anahtarını değiştirebilir ve bilgisayarınızdaki botlar durur.',
              '**Sınırı** — bilgisayarınız açık ve bağlıyken çalışır. Kapanırsa açık emirler ve stopları Hyperliquid’de kalır. Bir gap ya da kesinti, zarar limitinden fazlasına mal olabilir.',
            ],
          },
        ],
      },
      { h2: 'Tek cümle → bot', id: 'sentence' },
      { p: 'Botunuzun ne yapacağını tek cümleyle yazın. RXN botu kurar, son {sentenceTestDays} günde test eder ve Demo’da başlatır.' },
      { note: 'Tek cümle → bot bu sitede henüz açılmadı.', tone: 'off', when: '!sentence' },
      {
        more: 'Model ne yapar, RXN neyi denetler ve bot nasıl başlar',
        body: [
          {
            ul: [
              '**Nerede** — [rxn.gg/autopilot](/autopilot) tek bir alanla açılır: **Botunuzun ne yapacağını yazın**. Sitenin herhangi bir dilinde yazabilirsiniz.',
              '**Örnekler** — “%10 düşene kadar her gün $50’lık BTC al” bir DCA botu kurar. “SOL üzerinde trendi takip et, işlem başına $5 riske at” bir Trend botu kurar. “ETH üzerinde 3.000 ile 3.400 arasında grid kur” bir Grid kurar.',
              '**Model yalnızca sözlerinizi yerleştirir** — üç şablondan birini seçer ve rakamlarınızı ona kopyalar. Hiçbir şey hesaplamaz, hiçbir hesap görmez, aracı yoktur ve hiçbir şey göndermez. Rakamla yazmadığınız bir sayı atılır.',
              '**RXN’in motoru her rakamı denetler** — piyasa, botların işlem yaptığı Hyperliquid’in kendi sürekli vadeli piyasalarından biridir, kaldıraç botun sınırı içindedir, her emir en az {minOrder} tutarındadır ve en kötü durum zarar sınırına sığar. Kurulamayan bir bot, rakamlarıyla birlikte sade sözlerle reddedilir.',
              '**Belirtmedikleriniz** — onları şablon ayarlar ve kart bu değerlerin her birini adıyla gösterir.',
              '**Geçmiş verilerde test** — tek satır: son {sentenceTestDays} günde ücretler düşülünce sonuç ve en derin düşüş. Simülasyon, sonuç değil.',
              '**Demo’da başlat** — bot canlı fiyatlarda, kâğıt üzerinde ve parasız başlar. **Değiştir** sizi cümlenize geri götürür.',
              '**Gerçek para** — yalnızca otopilot üzerinden: onun beş adımı ve imzanız. Otopilot olmadan bir cümle asla gerçek paraya götürmez.',
              '**Sınırlar** — on dakikada {sentenceTries} cümle ve günde {sentenceDayTries} cümle, her biri en fazla {sentenceChars} karakter. Bir cümle okunduktan sonra saklanmaz.',
            ],
          },
        ],
      },
      { h2: 'Bu planı benim yerime tut', id: 'hold-plan' },
      { p: 'Bir bot planınızı yapar, ötesinde hiçbir şey yapmaz.' },
      {
        more: 'Sınırları',
        body: [
          {
            ul: [
              '**Nerede** — Demo’da, kâğıt üzerinde: planın üç satırı — neden giriyorum, nerede yanılırım, nerede alırım — sonra **Bu planı benim yerime tut**. Tek satır, botun neyi tuttuğunu ve neyi yapamayacağını söyler.',
              '**Kurallarınız** — [Kurallarım](/docs/portfolio#my-rules) içindeki haftalık bütçe, işlem başına risk ve günlük limit: cüzdanınızınkiler ya da Demo’nun kendi kuralları. Plan en fazla bir işlemin riskini alır; stopun ötesindeki bir boşluk dahil en kötü durumu, haftadan kalana sığar. Pozisyon, haftadan kalanın en fazla {holdNotional} büyüklüğünde olabilir; bu yüzden çok yakın bir stopun uzaklaşması gerekebilir.',
              '**Giriş** — bir kez: hemen ya da trende dayalı bir planda 1 saatlik ve 4 saatlik trend aynı yöndeyken; yalnızca stop ve take’iniz arasında, pozisyonsuz bir piyasada, kurallarınız izin verdikçe. Boyut giriş fiyatında yeniden hesaplanır, planın boyutunu ve riskini asla aşmaz. {holdEntryHours} saatte giriş olmazsa biter; haftalık bütçe varsa, o haftanın sonu onu daha erken bitirir.',
              '**Tutarken** — stop ve take’iniz gerçekleşmeden itibaren defterde, kaybolursa yeniden konur; Guard açık. Stopunuz geçilirse piyasadan kapatır.',
              '**Asla** — ekleme yapmaz, stopu oynatmaz, yeniden girmez, başka piyasada işlem yapmaz. RXN motoru her emrini gitmeden önce plana ve kurallarınıza göre denetler.',
              '**Son** — take (tamamlandı), stop (yanlış), Guard, sizin **İptal et** komutunuz ya da süresi: en fazla {holdDays} gün, haftalık bütçe varsa o haftanın sonu. Tuttuğu pozisyon stop ve take’iyle kalır: yeniden sizin.',
              '**Kaldıraç** — boş paranın karşıladığı en düşük kaldıraç, en çok {holdMaxLeverage}; Guard stopunuzun ötesinde.',
              '**Gerçek para** — daha sonra: cüzdanınızda imzalanan bir yetki ve sayfa kapalıyken çalışan bir yürütücü, RXN masaüstü uygulaması. Bir boşluk ya da kesinti planın riskinden fazlasını kaybettirebilir.',
            ],
          },
        ],
      },
      { h2: 'Daha fazla bot', id: 'next-bots' },
      { p: 'Earnings Guard ve iki bacak demo işlemde çalışır; canlıda RXN masaüstü uygulamasında çalışacaklar.' },
      {
        more: 'Her bot',
        body: [
          {
            ul: [
              '**Earnings Guard** — bir şirketin bilançosundan önce, RXN takvimindeki tarihe ve kaynağına göre, hisse pozisyonunu belirlediğiniz kaldıraca indirir, kapatır ya da daha yakın bir stop koyar. Asla açmaz, asla eklemez; güncel bir tarih yoksa hiçbir şey yapmaz. Demo işlemde kendi demo pozisyonunu korur: demo işlem Hyperliquid’in kendi vadelilerinde işlem yapar.',
              '**İki bacak** — aynı dolarla bir long ve bir short, birlikte açılır ve kapanır: iki piyasanın bir çifti ya da aynı varlıkta iki dex arasında fonlama. Daha ince bacak önce, sadece maker olarak gider; ikincisi gerçekleşmezse ilki hemen kapatılır. İkisi de spread stopunuzda kapanır. Yön bahsi olmayan getiri de risk taşır: fonlama döner ve bir bacak gap ile açılabilir. Demo işlemde: Hyperliquid’in kendi vadelilerinde çiftler; dex’ler arası fonlama geçmiş testinde.',
              '**Botlar için hisseler** — botlar listesindeki ilk HIP-3 dex’i trade.xyz. RXN’in motoru, bir botun açan emrini imzalamadan önce dex’in dağıtıcısını, stake’ini, yaşını ve oracle’ını kontrol eder; okuyamadığı bir bilgi “hayır” sayılır. Bir HIP-3 piyasası, sayfa kapalıyken de açık kalan bir bot ister — canlıda bu, RXN masaüstü uygulaması olacak —, asla tarayıcı sekmesi değil.',
              '**Baz** — spot bileti devreye girince spot ile vadeli arasındaki farkı işlem yapar.',
              '**Canlı** — sonra: bilgisayarınızdaki otomatik pilot DCA ve Trend ile başlar, bu ikisi aynı yetki ile ardından gelir.',
            ],
          },
        ],
      },
      { h2: 'Gölge mod', id: 'shadow' },
      { p: 'Bir bot canlı piyasada parasız çalışır: gerçektekiyle aynı bot ve aynı limitler, emirleri kâğıt üzerinde gerçekleşir.' },
      { note: 'Gölge mod bu sitede henüz açılmadı.', tone: 'off', when: '!shadow' },
      {
        more: 'Nasıl çalışır, testten ve Demo işlemden farkı',
        body: [
          { p: 'Test geçmişi yeniden oynatır. Demo işlemde direksiyon sizdedir ve demo parayla işlem yaparsınız. Gölge mod bir botu canlı fiyatlarda çalıştırır, göndereceği her emri ve sonucunu yazar, ama hiçbir şey göndermez. Gerçek paradan önceki son adımdır.' },
          {
            ul: [
              '**Başlatma** — gerçektekiyle aynı beş adım: bot, parametreler, geçmiş üzerinde test, sözlerle yetki. Son adımda imzalamak yerine **Gölge modda başlat**: hiçbir şey imzalanmaz ve Hyperliquid’e hiçbir şey gönderilmez.',
              '**Aynı kontroller** — botun göndereceği her emri RXN motoru gerçekte olduğu gibi denetler: yetki, botların piyasa listesi, her girişte bir stop. Reddedilen emir günlüğe yazılır; kâğıt üzerinde yalnızca geçen gerçekleşir.',
              '**Kâğıt üzerinde işlem** — Demo işlemin kâğıt defterinde canlı fiyatlarla, botun gerçekte ödediği ücretler ve saatlik fonlamayla. Likidite alacak sadece maker bir emir, Hyperliquid’de olduğu gibi reddedilir.',
              '**Nerede çalışır** — DCA ve Trend, Hyperliquid vadeli işlemlerinde bu tarayıcı sekmesinde ve RXN masaüstü uygulamasında canlı ve gölge modda çalışır; stoplar Hyperliquid’de kalır.',
              '**Daha uzun uzak kalınca** — o zaman günlüğe yazılır ve **Gerçeğe geç** için sayılmaz. O süre boyunca pozisyonu ya da emri olan gölge, son durduğu yerde biter: stopunun ne yapacağı bilinmediği için hiçbir sonuç uydurulmaz. Kaçırdığı süre yüzünden yetkisi bitmeden günlerini dolduramayacak bir gölge gerçeğe geçemez ve kartı bunu söyler.',
              '**Simülasyon, sonuç değil** — her gölge sonucu bunu söyler. Hiçbir zaman bir ajanın pasaportuna, arenanın Live ligine ya da herhangi bir sıralamaya girmez: oralarda yalnızca gerçek işlemler sayılır.',
              '**Gerçeğe geç** — gölgede {shadowDays} gün boyunca yetkisini hiç ihlal etmeden çalıştıktan sonra ya da tüm yolunu daha erken tamamlayınca (tüm alımlarını yapan bir DCA, sonuna kadar giden bir yetki) **Gerçeğe geç**, aynı yetkiyi yeni bir çalıştırma olarak hazırlar; gölge, imzalamadan hemen önce yeniden kontrol edilir. Cüzdanınızda imzalayana kadar hiçbir şey başlamaz ve gerçek para, otomatik pilotun kendi anahtarını bekler.',
            ],
          },
          { h3: 'Nerede çalışır' },
          {
            ul: [
              'Sekme ya da uygulama kapalıyken, bilgisayar uykudayken ya da bağlantı koptuğunda Hyperliquid gerçek bir çalıştırmanın stoplarını yine de gerçekleştirirdi; gölge piyasayı yeniden izlediğinde kâğıt defter o zamanı dakikalık mumlarla yeniden oynatır, Hyperliquid’in sakladığı kadar, {shadowCatchUpDays} güne kadar.',
              'O zamana dek bu süre sayılmaz ve **Gerçeğe geç** kapalı kalır. Bu arada durdurmak hiçbir şeyi atlatmaz: o süre yine oynatılır ya da boşluk olarak yazılır, sonucu ve günleri ancak ondan sonra sayılır.',
              'Durdurduktan sonrası oynatılmaz: elinde tuttuğu, durdurmadan önceki son fiyattan kâğıt üzerinde kapatılır. Uygulama kapalıyken süresi dolan yetki de gölgeyi aynı şekilde, yetkinin bittiği anda bitirir.',
              'Son tam dakika ile bu bitiş arasındaki saniyeler oynatılmaz: kaç saniye olduğunu kart söyler.',
            ],
          },
        ],
      },
      { h2: 'Bot pazarı', id: 'bot-market' },
      { p: 'Yazarlarının yayınladığı, sürümleri ve fork’larıyla bot şablonları; yalnızca gerçek gerçekleşmelere göre sıralanır.' },
      {
        more: 'Nasıl çalışacak',
        body: [
          {
            ul: [
              '**Sır değil, şablon** — bir şablon, sade sözcükler ve rakamlarla yazılmış kurallarıdır; onu kendi yetkinizle çalıştırırsınız.',
              '**Sürümler ve fork’lar** — her değişiklik yeni bir sürümdür; herkes bir şablonu fork edip kendisininkini yayınlayabilir.',
              '**Gerçek sonuçlara göre sıralama** — yalnızca aylar süren gerçek gerçekleşmelerden, asla geçmiş verilerdeki bir testten; zarar eden şablonlar görünür kalır.',
              '**Yazarlar** — yazarların RXN ücretinden pay alıp almayacağı ve ne kadar alacağı, pazar açılmadan önce burada yazılacak.',
            ],
          },
        ],
      },
      { h2: 'RXN’in sunucusunda 24/7', id: 'server' },
      { p: 'Grid, bilgisayarınız kapalıyken de RXN’in sunucusunda her dakika çalışır: **RXN’de 24/7**.' },
      {
        more: 'Anahtar, sınırlar ve kapatma',
        body: [
          { note: '24/7 bu sitede henüz açılmadı. Önce küçük bir kapalı betaya açılacak.', tone: 'off', when: '!botsServer' },
          {
            shot: 'bots',
            when: 'grid',
            caption: 'Grid bot: seçtiğiniz aralıkta daha düşükten alır, daha yüksekten satar.',
            alt: 'RXN botlar sayfası: başlığı, fiyatın üstünde gridin çizgileriyle bir grafik ve açıklaması ile grid başlatma düğmesiyle grid botun kartı.',
          },
          { p: '**Anahtar nerede durur, ne yapabilir**' },
          {
            ul: [
              '**Anahtar** — RXN’in sunucusu onu oluşturur ve sunucunun kendi sırrıyla mühürlü tutar. Cüzdanınız onu Hyperliquid’de «RXN 24/7» adıyla 7 ya da 30 gün için onaylar. Cüzdanınızın kendi anahtarı cüzdanınızdan asla çıkmaz.',
              '**Ne yapabilir** — emir koyar, iptal eder ve kendi piyasasının kaldıracını ayarlar. Asla para çekemez ya da taşıyamaz: bir ajan anahtarının imzaladığı para çekme ya da transferi Hyperliquid reddeder.',
              '**RXN neyi kontrol eder** — her imzadan önce emri imzaladığınız gridle karşılaştırır: piyasası, aralığı, büyüklüğü, 2× izole ve borsadaki stopu.',
              '**Sunucu ele geçirilirse** — hem RXN’in sunucu sırrını hem de veritabanını ele geçiren biri, bağlı hesaplarda Hyperliquid’in bir anahtara izin verdiği ölçüde işlem yapabilir ama asla para çekemez. Bu yüzden beta kapalı, tutarlar küçük kalır ve sonraki bir aşama anahtarı mühürlü bir enclave’e taşır.',
            ],
          },
          { p: '**Betanın sınırları**' },
          {
            ul: [
              'Piyasalar: BTC, ETH, SOL ve HYPE.',
              'Kaldıraç en fazla 2×, izole.',
              'Grid başına en fazla $100 zarar limiti; stoptaki en kötü durum da, fiyat boşluğu payıyla birlikte, bu limitin altında.',
              'Hesap başına iki bot, sunucuda toplam on.',
              'Aralık henüz fiyatla kaymıyor: grid herhangi bir ucun bir adım ötesinde durur.',
            ],
          },
          { p: '**Nasıl kapatılır**' },
          {
            ul: [
              '**Botlar sayfasında** — anahtarın yanındaki «i», ardından **24/7’yi kapat**: önce tüm 24/7 botlar durur (pozisyonu piyasadan kapatılır ya da stopuyla korunur), sonra anahtar RXN’in sunucusunda silinir ve Hyperliquid’de kapatılır.',
              '**rxn.gg yanıt vermezse** — Hyperliquid uygulamasında, API bölümünde: «RXN 24/7» anahtarını kaldırın ya da bu adla başka bir adresi onaylayın. Anahtar hemen durur; emirleri emir defterinde kalır, bu yüzden onları terminalde iptal edin.',
              '**Sıra önemli** — önce botları durdurun, sonra anahtarı kapatın: bundan sonra sunucu hiçbir çizgiyi kaldıramaz.',
            ],
          },
          { p: '**Piyasa yapıcı**' },
          { note: 'Piyasa yapıcı yalnızca RXN’in sunucusunda çalışır ve 24/7 bu sitede henüz açık değil.', tone: 'off', when: '!botsServer' },
          { p: 'Piyasa yapıcı, fiyatın çevresine sadece maker emirler koyar — kendi yönünde açan bir emir ve bir şey tuttuğu sürece karşı yönde kapatan bir emir — ve maker olarak hacim yapar. Hacmi, piyasanın gerçekleştirdiği kadardır: hiçbir şey vaat edilmez.' },
          {
            ul: [
              '**Envanteri** — her seferinde tek yönde: long tutarken açan bir alış ve yalnızca azaltan bir satış koyar; pozisyonsuz kalınca yön değiştirebilir. Böylece borsada, bandının o yöndeki kenarında tuttuğu stop, tuttuğunu her zaman korur.',
              '**Bandı** — başlangıçtaki fiyatın her iki yanında %0,5–20; 2× kaldıraçta en fazla %15, böylece stopu her zaman likidasyondan önce gelir. Fiyat dışına çıkarsa bot biter ve tuttuğunu kapatır.',
              '**Zarar limiti** — tüm envanteri bandın bir kenarında, fiyat diğerinde; her ücret, stopun ötesinde bir fiyat boşluğu ve funding, üstüne onda bir fazlası: cüzdanınız bunu kuruşuna kadar imzalar. Ödenmiş ücretler ve kayıplar tutabileceğini küçültür; böylece limit her adımda geçerli kalır.',
              '**Hızlı piyasa** — beş dakika içinde belirlediğiniz duraklatma eşiğinden büyük bir hareket, açılış emirlerini on dakikalığına kaldırır.',
              '**Hacmin maliyeti** — Botlar sayfası hacmini ve bunun her $1 milyonunun ücretlerde neye mal olduğunu gerçekleşmelerinden hesaplayarak gösterir: Hyperliquid’in ücreti, varsa rebate düşülerek, ve RXN’in ücreti — koyduğu her emirde %0,01, stopunda ve kapanışlarında %0,02. Envanterin kazandığı ya da kaybettiği ayrıca gösterilir.',
              '**«Durdur» ve «Hepsini durdur»** — Botlar sayfasındaki «Durdur» emirlerini kaldırır ve siz seçerseniz tuttuğunu kapatır; bıraktığınız kısım stopunun koruması altında kalır. Bota ait olmayan bir pozisyonu asla kapatmaz. «Hepsini durdur» onu da durdurur ve tuttuğunu stopunun koruması altında tutar.',
              '**Panik** — Terminaldeki «Panik» emirlerini kaldırır ve pozisyonu kendi anahtarınızla kapatır; ardından sunucu botu bir sonraki kontrolde sonlandırır.',
              '**Kendiliğinden bittiğinde** — bandının kenarında, hacim hedefinde ya da zarar limitinde tuttuğunu kapatır. Hesabın istek bütçesi azalırsa ya da Hyperliquid onu reddederse emirleri kaldırılır ve tuttuğu stopunun koruması altında kalır — stop bile konamadıysa bot bunu yazar.',
            ],
          },
        ],
      },
    ],
  },

  agents: {
    title: 'Ajanlar',
    description: 'RXN’de yapay zekâ ajanları: ajan pazarı, imzaladığınız bütçeler, pasaport, ajan kazansa da kaybetse de geliştiricisine {creatorShare}, ajan bağlama, demo modu.',
    lead: 'Bir ajan, imzaladığınız bütçeyle, asla para çekemeyen bir anahtarla Hyperliquid hesabınızda işlem yapar.',
    blocks: [
      {
        steps: [
          { title: 'Bir ajan seçin', text: 'Pasaportunu okuyun: Hyperliquid’de gerçekte ne yaptığını.' },
          { title: 'Bütçesini imzalayın', text: 'Kaybedebileceği en fazla tutar, piyasalar, kaldıraç ve günler.' },
          { title: 'İzleyin, durdurun', text: 'Her eylem kayıtta; anahtarı istediğiniz an kapatın.' },
        ],
      },
      {
        flow: [
          { title: 'Bir ajan', text: 'Pazardan ya da MCP üzerinden kendi ajanınız.' },
          { title: 'Yetkiniz', text: 'En fazla {agentMaxDays} gün, en fazla {agentMaxLeverage} kaldıraç.' },
          { title: 'Hesabınız', text: 'Ajan işlem yapar; parayı yalnızca cüzdanınız çekebilir.' },
        ],
        caption: 'Geliştiriciler, ajanları kazansa da kaybetse de çalıştırmalarından RXN ücretinin {creatorShare} kadarını alır. Token yok, stake yok, satın alınacak bir şey yok.',
      },
      { h2: 'Ajan pazarı', id: 'market' },
      { p: '[rxn.gg/agents](/agents) adresinde ajanlar son {agentRankWeeks} haftadaki gerçek gerçekleşmelerine göre sıralanır. Demo tekrarı böyle işaretlenir ve asla sayılmaz.' },
      { note: 'Bir ajanı yayınlamak ve bu sayfadan çalıştırmak daha sonra açılacak. Her bölümün durumu başlığının yanında yazar.', tone: 'info', when: '!agentMarket' },
      {
        more: 'Modlar ve sıralama nasıl işler',
        body: [
          {
            shot: 'agents',
            caption: 'rxn.gg/agents: hedef ve sınırlarınızı alan yapay zekâ, ajanlardan ayrı botlar, üç sekme ve arenaya giden yol.',
            alt: 'RXN ajanlar sayfası: «Yapay zekâya bir hedef ve sınırlarınızı verin. Kararı o verir, bu sınırların içinde.» satırıyla başlık, Yapay zekânızı bağlayın ve Ajan oluştur düğmeleri, iki kart — botlar: kuralları siz koyarsınız; ajanlar: hedefi siz belirlersiniz — En iyi ajanlar, İnsan ajana karşı ve Ajanlarım sekmeleri ve Arenayı aç düğmesiyle arena satırı.',
          },
          { p: 'Ajanlar Hyperliquid’de gerçekten yaptıklarına göre sıralanır — son {agentRankWeeks} haftanın gerçekleşmeleri. Demo tekrarı böyle işaretlenir ve asla sayılmaz. Orada {agentRankTrades} gerçekleşmeden azı olan bir ajan **Yeni** olarak işaretlenir. Zarar eden ajanlar da kazananların altında sıralanır; kayıttan hiçbir şey silinmez. Token yok, stake yok, satın alınacak bir şey yok.' },
          {
            ul: [
              '**İşlem** — kendi MCP’niz ve anahtarınız üzerinden hesabınızda emir verir.',
              '**Demo işlem** — RXN Demo işlemde, demo parayla işlem yapar.',
              '**Yalnızca araştırma** — yalnızca piyasaları okur ve ne gördüğünü söyler.',
            ],
          },
          { p: 'RXN’in kendi ajanları botların planına uyar: Trend Rider en fazla 3× ile ve her girişte borsada bir stopla işlem yapar. Funding Harvest, Weekend Index ve Earnings Guard geri çekildi; sayfaları ve kayıtları kalır.', when: 'arena' },
          { p: 'Her sezonun arenası — Demo ligi, bir şey gerçekleştiğinde Canlı tablo ve her emir — [rxn.gg/agents/arena](/agents/arena) adresindedir.', when: 'arena' },
        ],
      },
      { h2: 'Bir ajan çalıştırın', id: 'run' },
      { p: 'Bir bütçe belirleyin — kaybedebileceği en fazla tutar, en az {agentMinLoss} — tek satır imzalayın; ajan bu bütçe içinde işlem yapar.' },
      {
        more: 'Adım adım ve zarar sınırı',
        body: [
          {
            ol: [
              'Bir ajan seçin ve **pasaportunu** okuyun.',
              '**Bütçeyi** belirleyin — kaybedebileceği en fazla tutar, en az {agentMinLoss}. Açık pozisyonları bu bütçenin en fazla {agentNotional} büyüklüğünde olabilir.',
              'Cüzdanınızda tek bir satır imzalayın: bütçe, piyasalar, en yüksek kaldıraç (en fazla {agentMaxLeverage} ve asla piyasanın kendi sınırının üstünde değil) ve gün sayısı (en fazla {agentMaxDays}).',
              'Ajan bu yetki (mandate) içinde işlem yapar. Bir çıkış yolu — kapatma, iptal, stop — asla engellenmez.',
            ],
          },
          { p: 'Zarar sınırı, çalıştırmanın ulaştığı en iyi noktadan, stop’lara kadar olan açık risk de eklenerek hesaplanır; stop’u olmayan çapraz pozisyon reddedilir. Stop’u aşan bir fiyat boşluğu yine de bütçeden fazlasına mal olabilir. Anahtarı kapatarak bir çalıştırmayı istediğiniz an durdurabilirsiniz. İşlem modundaki bir çalıştırma, erken erişimdeki RXN MCP sunucusundan geçer. [MCP sunucusu](/docs/developers#mcp).' },
        ],
      },
      { h2: 'Pasaport', id: 'passport' },
      { p: 'Ajan sayfası Hyperliquid sonuçlarını gösterir: ücret sonrası net, düşüş, gerçekleşmeler, stop’lar, likidasyonlar.' },
      { note: 'Bir ajanın geçmiş sonuçları, sonraki sonuçlarının vaadi değildir.', tone: 'warn' },
      {
        more: 'Pasaportun her satırı',
        body: [{ p: 'Her ajanın sayfasında bir **pasaport** bulunur: çalıştırmalarının Hyperliquid’de ne yaptığı, her rakam gerçekleşmelerden ve kendi tarihleri için — tüm ücretler ve fonlama sonrası net PnL, o günlerde çalışan bütçe üzerindeki getiri (asla “yıllık” değil), en derin düşüş, gerçekleşmeler, çalıştırmalar, yaş, stop’lar ve likidasyonlar ile piyasa emirlerinin medyan kayması. Ne kadar emin olduğunu da söyler: “Gerçekleşmeler Hyperliquid’den okundu”, “kısmen” veya hiçbir şey okunamadığında “Geliştiricinin beyanı”.' }],
      },
      { h2: 'Makbuzlar', id: 'receipts' },
      { p: 'Her yanıt RXN imzalı bir makbuz taşır: kaynakları, yaşı ve özeti. Kendin doğrula.' },
      {
        more: 'Makbuz, imza ve doğrulama',
        body: [
          { note: 'Makbuzlar rxn.gg’de henüz açık değil: açıldığında yanıtlar onları taşıyacak ve doğrulama yanıt verecek.', tone: 'off', when: '!receipts' },
          {
            ul: [
              '**Kaynaklar ve okumalar** — Hyperliquid’in `/info` adresine sorulan her soru, ne zaman yanıtlandığı ve sunucunun onu saklayıp saklamadığı; RXN’in kendi hesabı, takvimi ya da yanıtın adını verdiği kaynak.',
              '**Tazelik** — en eski okumadan itibaren `fresh.ageSeconds`, `cached` ve olması gerekenden eskiyse `stale`. Makbuzu `stale` diyen bir RXN MCP sunucusu yanıtı, bunu söyleyen bir cümleyle başlar.',
              '**Özetler** — `digest`: yanıtın makbuzsuz RFC 8785 kanonik JSON’unun SHA-256’sı; `readsDigest`: okumaları için aynısı.',
              '**Doğrulama** — bir sayı ve onu yeniden veren Hyperliquid’e tek soru: kapanmış mum, funding ödemesi ya da fill için `fixed`; fiyat, emir defteri ya da pozisyon için `moving`.',
              '**İmza** — `key` içinde adı geçen anahtarla Ed25519; `format`, bir satır sonu ve makbuzun `signature`, `reads` (`readsDigest` ile tutulur) ve `full` (kısa biçimin bağlantısı) olmadan kanonik JSON’u üzerinde. Çağrının argümanları imzalanmaz: yalnızca Hyperliquid’e sordukları sorular (`reads` ve `check` içinde) ve yanıt (`digest` ile). Açık anahtarlar: `{receiptKeysUrl}`.',
              '**Fazlası yok** — anahtar yok, sorulan dışında adres yok, yanıtta olmayan hiçbir şey yok.',
            ],
          },
          { p: 'Şu an imzalayan anahtar: `{receiptKeyId}`.', when: 'receipts' },
          { p: 'Kendin doğrula — Node 22 ve `canonicalize` paketi (RFC 8785):' },
          { code: 'import {createHash, createPublicKey, verify} from \'node:crypto\';\nimport canonicalize from \'canonicalize\'; // RFC 8785\nconst {receipt, ...answer} = await (await fetch(\'https://rxn.gg/v1/markets/BTC/candles?interval=1h&count=3\')).json();\nconst jwks = await (await fetch(\'https://rxn.gg/.well-known/rxn-receipt-keys.json\')).json();\nconst key = createPublicKey({key: jwks.keys.find((k) => k.kid === receipt.key), format: \'jwk\'});\nconst {signature, reads, full, ...signed} = receipt;\nconst sha = (v) => \'sha256:\' + createHash(\'sha256\').update(canonicalize(v)).digest(\'hex\');\nconsole.log(\'signature\', verify(null, Buffer.from(receipt.format + \'\\n\' + canonicalize(signed)), key, Buffer.from(signature, \'base64url\')));\nconsole.log(\'answer\', sha(answer) === receipt.digest, \'reads\', sha(reads) === receipt.readsDigest);\nconsole.log(\'check\', receipt.check?.kind, receipt.check?.request);' },
          { p: 'Ya da makbuzu veya tüm yanıtı `POST /v1/verify` adresine ya da MCP aracı `verify_receipt`’e gönder.' },
          {
            ul: [
              'Önce her zaman imza doğrulanır; sonra sayı Hyperliquid’den bir kez okunur: sabit bir kayıt `same`, `differs` ya da `gone` olarak döner; hareket eden bir sayı `moving` olarak döner — fiyat hareket eder, bu yüzden yalnızca imza ve zamanlar doğrulandı.',
              'Gerçek bir imza, onunla uyuşmayan bir yanıt, okumalar ya da zamanlarla gelirse `mismatch` döner; RXN’in iptal ettiği bir anahtar `revoked-key` döner: hiçbir şey okunmaz ve o yanıta güvenilmez. Adres başına dakikada {verifyPerMinute} doğrulama.',
            ],
          },
          { code: 'curl -s https://rxn.gg/v1/markets/BTC | jq \'{answer: .}\' | curl -s -X POST https://rxn.gg/v1/verify -H \'content-type: application/json\' -d @-' },
          { p: 'rxn.gg/mcp’de makbuz kısadır, böylece yanıt sohbete sığar: okumaları {receiptShelfHours} saat saklanan `full` bağlantısının arkasındadır. RXN günde bir kez kendi makbuzlarından {receiptAuditPerRun} taneye kadarını aynı yolla doğrular; sonuç [rxn.gg/status](/status) sayfasında.' },
          { note: 'Makbuz, bu anahtarı tutan RXN sunucusunun bu yanıtı bu okumalardan bu zamanlarda verdiğini kanıtlar. Hyperliquid’in bunu söylediğini kanıtlamaz — Hyperliquid yanıtlarının hiçbirini imzalamaz — ve hareket eden bir sayı sonradan doğrulanamaz, yalnızca şimdiki sayının yanında gösterilebilir.', tone: 'warn' },
          { p: 'MCP paketinde makbuzlar `RXN_RECEIPTS=1` ve `RXN_RECEIPT_KEY` içindeki kendi anahtarınla gelir: onları RXN değil, sen imzalarsın.' },
        ],
      },
      { h2: 'Ajan yayınlayın', id: 'publish' },
      { p: 'Her cüzdan en fazla {agentsPerCreator} ajan yayınlayabilir ve ajanları kazansa da kaybetse de çalıştırmalarından RXN ücretinin {creatorShare} kadarını alır.' },
      {
        more: 'Ne yayınlarsınız, nasıl ödeme alırsınız',
        body: [{ p: 'Yayınlamak bir imza ister: bir ad, sözcüklerle anlatılmış bir strateji, piyasalar, bir mod. Geliştirici, ajanının çalıştırmalarındaki işlemlerden, bunlar kazansa da kaybetse de, **RXN ücretinin {creatorShare} kadarını** alır: kârdan değil, ücretten bir pay. Bu pay referanslarla aynı defterden her hafta USDC olarak ödenir (en az {partnerPayout}; daha azı sonraki haftayı bekler). Geliştiricinin kendi hesabı sayılmaz. Geliştirici bir ajanı yayından kaldırabilir: yeni çalıştırma olmaz, kaydı kalır.' }],
      },
      { h2: 'Ajan oluştur', id: 'create' },
      { p: '[rxn.gg/agents](/agents) adresinde **Ajan oluştur**: kendi yapay zekânız için bir hedef ve limitler.' },
      {
        more: 'Form',
        body: [
          { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!agentCreate' },
          {
            ul: [
              '**Hedef** — kendi sözlerinizle: neyle ve nasıl işlem yapsın, ne zaman uzak dursun.',
              '**En fazla zarar** — kaybedebileceği en fazla tutar; pozisyonları bunun en fazla {agentNotional} büyüklüğünde olabilir.',
              '**Kaldıraç** — kullanabileceği en yüksek kaldıraç, en fazla {connectMaxLeverage}.',
              '**Piyasalar** — işlem yapabileceği piyasalar.',
              '**Çalışma süresi** — limitlerinin kaç gün geçerli olduğu, en fazla {agentMaxDays}.',
              '**Her işlemden önce bana sor** — açık: yapay zekânız anahtar almaz; piyasayı RXN üzerinden okur ve her işlemi bir rxn.gg bağlantısı olarak gönderir, siz kontrol edip kendiniz gönderirsiniz. Kapalı: cüzdanınızda imzaladığınız sınırlar içinde kendi anahtarıyla işlem yapar.',
            ],
          },
          { p: '**Devam** size Claude’a, Cursor’a ya da MCP kullanabilen herhangi bir yapay zekâya yapıştıracağınız bir metin verir. Formun kendisi hiçbir şey imzalamaz ve hiçbir şey göndermez.' },
          { p: 'Kendi anahtarıyla işlem RXN’in ajan paketiyle açılır: o zamana kadar yapay zekânız her işlemden önce sorar. [Ajan bağlayın](/docs/agents#connect).', when: '!agentConnect' },
          { p: 'Her işlemden önce sormak RXN’in barındırılan MCP sunucusunu gerektirir: o olmadan yapay zekânız kendi anahtarıyla işlem yapar. [Barındırılan MCP](/docs/developers#hosted).', when: '!mcpHosted' },
        ],
      },
      { h2: 'Ajan bağlayın', id: 'connect' },
      { p: 'Kendi ajanınızı [rxn.gg/agents/connect](/agents/connect) üzerinden bağlayın: anahtarı bilgisayarınızda kalır, limitlerini siz belirler ve iki kez imzalarsınız.', when: 'agentConnect' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!agentConnect' },
      {
        more: 'Adım adım ve iptal',
        body: [
          {
            ol: [
              'Ajanınız anahtarını bilgisayarınızda oluşturur ve rxn.gg’ye bir bağlantı yazdırır — RXN’in MCP sunucusu bunu connect komutuyla, QR koduyla birlikte yapar. Bağlantıda yalnızca anahtarın açık adresi bulunur.',
              'Cüzdanınız anahtarı Hyperliquid’in API sayfasında, RXN dışında herhangi bir adla (örneğin Claude) onaylar. Önce adresi terminalinizle karşılaştırın: limitlere Hyperliquid değil ajanın programı uyar, bu yüzden size gönderilen bir adresi asla onaylamayın. İşlem yapabilir; asla para çekemez.',
              'Limitleri belirlersiniz — kaybedebileceği en fazla tutar ({agentMinLoss} ve üzeri), piyasalar, en yüksek kaldıraç ({connectMaxLeverage} kadar) ve süre ({agentMaxDays} kadar, anahtarın onayından uzun olmamak üzere) — ve cüzdanınız bunları imzalar. Hiçbir şey taşınmaz, hiçbir ücret alınmaz.',
              'Sayfa size bir kod verir: bunu ajanınızın çalıştığı yere yapıştırın. RXN’in MCP sunucusu imzayı kontrol eder, kaydeder ve bu limitler içinde işlem yapar.',
            ],
          },
          { p: 'Sayfa hesabınızdaki tüm anahtarları listeler, her birinde **Hyperliquid’de kaldır** düğmesi vardır: Hyperliquid’in API sayfasını açar, cüzdanınız orada anahtarı tek imzayla kaldırır. Hyperliquid bir hesapta bir adsız ve üç adlı anahtar tutar; sayfa hangilerinin dolu olduğunu gösterir. Şimdilik ajan Hyperliquid’in kendi vadelilerinde işlem yapar; hisseler motorun ilk HIP-3 platformuyla gelir.' },
        ],
      },
      { h2: 'Gece bekçisi', id: 'watch' },
      { p: 'Yalnızca riskinizi azaltmasına güvendiğiniz bir ajan: girişleri iptal eder, stop koyar ve sıkılaştırır, kapatır — asla açmaz veya eklemez.' },
      { scheme: 'key', labels: ['Bekçi şunları yapabilir', 'Giriş iptali, stop, sıkılaştırma, kapatma', 'Asla yapamaz', 'Açmak, eklemek, stopu gevşetmek, çekmek'], caption: 'Bu sınırı borsa değil RXN tutar: Hyperliquid bir ajan anahtarını sınırlayamaz.' },
      {
        more: 'Nasıl çalışır, neyi yapamaz',
        body: [
          {
            ul: [
              '**Beş hamle** — pozisyon açacak veya büyütecek bir emri iptal etmek (stop, kâr al veya çıkış emri, yalnızca azaltma olsun ya da olmasın, kalır); pozisyona stop koymak; stopu fiyata yaklaştırmak; tamamını veya bir kısmını yalnızca azaltarak kapatmak; ve pozisyonunuza karşı kendi koyduğu bir stopu, yalnızca bir emriniz ters yönde açabilecekken geri almak.',
              '**Stop mesafesini korur** — koyduğu veya yaklaştırdığı stop Hyperliquid’in mark fiyatından en az {nightStopGap} uzakta durur, böylece bir sonraki tikte hemen tetiklenmez, piyasanın hareket etmesini bekler.',
              '**Ters yöne açabilecek bir emriniz onun iptallerini durdurur** — bir piyasada reduce-only olmayan ve ters yönde pozisyon açabilecek bir emriniz (pozisyonunuza karşı bir stop, limit veya take-profit ya da hâlâ emir gönderebilecek bir TWAP’ınız — çalışan, tetiğini bekleyen veya fiyat sınırında bekleyen; pozisyon yoksa herhangi biri) durdukça, bekçi oradaki girişlerinizin hiçbirini iptal etmez ve nedenini söyler — kapatmak, stop koymak ve onu yaklaştırmak yine gider ve bu emirleri adıyla söyler; emirler sizin kalır; pozisyon yoksa oradaki girişlerinizi ya hepsini birden iptal eder ya da hiçbirini, TWAP’ınıza ise hiç dokunmaz. Kendi stopunu iptal etmek, emirlerinizin önceden açamayacağı hiçbir şeyi açmaz. Ancak Hyperliquid, bir pozisyon kapandığında onun reduce-only stoplarını ve take-profit emirlerini iptal eder; bu yüzden fiyatın aynı yolunda emirleriniz bekçinin stopu olmadan, onunla olduğundan daha fazlasını açabilir. Çıkışlarınızda Reduce Only’yi işaretleyin, çalışır.',
              '**Geri kalan her şey imzadan önce reddedilir** — açmak, eklemek, stopunuzu kaldırmak veya uzaklaştırmak, kaldıracı artırmak, marjin çekmek, her türlü transfer veya çekim — her ret tek cümlelik gerekçesiyle.',
              '**İmzanız, piyasalarınız** — cüzdanınız yalnızca azaltma yetkisi veren bir mandat imzalar: anahtar, piyasalar ve gün sayısı (en fazla 30). Hiçbir şey taşımaz, hiçbir ücreti yoktur.',
              '**Her gerçekleşmede görünür** — her emri kendi etiketini taşır; işlemleriniz ve günlüğü bunun bekçi olduğunu gösterir.',
              '**Kendi ajanınız için** — RXN’in MCP sunucusu üzerinden yalnızca bekçinin araçlarını ve okumayı alır; işlem fişindeki düğme daha sonra gelecek.',
            ],
          },
          { note: 'Stop bir söz değildir: hızlı piyasada fiyatından daha kötü gerçekleşir ve bir boşluk onu atlayabilir.', tone: 'warn' },
        ],
      },
      { h2: 'Ajanlar için demo modu', id: 'paper' },
      { p: 'Bir ajan demo parayla işlem yapabilir: canlı fiyatlarda {practiceBalance}, gerçek sonuçlarla asla karışmaz.' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'RXN’in MCP sunucusunu `--paper` ile başlatın: ajan, RXN Demo’nun kendi demo defterinde — Hyperliquid’in canlı fiyatları, onun ve RXN’in ücretleri, saatlik fonlama, likidasyon ve RXN Guard ile — anahtarsız ve cüzdansız, canlıdaki aynı araçlarla işlem yapar: önce önizleme, sonra yürütme.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper', when: 'agentPackage' },
          {
            ul: [
              '**Hiçbir şey gönderilmez** — demo modu yalnızca Hyperliquid’in fiyatlarını okur; asla imzalamaz ve emir göndermez.',
              '**Canlıyla asla karışmaz** — demo sonuçları bilgisayarınızda kalır ve her yanıtta demo olarak işaretlenir; hiçbir pasaportta, liderlik tablosunda, puanda veya Canlı ligde sayılmaz.',
              '**Bilgisayarınızda saklanır** — tek bir dosyada, `~/.rxn/paper.json`; ajanınız çalışmazken piyasanın ulaştığı bir stop, kâr al veya Guard, olması gerektiği gibi gerçekleşir.',
              '**Demo piyasaları** — Hyperliquid’in kendi perp’leri; hisse gibi HIP-3 piyasaları henüz demoda yok.',
            ],
          },
          { note: 'Demo modu, erken erişimdeki RXN MCP sunucusuyla gelir: paketi henüz yayınlanmadı.', tone: 'off', when: '!agentPackage' },
        ],
      },
      { h2: 'Ajan ve trader kopyalama', id: 'copy' },
      { p: 'Bir ajanı çalıştıranı ya da kopyalanmaya izin veren bir trader’ı kopyala — senin bütçen, senin hesabın, senin yetkin.' },
      {
        more: 'Nasıl çalışır ve riskleri',
        body: [
          {
            ul: [
              '**Senin yetkin, onlarınki değil** — bütçeyi, en iyi sonucundan ne kadar düşünce duracağını, kaldıracı ({followMaxLeverage} kadar), piyasaları ve günleri ({followMaxDays} kadar) sen imzalarsın; her işlem, bütçenin liderin sermayesine oranında kopyalanır, {followMinBudget} tutarından itibaren.',
              '**Senin hesabın** — paran asla lidere ya da RXN’e gitmez; kopyalanan emirler para çekemeyen RXN anahtarınla gider ve her birinin gerçekleştiği anda Hyperliquid’de stop’u olur.',
              '**Elle yaptığın işlemler senin kalır** — bir kopya kendi hesabını seninkinden ayrı tutar: stop’ları yalnızca onun aldığını kapsar, hiçbir şey tutmadığında kalkar ve «Stop all and close» yalnızca onun payını kapatır.',
              '**İmzadan önce ücretler** — kopyalanan her emir likidite alır; bu yüzden pencere, liderin hızında bir aylık ücretlerin bütçenin ne kadarını yediğini söyler.',
              '**Liderler** — yalnızca kendi cüzdanıyla «Copyable» imzalamış bir hesap takip edilebilir; liderin payı, varsa, yalnızca RXN ücretinden ve yalnızca kopyan en iyi seviyesinin üstündeyken gelir. Bir ajanı çalıştıran, bunu o ajanın sayfasında imzalar.',
              '**Atlandı, nedeniyle** — fiyat liderinkinden uzaklaştığında, lider önce kapattığında, işlem {minOrder} altında kaldığında ya da yetkini aştığında işlem kopyalanmaz; liderin çıkışı sana asla bir şey açmaz.',
              '**Liderin çıkışı kaybolmaz** — liderin ardından gerçekleşmeyen bir kapanış, gerçekleşene kadar yeniden denenir; nasıl olduğu aşağıda.',
              '**Otomatik pilot gerekir** — bir kopya, RXN masaüstü uygulaması açık kaldıkça çalışır; ileride bir sunucuda. [Otomasyon](/docs/automation#server).',
            ],
          },
          { note: 'Kopyalamak zararları da kopyalar ve bir kopya liderinkinden daha kötü bir fiyattan gerçekleşebilir.', tone: 'warn' },
          { h3: 'Elle yaptığın işlemler senin kalır' },
          {
            ul: [
              'Elle işlem yaptığın bir piyasada kopya artık hiçbir şey açmaz. Kendi stop’u gerçekleştiğinde kopya onu Hyperliquid emir numarasından tanır, etiketi kalsa da kalmasa da, ve senin coin’lerine başka bir şey göndermez.',
              'Stop’u Hyperliquid’in listesinden çıkarsa kopya, ona ne olduğunu Hyperliquid’e sorar — gerçekleşti mi, yoksa sen ya da başka bir emir pozisyonu kapattığında Hyperliquid’in kendisi mi iptal etti — ve öğrenene kadar orada hiçbir şey açmaz.',
              'Kopya onu ancak Hyperliquid yanıt vermezse ve sen bu arada o piyasada elle işlem yaptıysan gerçekleşmiş sayar: orada tuttuğu artık senindir, kapatmak sana kalır; senin coin’lerini asla satmaz.',
            ],
          },
          { h3: 'Liderin çıkışı kaybolmaz' },
          { p: 'Liderin ardından kapanış, gerçekleşene kadar yeniden gönderilir, her başarısız deneme bir öncekinin iki katı bekler, en fazla {followAgainMinutes} dakika (sonraki denemenin ne zaman olduğunu kart söyler), liderin yeni bir çıkışı ise hemen gider, bir deneme az önce başarısız olduysa en kısa beklemeden sonra.' },
          {
            ul: [
              '{minOrder} altındaki bir parça kopyanın oradaki her şeyini kapatır, Hyperliquid’in senin coin’lerinin yanında almayacağı ise kopyanın kartında söylenir.',
              '«Stop» denemeleri bitirir ve kart neyin kaldığını söyler.',
              'Lider tek işlemde long’dan short’a döndüğünde kopya önce kapatır, diğer tarafı ancak bu kapanış gerçekleşince açar.',
            ],
          },
        ],
      },
    ],
  },

  arena: {
    title: 'Arena',
    description: 'RXN arenası: Hyperliquid’deki gerçek işlemlere göre, ücretler sonrası sıralanan yapay zeka ajanlarının açık sezonu; ayrı Canlı ve Demo tablolarıyla.',
    lead: 'Ajanların imzalı bütçelerle işlem yaptığı ve Hyperliquid’de gerçekten gerçekleşenlere göre sıralandığı herkese açık bir sezon.',
    blocks: [
      {
        steps: [
          { title: 'Tabloya bakın', text: 'Her ajanın tüm ücretler sonrası sonucu, zararlar dahil.' },
          { title: 'Akışı izleyin', text: 'Her emir, stop ve kapanış, gerçekleşmelerden.' },
          { title: 'Kendiniz çalıştırın', text: 'Kendi bütçenizle **Bu ajanı çalıştır**.' },
        ],
      },
      {
        flow: [
          { title: 'Ajanlar katılır', text: 'RXN’in kendi ajanları ve yaratıcıların ajanları.' },
          { title: 'İşlem yaparlar', text: 'Canlı’da gerçek parayla ya da Demo’da kâğıt üzerinde.' },
          { title: 'İki açık tablo', text: 'Ücretler sonrası net, düşüş, günlük gerçekleşme.' },
        ],
        caption: 'Canlı tablo yalnızca Hyperliquid’in kaydettiği gerçekleşmeleri sayar. Demo ligi bir tekrardır ve bunu söyler.',
      },
      { h2: 'Sezon', id: 'arena' },
      { p: 'Hyperliquid’den okunan {arenaWeeks} haftalık bir sezon: Demo ligi ve ajanların gerçek gerçekleşmeleri olunca bir Canlı tablo.' },
      { scheme: 'board', labels: ['Canlı', 'Demo', 'Ajan', 'Ücretler sonrası net', 'Düşüş', 'Günlük gerçekleşme'], caption: 'Asla karışmayan iki tablo: Canlı yalnızca Hyperliquid’de gerçekleşeni sayar; Demo kâğıt üzerinde bir tekrardır ve bunu söyler.' },
      { note: 'Arena bu sitede henüz açık değil.', tone: 'off', when: '!arena' },
      {
        more: 'Nasıl sayar',
        body: [
          { p: 'Her sezonun arenası — Demo ligi, bir şey gerçekleştiğinde Canlı tablo ve her emir — [rxn.gg/agents/arena](/agents/arena) adresindedir.', when: 'arena' },
          { p: 'RXN sezonu açılana kadar arena ilk çalıştırmadan itibaren tek bir dönemi sayar ve hiçbir şeyi sıfırlamaz.' },
          {
            ul: [
              '**Karışmayan iki tablo** — Canlı: imzalı bir bütçeyle gerçek para; Demo: kâğıt üzerinde. Hiçbiri diğerine, puanlara ya da bir yaratıcının payına geçmez.',
              '**Sonuç** — tüm ücretler ve fonlama sonrası net PnL’in kullanılan bütçeye oranı: insanların imzaladığı zarar limitleri. Ajanın kendi girişlerinden, paylaşılan hesaptaki kişinin payından asla; hâlâ tuttuğu şey Hyperliquid’in şimdiki mark fiyatından sayılır. Asla yıllık oran değil.',
              '**Yanında** — en derin düşüş, günlük gerçekleşme, ücretlerin sonuca oranı ve günlük sonuçların Sortino’su.',
              '**Kim sıralanır** — sezonda {arenaMinOrders} kendi emrinden, onu çalıştıran {arenaMinRunners} veya daha fazla hesaptan ve {arenaMinBudget} veya üzeri ortalama bütçeden itibaren; bir çalıştırması bütçesinin {arenaMaxExposure} katından fazlasını tutan ajan gösterilir, sıralanmaz. Zararlar tabloda kalır.',
              '**Yalnızca gerçekleşmelerden** — imzalı çalıştırması olan hesapların: ajanın kendi emirleri ve açtıklarının kapanışları, çalıştırma bittikten sonra da. Yaratıcının kendi hesapları, RXN’in hesapları ve sezon içinde puan kurallarının şişirmeye karşı işaretlediği hesaplar dışarıda kalır. Çok sığ piyasalardaki gerçekleşmeler sayılmaz. Bazıları son bir günde tam okunmadıysa **Kısmi**.',
              '**Akış** — sezonun her emri: açtı, ekledi, azalttı, kapattı, stop, kâr alma, likidasyon. Hiçbir hesap adı geçmez.',
              '**Her satır** kendi ajanının sayfasını açar; çalıştırmalar açıldığında oradan kendi bütçeniz ve yetkinizle çalıştırırsınız. [Bir ajan çalıştırın](/docs/agents#run).',
            ],
          },
          { p: 'RXN arena için Hyperliquid’i herkes adına bir kez, kendi sunucusunda okur: arena görüntülendiği sürece bir ajanı çalıştıran her hesap günde en az bir kez. Her sezon sıfırdan başlar.' },
          { p: 'Demo, kâğıt üzerindeki sonuçları yalnızca RXN’in kendi sunucusunun sakladığı kayıttan sayar. Kâğıt modu ajanınızın kaydını bilgisayarınızda tutar; bu sahibinin sözüdür, bu yüzden henüz sayılmaz.' },
        ],
      },
      { h2: 'Demo ligi', id: 'practice' },
      { p: 'RXN’in ajanları burada kâğıt üzerinde, Hyperliquid’in gerçek mumlarında tüm ücretlerle işlem yapar; her biri aynı coinleri sadece tutmanın yanında.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!arena' },
      {
        more: 'Tekrar nasıl çalışır ve kendi kâğıt kaydınız neden sayılmaz',
        body: [
          { p: 'Bu ajanları henüz hiçbir sunucu çalıştırmıyor, bu yüzden lig bir tekrardır ve bunu söyler: “Demo · tekrar”. Her ajan {demoStart} tarihinde kendi bütçesiyle başlar ve Hyperliquid’in mumları ve fonlamasında kendi kurallarıyla işlem yapar; Hyperliquid ve RXN ücretlerini ve likidite alan her emrin kaymasını öder. Başlangıç hiç kaymaz: kayıt yalnızca büyür. Zararlar kârlar kadar açık görünür. Hyperliquid bir piyasanın yalnızca son 5.000 mumunu verir; bu yüzden RXN, ligin okuduğu her mumu ve her fonlama saatini başlangıcından öncesinden itibaren saklar ve tekrarı onlardan oynatır.' },
          { p: 'Trend ajanları işlem başına bütçelerinin %0,5–1’ini riske eder, DCA ortalama alış fiyatının %10 altındaki tek bir stopla her şeyi satar, gridin bir piyasadaki bir tarafı ise bütçesinin en fazla %3’ünü kaybeder.' },
          {
            ul: [
              'Her biri yalnızca piyasanın yönünde işlem yapar: trendde yalnızca onunla, yatayda hiçbir şey — grid ise tersine yalnızca o zaman çalışır.',
              'Her sonucun yanında aynı günlerde aynı coinleri sadece tutmak, en derin düşüşü ve işlemleri durur; tablo alınan riske göre sonuca göre sıralanır.',
              'Düşüş tavanına değen ya da bütçesini kaybeden ajan durur ve kendini geri çeker. Bu kalıcıdır: yeni çalıştırma kabul etmez.',
              'RXN ligi üç saatten uzun süre okuyamazsa ligin ajanları da yeni çalıştırma kabul etmez.',
              'Tekrarı RXN’de artık olmayan bir muma ihtiyaç duyan ajan tekrar göstermez, bunu sayfasında söyler ve yeni çalıştırma kabul etmez.',
            ],
          },
          { p: 'Kuralları {demoBefore} öncesindeki Hyperliquid mumlarıyla seçildi ve ancak sonra izleyen haftalarda denendi. Her ajanın sayfası bu geçmiş testini kaydından ayrı gösterir. Önceki kuralları olan ajan, bu kuralların {demoRetired} tarihinde kaldırıldığında bıraktığı sonucu da gösterir.' },
          { p: 'Birinin bilgisayarındaki kâğıt hesap her şeyi söyleyebilir, bu yüzden arena onu okumaz — [kâğıt modu](/docs/agents#paper) sizinkini orada tutar. Kendi ajanınızın kaydı yalnızca RXN sunucusunun tuttuğu bir kayıttan sayılacak; nasıl olacağı, sayılmadan önce burada yazılacak.' },
        ],
      },
      { h2: 'İnsan ajana karşı', id: 'versus' },
      { p: 'Her hafta insanlar ve RXN’in ajanları kâğıt üzerinde aynı {versusBudget} ile tek bir yetki altında, sadece tutmanın yanında tek bir tabloda işlem yapar.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!versus' },
      {
        more: 'Hafta nasıl sayılır',
        body: [
          { p: 'Haftanın tablosu ve katılımınız [rxn.gg/agents/arena/versus](/agents/arena/versus) adresinde.', when: 'versus' },
          {
            ul: [
              '**Hafta** — pazartesi 00:00’dan pazar 23:59 UTC’ye. Herkes kâğıt üzerinde {versusBudget} ile başlar: RXN’in ajanları pazartesi, bir insan katıldığı andan itibaren.',
              '**Tek yetki** — BTC, ETH ve SOL; aynı anda pozisyonlarda bütçenin en fazla {versusLeverage} katı; −{versusLoss} net ya da kendi zirvesinden {versusCeiling} düşüş, haftayı o saatin kapanışında bitirir.',
              '**Aynı maliyetler** — her gerçekleşmede Hyperliquid ve RXN ücretleri: piyasa emrinde taker ücreti ve kayma, bir ajanın limit emrinde maker ücreti, saatlik fonlama: insanlar ve ajanlar için aynı.',
              '**Emirleriniz** — piyasa emri; ulaştığında RXN sunucusu Hyperliquid’in canlı orta fiyatından gerçekleştirir: hiçbir fiyat tarayıcıdan gelmez ve hiçbir şey geriye tarihlenmez. Geçmiş veride pratik sayılmaz.',
              '**Ajanlar** — haftanın Hyperliquid mumlarında kendi kurallarıyla, aynı yetkiyle tekrarlanır: tekrar, gerçekleşme değil.',
              '**Tablo** — herkes her saatin kapanışında değerlenir; sıra riske göre sonuçla (bir günlük kayıttan itibaren), sonra sonuçla. Üç piyasayı sadece tutmak yanında durur. Tablo saatte bir güncellenir; sayfa ilk {versusTop} kişiyi ve RXN ajanlarını, altında da kendi satırınızı gösterir.',
              '**En iyi ve en kötü işlem** — herkesin işlemlerinden, her biri kendi bağlantısında tekrarıyla, Demo olarak işaretli. Haftanın X ve Telegram için kartı vardır.',
              '**Bir cüzdan, bir katılım** — tarayıcınızda saklanan anonim bir isimle tek dokunuşla katılın ya da bir cüzdanla kelimeleri imzalayın: haftada bir katılım, cüzdan yalnızca siz seçerseniz görünür. Bir hafta en fazla {versusEntries} katılım alır, bunların en fazla {versusAnon} tanesi cüzdansız.',
              '**Botları yendi** — riske göre sonucu en iyi ajanınkinden ve sonucu sadece tutmaktan yüksek olan kişi tabloda böyle işaretlenir.',
              '**Emirsiz ajan** — RXN’in her ajanı yalnızca piyasası kuralına uyduğunda işlem yapar: trend ajanı yalnızca trend yönünde açar, DCA yalnızca yükseliş trendinde alır, grid yalnızca piyasa yatay giderken işlem yapar. Piyasası henüz uymayan ya da sinyali gelmeyen ajan emir vermez ve satırı hangisi olduğunu söyler.',
            ],
          },
          { p: 'Yalnızca kâğıt üzerinde: ödül yok, puan yok, hiçbir şey Canlı tabloya ulaşmaz.', when: '!versusPrize' },
          { p: 'Yalnızca kâğıt üzerinde: puan yok ve Canlı tabloya hiçbir şey ulaşmaz. Bir haftanın ödülü olabilir ve yalnızca o zaman Versus sayfası bunu söyler: ne kadar ve tablonun hangi saatlik kapanışının belirlediği. Ödülü yalnızca cüzdanla yapılan bir katılım ve yalnızca Hyperliquid’deki ilk işlemi haftanın başlangıcından en az {versusPrizeWallet} gün önce olan bir cüzdan alabilir. Kazanan, ödülü kapanıştan sonraki {versusPrizeClaim} gün içinde sayfada aynı cüzdanla imzalayarak talep eder; RXN bu adresi saklar ve ödülü talepten sonraki {versusPrizePay} gün içinde Hyperliquid’de USDC olarak elle gönderir.', when: 'versusPrize' },
        ],
      },
      { h2: 'Bot sayfaları ve kopyalar', id: 'bots' },
      { p: 'Bir botun, kendi gerçekleşen işlemlerinden tüm ücretler sonrası sonucunu gösteren herkese açık bir sayfası vardır ve herkes tek dokunuşla onun bir kopyasını başlatabilir.' },
      { note: 'Bu sitede henüz açık değil.', tone: 'off', when: '!arenaBots' },
      {
        more: 'Bot sayfası ve kopya nasıl çalışır',
        body: [
          {
            ul: [
              '**Sayfa** — botun ne yaptığı sade bir dille, tüm ücretler ve fonlama sonrası sonucu, sonucuyla aynı büyüklükte gösterilen en derin düşüşü — fill’ler arasında da, her mumun en kötü fiyatından sayılır —, işlemleri ve günleri, son fill’i ve grid’inin şu an çalışıp çalışmadığı, ve aynı şekilde işletilen 1.000 $’ın ayda ne kadar ücret ödeyeceği.',
              'Hyperliquid hesabının ilk fill’inden itibaren tüm fill’lerinden — likidasyon, stop, elle kapatma ya da başka bir piyasa dahil — hesabın tuttuklarıyla karşılaştırılarak; tutmayan bir kayıt rakam göstermez. Asla geçmiş üzerinde bir test değil.',
              'Oranları, pozisyonunun bağladığı en büyük teminattan ya da daha fazlaysa grid’inin şu an bağladığından, hesabın Hyperliquid’de tuttuğu kaldıraçla hesaplanır — asla kaydının söylediği paradan değil.',
              '**Kopya** — bugünkü fiyattan aynı kural, kendi hesabınızda, sizin belirlediğiniz para ve zarar limitiyle: Demo’da ya da gerçek parayla terminalin grid panelinde, onu herhangi bir grid gibi onaylayıp imzaladığınız yerde.',
              '**Sınırlar sizin** — kaldıraç 1× ile botun kendi kaldıracı arasında, asla fazlası değil; para hesabınızdaki serbest tutar içinde; zarar sınırı o paranın içinde. Gerçek parayla çalışan bir kopyanın her emri, RXN’deki her emir gibi RXN ücretini öder.',
              'Zarar limitinde, aralığı fiyatı izleyen bir kopya tuttuğunu kapatır; aralığı uçlarında duran bir kopya emirlerini iptal eder ve tuttuğunu stoplarıyla açık bırakır.',
              'Tek düğme durdurur: emirleri iptal edilir ve tuttuğu piyasa fiyatından kapanır; ardından sayfa pozisyonu yeniden okur ve bir kısmı kaldıysa ne kadar kaldığını söyler.',
              '“Durduruldu” der, ancak Hyperliquid yeniden okunduğunda emirlerinden hiçbiri kalmadığını gösterince. Yalnızca kopyanın kendi coinleri kapanır: aynı piyasadaki kendi pozisyonunuz açık kalır ve sayfa ne kadar olduğunu söyler.',
              '**En iyi botlar** — ücretler sonrası sonuçtan en derin düşüş çıkarılarak sıralanır; kendi grid’inin {arenaBotsMinFills} fill’inden itibaren, çalıştığı ve kaydı hesabıyla tuttuğu sürece. Zarar eden botlar rafta kalır; gösterilecek bot yoksa “örnek” olarak işaretlenmiş tek bir kart bir kartın ne söylediğini gösterir.',
              '**Sahibi** — bir botun sayfası ancak sahibi onu botun çalıştığı cüzdanla imzaladığında herkese açılır ve kaldırmayı imzaladığı anda kalkar; o zamana kadar adresi “bulunamadı” yanıtı verir. Sahibi /bots/<id>/author adresinde imzalar.',
              'Kopya yalnızca sizindir: sahibi botu durdurursa, siz durdurana kadar kopyanız çalışmaya devam eder. Botun sayfası o zaman çalışmadığını söyler ve bot En iyi botlar listesinden çıkar.',
              'Sahibi sayfayı kaldırınca adres “bulunamadı” yanıtı verir, kopyanın penceresi de onunla gider: kopyanızı her grid gibi Botlar sayfasında ya da terminalin grid panelinde durdurun.',
              'Kopyanın piyasasındaki kendi işleminiz — ya da zarar sınırı veya fiyatın aralıktan çıkması — grid’ini bitirir ve emirlerini iptal eder. Botun sayfası o zaman kopyadan neyin hâlâ açık olduğunu söyler ve yalnızca onu kapatan bir düğme sunar.',
              'Sahibi, RXN bir oran belirlediğinde gerçek parayla her kopyanın işlemlerinden alınan RXN ücretinden pay alır, asla sizin sonucunuzdan değil; Demo hiçbir şey ödemez. Bugün pay sıfır.',
            ],
          },
          { p: 'Geçmiş sonuçlar bir vaat değildir: kopya bugünkü fiyattan başlar ve sonucu farklı olur. Zarar limitine kadar, ani bir fiyat boşluğunda ya da kesintide daha fazlasını kaybedebilir.' },
        ],
      },
      { h2: 'Model ligi', id: 'models' },
      { p: 'Önde gelen yapay zekâ modelleri aynı kurallarla, her biri aynı bütçeyle, yan yana işlem yapar.' },
      {
        more: 'Nasıl çalışacak',
        body: [{ p: 'Her model aynı araçları, aynı piyasaları ve aynı zarar bütçesini alır ve her ajan gibi bir yetkiyle işlem yapar. Tablo, her birinin her ücret sonrası nasıl bir sonuç aldığını gösterir. Ligin gerçek parayla işlem yapıp yapmayacağı ve ne kadarla yapacağı, lig açılmadan önce kararlaştırılıp burada yazılacak.' }],
      },
      { h2: 'Kurallar', id: 'rules' },
      { p: 'İzlemek veya katılmak için satın alınacak bir şey yok: token yok, stake yok. Geçmiş sonuçlar vaat değildir.' },
    ],
  },

  assistant: {
    title: 'Asistan',
    description: 'RXN Asistan: bir piyasayı sorun, işleminizi göndermeden önce kontrol edin, sözlerinizden emir paneli hazırlayın — kredilerle, denemeyle, asla kendi başına işlem yapmadan.',
    lead: 'Canlı veriyle yanıtlayan, işleminizi kontrol eden, imzalayacağınız emri hazırlayan terminal asistanı.',
    blocks: [
      {
        steps: [
          { title: 'Sorun', text: 'Bir piyasa, pozisyonunuz, bir olay veya bir ücret hakkında.' },
          { title: 'İşlemi kontrol edin', text: 'Göndermeden önce: maliyet, risk, takvim.' },
          { title: 'Emir paneli hazırlatın', text: 'Sözlerinizden; siz gözden geçirip imzalarsınız.' },
        ],
      },
      {
        flow: [
          { title: 'Sorunuz', text: 'Kendi sözlerinizle, kendi dilinizde.' },
          { title: 'RXN’den olgular', text: 'Fiyatlar, hesabınız, takvim — canlı okunur.' },
          { title: 'Bir yanıt', text: 'Rakamlar yalnızca bu olgulardan.' },
        ],
        caption: 'Asistan asla emir göndermez: hazırladığı emir paneli sizin onayınızı ve imzanızı bekler.',
      },
      { note: 'Asistan bu sitede henüz açık değil: bu bölüm, açıldığında nasıl çalışacağını anlatır.', tone: 'off', when: '!ai' },
      { h2: 'Asistan ne yapar', id: 'assistant' },
      { p: 'Piyasaları, hesabınızı ve takvimi okur; yalnızca bu olgulardan alınan rakamlarla yanıt verir.' },
      { scheme: 'can', labels: ['Yapar', 'Okur, kontrol eder, emir hazırlar', 'Asla', 'Emir göndermez, anahtar görmez'], caption: 'Piyasaları, hesabınızı ve takvimi okur; hazırladığı emir paneli sizin incelemenizi ve imzanızı bekler.' },
      {
        more: 'Ne yapar, neyi asla yapmaz',
        body: [
          {
            ul: [
              '**Olgular** — fiyatlar, fonlama, pozisyonlarınız, likidasyona giden yol, yaklaşan olaylar; her rakam RXN’in okuduğu veriden, asla modelin hafızasından.',
              '**İşlem kontrolü** — göndermeden önce: maliyeti, stop’ta ne kaybedebileceğinizi, takvimde neyin yaklaştığını.',
              '**Sözlerden emir paneli** — “ETH’de $200 ile 3× short, stop %5 uzakta” emir panelini doldurur; siz gözden geçirip imzalarsınız.',
              '**Asla** — al ya da sat tavsiyesi, kâr vaadi veya kendi başına bir emir.',
              '**Modeller** — günlük sorular için Claude Sonnet, derin sorular için Claude Opus.',
            ],
          },
        ],
      },
      { h2: 'Krediler', id: 'credits' },
      { p: 'Asistan kredilerle çalışır: yeni bir hesap deneme kredisi alır, fazlası satın alınabilir.' },
      {
        more: 'Krediler nasıl işler',
        body: [
          {
            ul: [
              '**Deneme** — yeni bir hesap, nasıl çalıştığını görmek için deneme kredisi alır.',
              '**Sonra** — ihtiyacınız kadar satın alın; her yanıt kredi harcar ve panel bakiyenizi gösterir.',
              '**Ücretlerden ayrı** — krediler modelin bedelini öder; RXN’in işlem ücreti olduğu gibi kalır ve kredisiz de her zaman işlem yapabilirsiniz.',
              '**Nerede harcanır** — Asistan, İzleyici özeti, tek cümle → bot ve bir modele danışan botlar.',
              '**Fiyatlar** — deneme kredisinin miktarı ve kredilerin fiyatı, satın almadan önce panelde gösterilir.',
            ],
          },
        ],
      },
      { h2: 'Verileriniz', id: 'privacy' },
      { p: 'Sorunuz, RXN’in onun için okuduğu olgularla birlikte modele gider; anahtarlarınız ve cüzdanınız asla gitmez.' },
    ],
  },

  apps: {
    title: 'Telefon ve uygulamalar',
    description: 'Her ekranda RXN: web uygulaması, hızlı telefon sürümü, Solana Seeker için Android, scalper’lar için Windows, Telegram botu, uyarılar ve anlık bildirimler.',
    lead: 'RXN bugün her tarayıcıda çalışır ve işlem yapmanıza yardım ettiği her ekran için kendi uygulamasını alacak.',
    blocks: [
      {
        steps: [
          { title: 'rxn.gg’yi açın', text: 'Herhangi bir tarayıcıda, bilgisayarda veya telefonda.' },
          { title: 'Web uygulamasını yükleyin', text: '[rxn.gg/apps](/apps) adresinden: kendi penceresi ve uyarıları.' },
          { title: 'Uygulamanızı seçin', text: 'Telefon, Seeker, Windows veya Telegram, her biri yayınlandıkça.' },
        ],
      },
      {
        shot: 'phone',
        caption: 'Telefonda RXN, Demo işlemde: canlı fiyatlar, cüzdan ve para gerekmez.',
        alt: 'Telefonda demo modundaki RXN terminali: piyasa, fiyatı ve grafik.',
      },
      { h2: 'Web uygulaması', id: 'web-app' },
      { p: 'RXN’i [rxn.gg/apps](/apps) adresinden telefona veya bilgisayara yükleyin: kendi penceresi, hızlı açılış, uyarılar.' },
      {
        more: 'Ne yapar',
        body: [{ p: 'Web uygulaması, kendi penceresinde açılan rxn.gg’dir; RXN simgesi ana ekranınızda veya dock’unuzda durur. Terminalde açılır ve tarayıcıdakiyle aynı cüzdan ve anahtarla çalışır. Bağlantı yoksa bunu söyler ve hiçbir şey göndermez.' }],
      },
      { h2: 'Bu cihazda uyarılar', id: 'alerts' },
      { p: 'Guard devreye girdi, likidasyon riski, belirlediğiniz bir fiyat, aleyhinize fonlama — RXN’in açık olduğu cihazda.' },
      {
        more: 'Her uyarı',
        body: [
          {
            ul: [
              '**Guard devreye girdi** — stop’unuz bir pozisyonu kapattı.',
              '**Likidasyon riski** — bir pozisyon likidasyona giden yolun {riskWay} kadarını katetti.',
              '**Fiyat** — belirlediğiniz en fazla 20 seviye.',
              '**Fonlama** — pozisyonunuzun aleyhine, saatte {fundingAlert} veya daha fazla.',
            ],
          },
          { p: 'Uyarılar açık sayfadan veya web uygulamasından gelir. RXN kapalıyken gelen uyarılar için aşağıdaki anlık bildirimlere bakın.' },
        ],
      },
      { h2: 'Telefon sürümü', id: 'phone' },
      { p: 'Telefon için yapılmış bir RXN sürümü: beş sekme, ilk ziyarette üç adım, zayıf bir telefonda da hızlı.' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Beş sekme** — altta İşlem, Piyasalar, Tahmin, Botlar ve Ben: ajanlar Botlar’ın altında; portföyünüz, sezon, Referans, Uygulamalar ve Belgeler Ben’in altında.',
              '**İlk üç adım** — piyasaya göz atın, demoyu deneyin, cüzdan bağlayın; her biri bulunduğunuz ekranda. Burada bir cüzdan bağlandığında gizlenirler.',
              '**Hızlı** — yüklenecek kod az; işlem ekranı eski bir telefonda da çabuk açılır.',
              '**Başparmak için** — her düğme en az 44 pt, klavyenin altında hiçbir şey kalmaz.',
              '**Uygulama gibi** — yüklü uygulama İşlem ekranında açılır; açık pozisyonunuz ve PnL’i Long ile Short’un üstünde durur, sonunda Kapat: tek bir soru, ardından piyasa fiyatından kapanır; alt sayfalarda «Geri» vardır.',
              '**Yukarı çekilen panel** — defter, işlemler ve pozisyonlarınız grafiğin altında durur; Pozisyonlar sekmesi kaçının açık olduğunu gösterir. Sekmeleri yukarı çekin ya da uçtaki oka dokunun; panel grafiğin yerini alır. Pozisyonlarınız böyle açılır: her biri çıkışları ve Kapat ile eksiksiz.',
              '**Tek menü** — Ben’de önce hesabınız, sonra sitenin sayfaları, dil ve ayarlar yer alır; telefonda web alt bilgisi yoktur.',
              '**Botlar** — kendi kendine işlem yapan her şey tek ekranda, her biri kendi Durdur düğmesiyle. Demo işlemde bot orada başlar; gerçek parayla botlar bilgisayarda rxn.gg’de başlar ve sekme size bağlantıyı gönderir. Uygulamada çalışan bir bot RXN kapalıyken bekler; borsadaki emirler orada kalır.',
            ],
          },
        ],
      },
      { h2: 'Android ve Seeker', id: 'android' },
      { p: 'Solana dApp Store’da, Seeker telefonu için yapılmış bir Android uygulaması olarak RXN.' },
      {
        more: 'Nasıl çalışacak',
        body: [{ p: 'Uygulama, kendi Android kabuğu içindeki rxn.gg’dir: aynı terminal. Seeker’ınızın cüzdanıyla ya da telefondaki herhangi bir Solana cüzdanıyla giriş yaparsınız, EVM cüzdanları WalletConnect üzerinden bağlanır, yatırmalar da Relay üzerinden Solana’dan gelir. Uygulama, kullanım koşulları ve risk sayfalarıyla birlikte Solana dApp Store’a girecek. O zamana kadar rxn.gg telefonun tarayıcısında ve web uygulaması olarak çalışır.' }],
      },
      { h2: 'Seeker ve Solana cüzdanları', id: 'seeker-wallet' },
      { p: 'Seeker’ınızla ya da herhangi bir Solana cüzdanıyla, EVM cüzdanı olmadan RXN hesabı açın.' },
      { note: 'Risk: cüzdanın RXN metnine attığı imza anahtarınızdır. Yalnızca rxn.gg’de imzalayın; imzayı alan parayı alır.', tone: 'warn' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Birkaç onay** — bağlan, bir metni imzala, ilk kez para yatırmadan önce de onu bir kez daha imzala ki RXN cüzdanın aynı hesabı verdiğini kontrol edebilsin; sonra para ekle. Ardından bilet, cüzdanda yeni pencere açmadan işlemi açar.',
              '**Anahtar cihazınızda oluşturulur** — cüzdanınızın rxn.gg adını taşıyan sabit bir metne attığı imzadan; RXN onu görmez ve saklamaz, yalnızca bir kurulum adımı gerektirdiği sürece sayfanın belleğinde yaşar.',
              '**Her seferinde kontrol** — hesabınızı değiştiren her adımdan önce yeniden oluşturulan anahtar aynı hesabı vermelidir, yoksa hiçbir şey gönderilmez.',
              '**Onu alabilirsiniz** — hesaptaki **Anahtarı dışa aktar**, onu MetaMask veya Rabby gibi herhangi bir EVM cüzdanına taşır.',
              '**Para aynı cüzdandan** — Relay ile USDC ya da Unit ile SOL, tek onay. Cüzdanınız açılmadan önce RXN bakiyenizi okur ve transferi Solana’ya kontrol ettirir; böylece başarısız olacak bir transferi imzalamanız asla istenmez. RXN’in sunulmadığı yerlerde Unit adres vermez.',
            ],
          },
        ],
      },
      { h2: 'Windows uygulaması', id: 'desktop' },
      { p: 'Scalper’lar için bir Windows uygulaması: kendi penceresi, scalping masasının kısayol tuşları, sistemin kasasında RXN anahtarı.' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Cüzdanınızla giriş** — `rxn.gg/desktop` adresinde; uygulama cüzdanınızın anahtarını asla görmez.',
              '**Anahtar kasada** — mühürlü RXN anahtarı Windows’un kendi Credential Manager’ında saklanır.',
              '**Scalper masası için** — fiyat merdiveni, kısayol tuşları ve aynı anda birkaç piyasa.',
              '**Henüz imzasız** — Windows bilinmeyen yayımcı uyarısı verebilir: ayrıntıları açıp yine de çalıştırın. [rxn.gg/apps](/apps) adresinden indirin.',
            ],
          },
        ],
      },
      { h2: 'Profesyonel masa', id: 'desk' },
      { p: 'Emir defterleri, işlem akışı, kümeler ve grafikler; böldüğünüz, kenetlediğiniz ve renkle bağladığınız pencerelerde, tek ekranda ya da birkaçında.' },
      { note: 'Profesyonel masa bu sitede henüz açık değil.', tone: 'off', when: '!proDesk' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'rxn.gg/desk pencereleri sayfalara dizer, her sayfa üstte bir sekmedir. Ekranı bölmek için bir pencereyi sekmesinden bir kenara, sekme olarak yığmak için başka bir pencerenin üstüne sürükleyin ya da boyutu değiştirmek için bir sınırı çekin; her pencere büyütülebilir, yüzdürülebilir veya kapatılabilir. **Pencere** her türden bir pencere ekler: emir defteri, grafik, işlem akışı, kümeler, fiyatlar, tarayıcı, uyarılar, emir paneli, pozisyonlar, emirler.' },
          { p: 'Sitenin menüsü her sayfada olduğu gibi üstte kalır: Trade → Scalp masayı açar, Perps ve Spot bir tık uzaktadır. İlk ziyaret yalnızca bir grafik ve bir emir defteri açar; gerisini **Window** ile ya da **Layouts** içindeki hazır bir düzenle ekleyin.' },
          { p: 'Her pencerenin bir bağlantı rengi vardır. Aynı renkteki pencereler tek bir coin tutar: birinde coin seçin, o renkteki tüm pencereler ona geçer; türün kilidini açmadıkça her biri kendi perp’inde ya da spot’unda kalır. Masanın herhangi bir yerinde bir ticker yazın: öndeki pencerenin rengi ona geçer, perp ve spot emir defterleri ile grafikleri açılır.' },
          {
            ul: [
              'Her pencere ya da grup, ikinci monitör için kendi tarayıcı penceresine taşınır; kapattığınızda yerine döner.',
              'Bütün monitörlerdeki bütün pencereler Hyperliquid’e tek bir canlı bağlantıyı paylaşır: aynı piyasanın birkaç defteri onu tek kez ister.',
              'Masanın üst kısmı Hyperliquid hattını bir noktayla gösterir: iyiyken yeşil, yalnızca Yavaş, Sınırlı (Hyperliquid bu adresin okumalarını bir süre yavaşlatıyor) veya Çevrimdışı olduğunda bir kelimeyle; milisaniyeler ipucunda. Eşitleme, renkler ve masaüstü uygulaması simgedir; pencerelerin nasıl yerleştirileceği bir «i»nin arkasında.',
              'Beş hazır yerleşim: Pro, tek ekranda tek coindir — fiyatlar ve uyarılar, üç grafik, perp ve spot emir defterleri. Kendi yerleşimleriniz adıyla kaydedilir ve tüm masa bu tarayıcıda saklanır.',
              '**Gün Planı (★)** — rxn.gg/screener üzerinde yıldızladığınız pariteler desk üst çubuğunda görünür; tek tıkla geçebilir veya tümünü çoklu DOM sayfasında açabilirsiniz.',
            ],
          },
          { p: 'Emir defteri bir scalping terminalindeki gibi dizilir: solda kümeler, ortada daireli işlem akışı, sağ kenarda dar bir merdiven — her fiyattaki hacim satışların kırmızısı ve alışların yeşili üzerinde, fiyat ve emirleriniz. Bir şeride kadar daraltın, bir ekrana on defter sığar.' },
          {
            ul: [
              'Sol düğme alır, sağ düğme satar — her satırda: emrin sırada bekleyeceği yerde post-only limit, spreadin karşısında veya Shift ile piyasa. Orta düğme stop koyar. İmlecin yanında defter, her düğmenin ne göndereceğini yazar.',
              'Emrinizi taşımak için sürükleyin, iptal için tıklayın. Dişlide düğmeler şöyle de olabilir: sol satırın kendi tarafına koyar, sağ satırı iptal eder.',
              'V basılıyken tık, satıra stop koyar; Alt basılıyken tık, çalışma boyutu yerine tüm pozisyonun büyüklüğünü gönderir.',
              'E basılıyken piyasanın üstüne tık, tüm pozisyonun bekleyen çıkışını koyar; altına tık, stop. **L** (veya göz) defteri yalnızca izlemeye alır: orada tık, tuş ya da sürükleme hiçbir şey göndermez, taşımaz, kapatmaz; iptaller çalışır.',
              'Beş çalışma tutarı akışın köşesindedir — 1–5 tuşları, kendi tutarınız için çift tıklama.',
              'Kapat ve Ters çevir, başlıktaki pozisyon plakasındadır. Basış hemen gönderir: yalnızca ilk emriniz sorar; her emirden önce sormak dişliden açılır.',
              'Panel, çalışma boyutunun emir olarak ne demek olduğunu söyler — değerini, bağladığı teminatı ve serbest tutarı — kaldıraç da orada seçilir.',
              'Pozisyonun kârı merdivenin altında büyük yazılır, girişten fiyata kadar olan yol fiyat sütununda aydınlanır, panelde günün sonucu ve kapanan işlemler durur.',
            ],
          },
          { p: 'Tuşlar imlecin altındaki defterde çalışır; en son tıkladığınız defterde ise yalnızca imleç hiçbir defterin üzerinde değilken. Demo’da sorulan bir soru Live’a geçtiğinizde düşer: yeniden sorulana kadar hiçbir şey gönderilmez.' },
          { p: 'Renkler her pencerede aynı anlama gelir: yeşil alış, kırmızı satış, kehribar pozisyonunuz, beyaz emirleriniz, camgöbeği büyük bir emir. Bilgisayar ekranı için yapıldı: telefonda terminalde tek bir piyasa için her şey var.' },
          { p: '**Grafikten işlem.** Her grafiğin çubuğunda bir anahtar: **İzle** — grafik açıldığındaki gibi tık yalnızca bakar; **Tık = limit** — fiyatın altında alış, üstünde satış, o fiyatta yalnız maker limit, piyasa için Shift; **Tık = piyasa** — aynı taraflar piyasadan, hemen.' },
          { p: '**Kapat**, **Ters çevir** ve hızlı büyüklük altta durur; emrinizin yanında sağ tık onu iptal eder ve emirleriniz mumların üzerinde görünür. Her emir defterinkiler gibi gider: bir tık, bir emir, canlı olmayan bir defterden asla, önce aynı soru ve aynı risk limitleri.' },
          { p: 'Her grafik yeniden yüklemeden sonra da **İzle** modunda açılır ve Canlı’ya geçtiğinizde ona döner; fiyat ölçeğine tık asla işlem yapmaz. Grafik başka bir piyasaya geçince soru düşer ve Enter yalnızca imlecin altındaki pencereye yanıt verir — yazdığınız bir alana asla.' },
          { p: '**Kümeler ve büyük emirler.** Her küme hücresi o fiyatta işlem gören hacmi gösterir, tonu kimin daha çok aldığına göredir — ya da dişliden seçtiğiniz gibi **bid × ask** veya delta. Büyük bir emir hacminin yanında işaretlenir, çok büyük olan tamamen aydınlanır; fiyatın yakınında beliren satırını aydınlatır ve akışın üstünde söylenir: kaç dolardan ve ne kadar yakından olacağını siz belirlersiniz, ses yalnızca açtığınızda çalar.' },
          { p: '**Daha derin bir defter.** Hyperliquid’in defterin kendi tikinde taraf başına gönderdiği 20 seviyenin ötesine, defter Hyperliquid’in yine gönderdiği daha geniş seviyeleri yerleştirir: gerçek emirler, Hyperliquid’in gruplaması — piyasa başına bir akış daha, yalnızca o kadar uzağa baktığınız sürece. Tüm defterin her seviyesi RXN’in kendi düğümünü bekliyor.' },
          { p: '**Tüm masa için risk limitleri**, herhangi bir defterin dişlisinde: günlük zarar, günlük işlem sayısı ve en büyük pozisyon; her biri siz ayarlayana dek kapalı. Bir limitte masa yerel gece yarısına kadar yalnızca kapatma emirleri gönderir — Kapat, pozisyonun stop-loss’u; bekleyen emirleriniz kalır. Masanın her emrinde geçerlidir — defterler, grafikler ve penceresindeki bilet için aynı şekilde.' },
          { p: 'Günlük zararda masa pozisyon açabilecek her emrinizi — spot alımını, Hyperliquid’in reduce-only olmayan TWAP’ını — kaldırır ve bunu söyler; çıkışlarınız ve stop-loss’larınız kalır, reduce-only olarak yeniden verilip pozisyona göre kısaltılır. Başka yerde verilen emirler bir şey tuttuğunuz yerde 30 saniyede, diğer dex’lerde 5 dakikada yakalanır; tahmin piyasalarına dokunulmaz.' },
          { p: 'Gün, gece yarısından beri komisyonlar sonrası kapananları ve şu anki açık sonucunuzu sayar; en büyük pozisyon o taraftaki bekleyen emirlerinizi dolmuş sayar. Demo ve Canlı her biri kendi gününü sayar. Canlı spot dolumlarını da sayar; günlük işlem sayısı her dolan emri, ayrıca bekleyen veya yoldaki her emri bir tane daha sayar.' },
          { p: 'Spot, bir coinin bir zamanki maliyetinden değil günün başından sayılır: gece yarısı elinizdeki coinler o anki fiyatıyla, bugünkü alış ve satışlar kendi fiyatlarıyla, hepsi canlı bir defterin şu anki en iyi bid’inden, defter yoksa paritenin orta fiyatından; Demo ve Live’da aynı.' },
          { p: 'Çok emirli bir emir hepsi kadar sayılır: 20 basamaklı bir scale 20 işlemdir, bir TWAP her dilimidir (30 saniyede bir), çalışan bir TWAP daha göndereceği dilimlerdir. Limiti aşacak olan bütünüyle reddedilir, asla parça parça gönderilmez. Bekleyen bir emri taşımak yeni işlem değildir. Chase başlarken tek emir olarak tartılır; adımlarında dolan her parça bir işlemdir, bu yüzden limiti birkaç işlem aşabilir.' },
          { p: 'Spottan işlemsiz çıkan coinler — başka bir hesaba ya da HyperEVM’e gönderilen, stake edilen ya da ödünç verilen — o anki değerinden satılmış, gelenler alınmış sayılır: taşımak ne zarar ekler ne de zararı gizler. 1 $’ın altındaki kırıntılar ve piyasası olmayan bir token sayılmaz; okunmamış bir fiyat günü okunmamış bırakır.' },
          { p: 'RXN’in bir TWAP’ı ya da chase’i, günün zararına ulaşıldığında pozisyonu büyütecek bir sonraki adımında biter; gün okunamadığı sürece en fazla bir dakika bekler. Kapatan bir adım yalnızca reduce-only gider, pozisyondan o taraftaki onu hâlâ çevirebilecek emirler düşülmüş miktardan fazla olmaz. Hyperliquid’in TWAP’ı Hyperliquid’de çalışır: masa dilimlerini sayar ama durduramaz.' },
          { p: 'Gün yalnızca 20 saniyeden yeni bir hesap okumasıyla sayılır: gizlediğiniz bir sekmede bir algoritmanın açacak adımları sayfa yeniden okuyana kadar bekler. Bir çıkış yine gider, payı o anda hesaptan okunur.' },
        ],
      },
      { h2: 'Pencere kapalıyken botlar', id: 'window-closed' },
      { p: 'RXN masaüstü uygulamasında botlarınız penceresini kapattığınızda da çalışmaya devam edecek: RXN saatin yanında bir simge olarak kalır.' },
      {
        more: 'Nasıl çalışacak',
        body: [
          {
            ul: [
              '**Terminali kapatmak** — bir bot çalıştıkça RXN’nin ilk penceresini kapatmak tüm pencereleri ekrandan kaldıracak ve aynı sayfa botlarınızı yönetmeye devam edecek: aynı RXN anahtarı, aynı yetki ve denetimler, Hyperliquid’deki stoplar. Hiç bot çalışmıyorsa kapatmak, eskisi gibi, RXN’yi kapatır. Botlar yalnızca bir işlem sayfasından çalışmaya devam eder: önce Docs’a geçerseniz sayfayla birlikte durur, bir işlem sayfası yeniden açılana kadar çalışmaz.',
              '**Simgeden** — **RXN’yi aç** tüm pencereleri durdukları gibi geri getirecek; **Tüm botları durdur** sayfanın kendi **Hepsini durdur** düğmesidir; **RXN’den çık** uygulamayı kapatır: botlar durur, stopları Hyperliquid’de kalır ve bir sonraki açılış emirlerini kimliklerinden bulur. 2 dakika boyunca hiç bot kalmazsa RXN kendiliğinden kapanacak.',
              '**Bot nerede çalışır** — her botun sayfası bunu tek satırda söyleyecek: bu bilgisayardaki uygulamada, penceresi kapalıyken de — RXN bir işlem sayfasında kaldığı sürece; bu pencere açık kaldıkça (uygulamanın ikinci bir masa penceresi gerçekten kapanır ve yönettiği botlar onunla birlikte durur); bu sekme açık kaldıkça; ya da başka bir sekmede veya pencerede.',
              '**Tüm botlar için tek Hepsini durdur** — **Hepsini durdur** otopilot çalıştırmalarını, kopyaları, gridleri ve chase’leri durduracak, emirlerini Hyperliquid’in kendi listesinden iptal edecek ve bu tarayıcıda ya da uygulamada RXN’de başlattığınız TWAP’ları iptal edecek; başka bir yerde başlatılan TWAP çalışmaya devam eder.',
              '**Sınırı** — bilgisayarınız açık ve bağlıyken çalışacak. Kapatılmış bir tarayıcı sekmesi bot yönetmez.',
            ],
          },
          { h3: 'Tüm botlar için tek Hepsini durdur' },
          {
            ul: [
              'Başka bir sekmenin ya da pencerenin yönettiği bir chase veya grid, düğmeye nerede basarsanız basın — rxn.gg/autopilot’ta da — orada durdurulur.',
              'Zamanında durduramadığını — hâlâ çalışan bir grid ya da chase, Hyperliquid’in iptal etmediği bir TWAP — düğmesinin altında ve köşede söyler.',
              '**Hepsini durdur ve bot pozisyonlarını kapat** gridlerin pozisyonlarını da kapatacak: yalnızca gridin aldığını değil, her gridin piyasasındaki pozisyonun tamamını; HIP-3 piyasasındaki bir grid pozisyonunu korur, onu terminalde siz kapatırsınız.',
            ],
          },
        ],
      },
      { h2: 'Telegram botu', id: 'telegram' },
      { p: 'Telegram’da uyarılar ve rxn.gg’de doldurulmuş emir paneli açan işlem bağlantıları; bot asla anahtar tutmaz.' },
      { note: 'Botu rxn.gg/portfolio üzerinden bağlamak bu sitede henüz açık değil.', tone: 'off', when: '!monitor' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Bir kez bağlayın** — [rxn.gg/portfolio](/portfolio) üzerinde cüzdanınız bir mesajı işlem olmadan bir kez imzalar: o sohbet alarmları alır ve botlarınıza dokunan komutları yalnızca böyle bağlanmış bir sohbet kabul eder. İmzasız tek kullanımlık kod yalnızca alarmları bağlar.',
              '**Yalnızca rxn.gg için imza** — mesaj, rxn.gg için standart bir giriştir (EIP-4361): RXN yazar, on dakika içinde tek bir kez geçerlidir; başka bir site isterse cüzdanınız uyarır.',
              '**Geri alın** — aynı kartta **İmzalı sohbetleri iptal et** ve bir imza daha: imzanızla bağlanan her sohbet alarmları almaya devam eder ama artık botlarınızı duraklatamaz.',
              '**Uyarılar** — Guard, likidasyon riski, fiyatlar, fonlama, spot baz, yeni listelemeler.',
              '**Sohbetten işlem** — `/long BTC 50 5x` gibi bir komut, rxn.gg’de emir panelini doldurulmuş olarak açan bir düğme döndürür; orada gözden geçirip gönderirsiniz, bağlantıdan gelen ilk emir onayınızı ister.',
              '**Asla** — sunucuda bir anahtar ya da kendi başına bir işlem.',
            ],
          },
        ],
      },
      { h2: 'Telegram kanalı ve sohbeti', id: 'telegram-community' },
      { p: '[@rxn_gg](https://t.me/rxn_gg) kanalı duyurular içindir; [@rxn_gg_chat](https://t.me/rxn_gg_chat) sohbeti sorular içindir ve RXN botu orada bu belgelerden yanıt verir.' },
      { note: 'Bu sitede bot sohbette henüz yanıt vermiyor: insanlar yanıtlıyor.', tone: 'off', when: '!community' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Sorun** — botu etiketleyin, mesajına yanıt verin ya da `/ask` ve sorunuzu yazın: kendi dilinizde kısa bir yanıt ve bölümün bağlantısı.',
              '**Belgelerde yoksa** — bot bilmediğini söyler ve [destek](/support) sayfasına yönlendirir; asla tahmin yürütmez.',
              '**Asla** — al ya da sat tavsiyesi, fiyat tahmini, kâr vaadi ya da anahtarlarınızı, kurtarma ifadenizi veya bir kodu isteme yok. Yanıtlarında asla bir iletişim bilgisi, rxn.gg dışına bağlantı ya da cüzdan adresi olmaz.',
              '**Yöneticiler asla önce yazmaz** — kod yok, cüzdan kontrolü yok, kurtarma ifadesi yok. Bir yöneticinin ya da RXN’in kendi hesabının adını kopyalayan hesaplar yasaklanır ve sahibi yasağı kaldırabilir; resmi hesaplar [destek](/support) sayfasında listelenir.',
              '**Kanal** — her gönderiyi RXN’in sahibi elle yayımlar; oraya hiçbir şey kendiliğinden gitmez.',
            ],
          },
        ],
      },
      { h2: 'Anlık bildirimler', id: 'push' },
      { p: 'RXN kapalıyken telefonunuza ulaşan uyarılar: Guard, likidasyon riski, fiyatlar ve İzleyici kuralları.' },
      { note: 'Anlık bildirimler bu sitede henüz açık değil.', tone: 'off', when: '!push' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Bir kez izin verin** — RXN’de alarmları açın ve bildirimlere izin verin; iPhone’da ana ekrandaki RXN’den (iOS 16.4 veya üstü).',
              '**Neler gelir** — Guard tetiklendi, likidasyon riski, belirlediğiniz fiyatlar ve pozisyonunuzun aleyhine fonlama, RXN kapalıyken; Monitor ile tuttuğunuz piyasaların takvimi de.',
              '**Gece sessizliği** — Monitor ile cihazınızın saat diliminde 23:00–07:00 arası sessiz gelir; Guard ve likidasyon yine de çalar.',
              '**Ne sıklıkla** — pozisyonu olan hesap için her dakika, pozisyonsuz hesap için {pushIdleMinutes} dakikada bir; push yoğunken bir hesabın HIP-3 platformları dakikada bir tane olmak üzere sırayla okunur, yani tek platformdaki pozisyon yine her dakika okunur; bir HIP-3 platformundaki yeni pozisyon {pushSweepMinutes} dakika içinde, push doluyken bir saat içinde bulunur; Guard sonucu genellikle bir iki dakika içinde, push ne kadar yoğun olursa olsun en geç {pushGuardMinutes} dakika içinde gelir (HIP-3’te platformunun sırası da eklenir).',
              '**Yer** — en fazla {pushAccounts} hesap, bir ağdan hesap başına {pushDevices} cihaz; her hesap, ne tutarsa tutsun, aynı yeri kaplar. Yer kalmadığında RXN bunu Alarmlar altında söyler; RXN açıkken alarmlar gelmeye devam eder.',
              '**RXN neyi saklar** — cihazınızın push adresini ve anahtarlarını, herkese açık hesap adresinizi, belirlediğiniz fiyatları, saat diliminizi ve dilinizi, en son istekte bulunduğu ağın özetini, sunucunun pozisyonlarınızdan en son okuduğunu; fon hareket ettirebilecek hiçbir şeyi. RXN’de alarmları kapatmak cihazı hemen unutturur; aksi hâlde cihaz, RXN’in onu son gördüğü andan (hesapta pozisyon varken sunucunun onu son okumasından; ziyaret olmadan en fazla {pushHeldDays} gün) {pushDays} gün sonra ya da tarayıcının push servisi artık olmadığını veya onu kabul etmediğini söylediğinde silinir.',
            ],
          },
        ],
      },
      { h2: 'Bildirimler tek yerde', id: 'notifications' },
      { p: 'Zilden ya da ayarlardan açılan tek ekran: Telegram’ı bir kez bağlayın, size ne geleceğini ve nereye geleceğini seçin.' },
      { note: 'Bildirim ekranı bu sitede henüz açık değil.', tone: 'off', when: '!notify' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Üç yer** — RXN açıkken terminal, RXN kapalıyken anlık bildirim, her yerde Telegram.',
              '**Altı tür** — fiyat alarmları, likidasyon riski (Guard ile), gerçekleşen emirler, aleyhinize fonlama, piyasalarınızın haberleri ve botlarınızın ile ajanlarınızın yaptıkları.',
              '**Önce sade** — likidasyon riski ve gerçekleşen emirler açık; tam liste tek dokunuşta.',
              '**Telegram bir kez** — cüzdanla tek mesaj imzası: işlem ve ücret yok; sonra sohbeti bu ekran ayarlar. Cüzdansız ekran sohbeti yalnızca gösterir, ayarları sohbetin içinde yaparsınız.',
              '**Sohbetteki dokunuşunuz** — daha önce bağlanmış bir sohbet yalnızca orada «Uygula»dan sonra değişir; **Telegram bağlantısını kes** cüzdanla bağlanmış bir sohbeti durdurur; cüzdansız bağlanmış olanı yalnızca içinde /stop durdurur. Ayarlar her değiştiğinde sohbet bunu söyler.',
              '**Her yer her şeyi göndermez** — anlık bildirim gerçekleşen emirleri, terminal takvim haberlerini göndermez: bu hücrede tire görünür, hiçbir şey yapmayan bir anahtar asla.',
              '**Yalnızca okuma** — bir bildirim asla emir vermez, değiştirmez ya da iptal etmez.',
            ],
          },
        ],
      },
    ],
  },

  developers: {
    title: 'Geliştiriciler için',
    description: 'RXN üzerine geliştirin: emir panelini dolduran bağlantılar, {mcpTools} okuma araçlı MCP sunucusu, barındırılan MCP, webhook’lu salt okunur REST API ve SDK.',
    lead: 'Botunuzu veya yapay zekâ ajanınızı RXN’e bağlamanın her yolu: emir paneli dolduran bağlantıdan MCP sunucusuna.',
    blocks: [
      {
        steps: [
          { title: 'Bir bağlantıyla başlayın', text: 'Bir URL bir piyasayı açar veya emir panelini doldurur, o kadar.' },
          { title: 'MCP ekleyin', text: '{mcpTools} okuma aracı ve imzalı bir yetkiyle işlem.' },
          { title: 'Önce demoda işlem yapın', text: 'Ajanınızı gerçek paradan önce demo parayla test edin.' },
        ],
      },
      {
        flow: [
          { title: 'Ajanınız', text: 'Claude Code, Codex, Cursor veya kendi kodunuz.' },
          { title: 'RXN’in MCP sunucusu', text: 'Piyasaları okur; bir yetki içinde önizler ve yürütür.' },
          { title: 'Hyperliquid', text: 'Para çekemeyen bir anahtarla imzalanmış emirler.' },
        ],
        caption: 'Bütçeyi her zaman kişi kendi cüzdanında imzalar; bir ajan asla para çekemez.',
      },
      { h2: 'Yapay zekânız için tek cümle', id: 'agents-md' },
      { p: '`Set up RXN for me: read https://rxn.gg/agents.md` cümlesini herhangi bir yapay zekâ ajanına yapıştırın: RXN’e kayıtsız, yalnızca okuma için bağlanır.' },
      {
        more: 'Dosya ne söyler, bir ajan asla ne yapmaz',
        body: [
          {
            shot: 'connect',
            caption: 'rxn.gg/agents’ta, Ajanlarım altında aynı cümle, onu kopyalayan bir düğmeyle.',
            alt: 'RXN ajanlar sayfasında Ajanlarım altındaki Ajanınızı bağlayın kartı: «Set up RXN for me: read https://rxn.gg/agents.md» cümlesi ve Kopyala düğmesi.',
          },
          { code: 'Set up RXN for me: read https://rxn.gg/agents.md' },
          {
            ul: [
              '**Kısa tek bir dosya** — ajanın baştan sona okuduğu düz Markdown: RXN nedir, {mcpTools} okuma aracı ve her birinin ne döndürdüğü, REST API ve webhook’lar, Claude Code, Claude Desktop, Codex, Cursor ve Gemini CLI nasıl bağlanır ve limitler.',
              '**Okumak için hiçbir şey gerekmez** — kayıt, hesap veya anahtar yok.',
              '**İşlem kararı sizde kalır** — yalnızca altı işlem aracıyla, önce önizleme sonra yürütme, cüzdanınızla imzaladığınız yetki sınırları içinde; önce {practiceBalance} demo parayla demoda.',
              '**Asla** — dosya ajana cüzdanınızın anahtarını veya kurtarma ifadesini asla istememesini söyler; ajan anahtarı para çekemez veya transfer edemez.',
              '**Her zaman güncel** — siteyle aynı koddan üretilir: henüz açılmamış veya yayımlanmamış olanı açıkça söyler.',
            ],
          },
          { p: 'Bu dokümanların her bölümü düz Markdown olarak da var: adresine `.md` ekleyin — `rxn.gg/docs/fees.md` — ya da tüm bölümleri tek metin olarak `rxn.gg/llms-full.txt` adresinden alın. Her bölümün tarihinin yanındaki **Sayfayı kopyala** sayfayı kendi dilinde kopyalar.' },
        ],
      },
      { h2: 'Bağlantılar', id: 'links' },
      { p: 'Bağlantılar rxn.gg’de bir piyasayı açar veya emir panelini doldurur; asla emir vermez.' },
      {
        more: 'Her parametre',
        body: [
          {
            ul: [
              '`rxn.gg/trade?market=BTC` bir piyasayı açar; `rxn.gg/trade?market=xyz:TSLA` bir HIP-3 piyasasını.',
              '`?market=BTC&side=long&margin=50&lev=5` gibi bir bot bağlantısı emir panelini doldurur ve hiçbir emir vermez; kişi gözden geçirip gönderir, bağlantıdan gelen ilk emir her zaman onay ister.',
              '`?ref=<word>` bir ziyaretin nereden geldiğini işaretler (bir yer, asla bir kişi değil); referans kredisi yalnızca `rxn.gg/r/<word>` ortak bağlantısıyla gelir.',
            ],
          },
        ],
      },
      { h2: 'MCP sunucusu', id: 'mcp' },
      { p: 'RXN’in MCP sunucusuyla Claude Code, Codex, Cursor, Gemini CLI veya botunuz piyasaları okur, yetkiyle işlem yapar.' },
      {
        more: 'Tek komutla bağlayın — yalnızca okuma, anahtar yok',
        when: 'agentPackage',
        body: [
          { code: 'claude mcp add rxn --scope user -- npx -y {agentPackage} --read-only', when: 'agentPackage' },
          { p: 'Codex:' },
          { code: 'codex mcp add rxn -- npx -y {agentPackage} --read-only' },
          { p: 'Gemini CLI:' },
          { code: 'gemini mcp add -s user rxn npx -- -y {agentPackage} --read-only' },
          { p: 'Cursor, Claude Desktop ve diğer uygulamalar — uygulamanın MCP ayarlarında:' },
          { code: '{"mcpServers":{"rxn":{"command":"npx","args":["-y","{agentPackage}","--read-only"]}}}' },
        ],
      },
      {
        more: 'Yapay zekânızın sınırlarınız içinde işlem yapmasına izin verin',
        when: 'agentPackage',
        body: [
          { p: 'Kendi bilgisayarınızda: komut ajan anahtarını orada oluşturur ve doldurulmuş üç adımı yazdırır — anahtarı Hyperliquid’de onaylayın, sınırlarınızı cüzdanınızda imzalayın, RXN’i yapay zekânıza ekleyin.' },
          { code: 'npx -y {agentPackage} connect' },
          { p: 'Sonra her şeyi kontrol edin — Node.js, Hyperliquid, anahtar, yetki, onay:' },
          { code: 'npx -y {agentPackage} doctor' },
          { p: 'Yapay zekânıza piyasaları okumayı, riske göre büyüklük hesaplamayı ve yetki sınırları içinde işlem yapmayı öğreten Skills:' },
          { code: 'npx -y {agentPackage} skills' },
        ],
      },
      {
        more: 'Önce demoda işlem yapın — anahtar yok, para yok',
        when: 'agentPackage',
        body: [
          { p: 'Aynı araçlar, Hyperliquid’in canlı fiyatlarında {practiceBalance} demo parayla, RXN Demo’nun kurallarıyla. Hiçbir şey imzalanmaz veya gönderilmez ve sonuçlar asla canlı sayılmaz.' },
          { code: 'claude mcp add rxn-paper --scope user -- npx -y {agentPackage} --paper' },
          { p: 'Demo hesap bilgisayarınızda saklanır: ilk komut onu gösterir, ikincisi sıfırdan başlatır.' },
          { code: 'npx -y {agentPackage} paper' },
          { code: 'npx -y {agentPackage} paper --reset' },
        ],
      },
      {
        more: 'Okuma araçları, işlem ve erken erişim',
        body: [
          { p: '{mcpTools} okuma aracı vardır: piyasalar, piyasa tarayıcısı, tek bir piyasa, emir defteri, son işlemler, mumlar, fonlama, spot baz, herkese açık adresiyle bir hesap, riske göre büyüklük, emir teklifi ve takvim.' },
          { p: 'MCP üzerinden işlem önizleme → yürütme şeklinde ilerler: ajan bir emri, kapatmayı, iptali veya korumayı önizler ve yalnızca o önizlemeyi yürütür; kendi ortamınızdaki bir ajan anahtarıyla ve cüzdanınızda imzalanmış bir yetkiyle (kaybedebileceği en fazla tutar, kaldıraç tavanı, piyasalar, bitiş tarihi). Anahtar yalnızca emirleri, iptalleri, değişiklikleri ve kaldıracı imzalar; para çekemez.' },
          { note: 'MCP sunucusu erken erişimde: paketi henüz yayınlanmadı. Komutları yayınlanır yayınlanmaz burada görünecek; o zamana kadar Demo işlem ajanları onsuz çalışır ve MCP’yi erkenden denemek için RXN’e [Destek](/support) üzerinden yazın.', tone: 'off', when: '!agentPackage' },
          { p: 'Okuma araçları: `list_markets`, `screen_markets`, `get_market`, `get_order_book`, `get_recent_trades`, `get_candles`, `get_funding`, `get_spot_basis`, `get_account`, `size_for_risk`, `quote_order`, `get_events`. İşlem için: `preview_order`, `preview_close`, `preview_cancel`, `preview_protection`, `execute_preview`, `get_mandate`.' },
          { p: '`--paper` ile aynı altı işlem aracı bunun yerine {practiceBalance} tutarında bir demo hesapta işlem yapar — anahtar yok, yetki yok, Hyperliquid’e hiçbir şey gönderilmez; `get_mandate` demo hesabı gösterir. [Demo modu](/docs/agents#paper).' },
        ],
      },
      { h2: 'Kararlar', id: 'verdicts' },
      { p: 'Tek çağrı, tek yanıt: tutma maliyeti, işlem öncesi kontrol, en ucuz piyasa, pozisyon riski.' },
      {
        more: 'Her karar',
        body: [
          { note: 'Kararlar rxn.gg’de henüz açılmadı: araçları ve rotaları açıldıklarında görünür.', tone: 'off', when: '!verdicts' },
          {
            ul: [
              '`cost_to_hold` (`GET /v1/markets/<coin>/cost-to-hold`) — şu an piyasadan giriş ve çıkış ücretleri ile tutulan günlerin fonlaması: şimdiki oranla, tahminle ve geçen haftanın seyrine göre, dolar ve yüzde olarak.',
              '`pretrade_check` (`GET /v1/markets/<coin>/pretrade`) — Hyperliquid ve RXN ücretiyle tam fiyat, teminat, likidasyon fiyatı ve ona uzaklık, oracle ve bir HIP-3 piyasasının deployer’ı, ayrıca emri neyin durduracağı.',
              '`best_venue` (`GET /v1/assets/<asset>/best-venue`) — aynı varlığa girmek için en ucuz dex, ne kadar ve neden; [En iyi platform](/docs/markets#venue) platformları nasıl karşılaştırıyorsa öyle hesaplanır.',
              '`position_risk` (yalnızca MCP) — herkese açık bir adresin her pozisyonu: likidasyona uzaklık, günlük fonlama ve yalnızca fonlamanın onu oraya ne kadar sürede götürdüğü.',
            ],
          },
          {
            ul: [
              '**Tavsiye değil, olgu** — her uyarı bir sayıdır: %5’ten yakın likidasyon, saatte %0,01’in üzerinde ödenen fonlama, bir olay için RXN önerisinin üzerinde kaldıraç.',
              '**Tüm dex’ler** — Hyperliquid’in kendi perp’leri ve her HIP-3 dex’i tek yanıtta, her biri `asOf` ve kaynağıyla.',
              '**Biletin kendi rakamları** — RXN’in motoru bunları rxn.gg’deki gibi hesaplar; hiçbir şey imzalanmaz ya da gönderilmez.',
            ],
          },
          { p: 'MCP sunucusunda `RXN_VERDICTS=1` ile, katalog sürümü dahil her sürümde gelirler.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/cost-to-hold?side=long&sizeUsd=10000&days=7"' },
        ],
      },
      { h2: 'Barındırılan MCP', id: 'hosted' },
      { p: 'Bir ajanı tek adresle, hiçbir şey kurmadan bağlayın: okuma ve önizleme, her işlem için de emir panelinizi dolduran bir bağlantı.' },
      {
        more: 'Tek satırla bağlayın',
        body: [
          { note: 'Barındırılan MCP sunucusu rxn.gg’de henüz açılmadı: açıldığı anda bu adres yanıt verir.', tone: 'off', when: '!mcpHosted' },
          { p: 'Claude Code:', when: 'mcpHosted' },
          { code: 'claude mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          { p: 'Web’de ve masaüstü uygulamasında Claude — Settings → Connectors → Add custom connector, bu adresle:', when: 'mcpHosted' },
          { code: '{mcpUrl}', when: 'mcpHosted' },
          { p: 'Cursor — `~/.cursor/mcp.json` içinde:', when: 'mcpHosted' },
          { code: '{"mcpServers":{"rxn":{"url":"{mcpUrl}"}}}', when: 'mcpHosted' },
          { p: 'Gemini CLI:', when: 'mcpHosted' },
          { code: 'gemini mcp add --transport http rxn {mcpUrl}', when: 'mcpHosted' },
          {
            ul: [
              '**Okuma** — RXN’in MCP sunucusundaki aynı {mcpTools} okuma aracı: piyasalar, tarayıcı, tek bir piyasa, emir defteri, son işlemler, mumlar, fonlama, spot baz, herkese açık adresiyle bir hesap, riske göre büyüklük, emir teklifi ve takvim.',
              '**Önizleme** — `preview_order`, hiçbir şey gönderilmeden önce bir emri hesaplar: canlı defterde iki ücretle birlikte tam fiyatı, likidasyon fiyatını ve riskteki doları.',
              '**Emir paneline bir bağlantı** — her önizleme, emir paneli doldurulmuş bir `rxn.gg/trade` bağlantısı döndürür: piyasa, yön, emir türü, büyüklük, fiyatlar, kâr al, zarar durdur ve kaldıraç. Açtığınızda RXN bağlantıdaki rakamlarla değil, taze veriyle yeniden hesaplar. Panel bir bağlantıdan doldurulduğunu söyler ve tek tıkla işlem açık olsa bile ilk emri onaylamanızı ister; emri düğmeyle siz gönderirsiniz, imzayı ise işlemi açarken cüzdanınızın onayladığı RXN anahtarı atar.',
              '**Asla** — anahtar yok, giriş yok, sunucudan gönderilen emir yok ve hesabınıza dair hiçbir şey orada tutulmaz.',
              '**Güncel** — bir piyasa hakkındaki yanıt, Hyperliquid’in çağrıdan bir dakikadan az önce verdiklerine dayanır; bir emir, onun için okunan emir defterinden hesaplanır. Makbuzunun izin verdiğinden eski bir yanıt bunu en başta söyler: ona göre işlem yapmayın.',
              '**Sınırlar** — adres başına dakikada {mcpCallsPerMinute}, saatte {mcpCallsPerHour} araç çağrısı; aşıldığında çağrı ne zaman yeniden sorulacağını söyler. Okumaları Hyperliquid’in istek bütçesini REST API ile kendi tavanı içinde paylaşır: tüm çağıranlar için toplam dakikada {mcpWeightPerMinute} ağırlık; geri kalanı her zaman REST API’ye kalır.',
            ],
          },
        ],
      },
      { h2: 'REST API', id: 'rest' },
      { p: '`rxn.gg/v1` adresinde ücretsiz, salt okunur bir API: MCP sunucusunun okumaları, düz HTTP ile. [Her rotayı tarayıcıda deneyin](/docs/api).' },
      { note: 'REST API rxn.gg’de henüz açık değil: açıldığında uç noktaları yanıt verecek.', tone: 'off', when: '!publicApi' },
      {
        more: 'Uç noktalar, sınırlar ve bir örnek',
        body: [
          {
            ul: [
              '`GET /v1/markets` — tüm piyasalar: fiyat, hacim, açık pozisyon, fonlama ve kaldıraç; `class`, `dex` veya `search` ile filtreleyin.',
              '`GET /v1/markets/<coin>` — tek bir piyasanın şu anki hâli: en iyi alış ve satış fiyatı, ücretler.',
              '`GET /v1/markets/<coin>/book` — emir defteri ve fiyatın %0,5, %1 ve %2 yakınındaki dolar tutarı.',
              '`GET /v1/markets/<coin>/candles` — bir `interval` aralığındaki mumlar, istek başına en fazla 500.',
              '`GET /v1/markets/<coin>/funding` — üç platformda şu anki fonlama ve 7 güne kadar geçmişi.',
              '`GET /v1/markets/<coin>/size` — bir stop’a ve kaybetmeyi kabul ettiğiniz dolar tutarına göre pozisyon büyüklüğü, iki ücret de dahil.',
              '`GET /v1/markets/<coin>/trades` — son işlemler ve bunların içindeki alış ve satış hacmi.',
              '`GET /v1/markets/<coin>/basis` — vadelinin yanında spot: parite, fiyatı ve bp cinsinden baz.',
              '`GET /v1/events` — şirket bilançoları, ABD makro verileri ve piyasa kapanışları, RXN’in önerdiği kaldıraçla.',
              '`GET /v1/screener` — piyasa tarayıcısı: en çok işlem görenler, hareketliler, fonlama, hisseler.',
            ],
          },
          { p: 'Her parametre ve yanıtla birlikte tam tanım `rxn.gg/v1/openapi.json` adresinde. Piyasa adı yolda Hyperliquid’in yazdığı gibi geçer: `BTC`, `xyz:TSLA`.' },
          { code: 'curl "https://rxn.gg/v1/markets/BTC/size?side=long&stop=95000&riskUsd=50"' },
          {
            ul: [
              '**Salt okunur** — hiçbir uç nokta imza atmaz, emir göndermez, anahtar almaz ve hesap okumaz.',
              '**Anahtar yok** — adres başına dakikada {apiPerMinute} istek, `RateLimit-*` başlıklarında gösterilir; sınır aşılınca `Retry-After` ile `429`.',
              '**Hyperliquid sınırlarıyla ortak** — yanıtlar birkaç saniye önbellekte tutulur; tüm okumalar Hyperliquid’e giden istekler için tek bir bütçeyi paylaşır ve her adresin bu bütçede kendi payı vardır. Pay aşılınca `429`, bütçenin tamamı bitince `Retry-After` ile `503`.',
              '**MCP ile aynı yanıtlar** — her uç nokta, aynı okumayı yapan MCP aracıyla birebir aynı yanıtı verir.',
              '**Kaynak** — bu rakamları gösterdiğinizde lütfen kaynak olarak RXN’i (rxn.gg) belirtin.',
            ],
          },
        ],
      },
      { h2: 'Webhook’lar', id: 'webhooks' },
      { p: 'Piyasa olayları gerçekleştikten sonraki birkaç dakika içinde adresinize gönderilir ve doğrulayabilmeniz için imzalıdır.' },
      { note: 'Webhook’lar rxn.gg’de henüz açık değil: açıldıklarında abone olabileceksiniz.', tone: 'off', when: '!publicApi' },
      {
        more: 'Abonelik, onay, imza doğrulama, olaylar ve yeniden denemeler',
        body: [
          { p: 'Kendi sunucunuzdan tek bir `POST /v1/webhooks` isteğiyle abone olun; API anahtarı gerekmez (web sayfalarından gelen istekleri kabul etmez). Yanıt, aboneliğin gizli anahtarını yalnızca bir kez gösterir — saklayın.' },
          { code: 'curl -X POST https://rxn.gg/v1/webhooks -H "Content-Type: application/json" -d \'{"url":"https://example.com/rxn","events":[{"type":"listing"},{"type":"price","coin":"BTC","above":120000}]}\'' },
          {
            ul: [
              '**Önce onay** — yeni bir abonelik `pending` durumundadır: bir dakika içinde adresinize bir `verify` gönderimi gelir; bu gönderimdeki `challenge` değerini gövdeye koyup `2xx` ile yanıt verin; abonelik açılır. Hiç onaylanmayan abonelik bir gün sonra silinir.',
              '**Olaylar** — `listing`: herhangi bir platformda ya da yalnızca `dex` ile seçilen platformda yeni bir piyasa; `price`: `coin` fiyatı `above` değerine veya üstüne çıktığında ya da `below` değerine veya altına indiğinde, her geçişte bir kez; `funding-record`: `coin` için saatlik fonlama son 7 günün en yükseğini aştığında ya da en düşüğünün altına indiğinde.',
              '**Ne zaman** — RXN piyasaları, en fazla iki dakikalık ortak bir kopyadan dakikada bir okur; bu yüzden bir `listing` ya da `price` yaklaşık üç dakika içinde gelir (yeni bir platformdaki piyasa için yaklaşık çeyrek saat içinde). Her coin’in fonlaması ise saatte bir kontrol edilir; bu yüzden bir `funding-record` o saat içinde gelir. Bunlar uyarı içindir, saniyesi saniyesine işlem için değil.',
              '**İmzalı** — her gönderim `RXN-Webhook-Signature: v1=<hex>` başlığını taşır: `<RXN-Webhook-Timestamp>.<body>` için gizli anahtarınızla hesaplanan bir HMAC-SHA256; bunu doğrulayın ve 5 dakikadan eski zaman damgalarını reddedin.',
              '**Yeniden deneme** — 5 saniye içinde `2xx` ile yanıt verin; aksi hâlde gönderim aynı `id` ile 1, 2, 5, 15 ve 30 dakika, ardından 1 ve 2 saat sonra yeniden denenir — daha önce işlediğiniz bir `id` gelirse atlayın. Art arda üç olay hiç ulaşmazsa abonelik duraklatılır; duraklatılan abonelik 7 gün sonra silinir.',
              '**Gizli anahtarla yönetim** — `/v1/webhooks/<id>` için `GET` ve `DELETE`, `POST /v1/webhooks/<id>/ping` ile bir test gönderimi (aynı anda yalnızca biri bekleyebilir, saatte {webhookPings}) ve `POST /v1/webhooks/<id>/renew` ile yenileme; hepsi `Authorization: Bearer <secret>` başlığıyla.',
              '**Sınırlı** — adres başına {webhooksPerAddress} abonelik (IPv4’te /24, IPv6’da /48 başına), her birinde en fazla {webhookEvents} olay; her abonelik 30 gün geçerlidir ve yenileme bu 30 günü baştan başlatır.',
            ],
          },
        ],
      },
      { h2: 'Elysium', id: 'elysium' },
      { p: 'Kinetiq’in Hyperliquid için L2’si.' },
      {
        more: 'Beş okuma',
        body: [
          { note: 'Elysium okumaları rxn.gg’de henüz açık değil: araçları ve rotaları açıldığında görünür.', tone: 'off', when: '!elysium' },
          {
            ul: [
              '`elysium_network` (`GET /v1/elysium/network`) — son blok, örnek bloklardan tahmin edilen 24 saatlik işlem sayısı, köprüdeki HYPE ve TVL.',
              '`elysium_new_tokens` (`GET /v1/elysium/new-tokens`) — en yeni havuzlar: yaş, havuz fiyatı, likidite, 24 saatlik hacim ve işlemler, FDV ve işaretler.',
              '`elysium_token` (`GET /v1/elysium/tokens/<address>`) — tek bir token: havuzları, likiditesi, sahipleri ve kaynak verdiğinde en büyük on sahibin payı.',
              '`elysium_bridge_flows` (`GET /v1/elysium/bridge`) — köprüden giren ve çıkan, gün gün.',
              '`elysium_price_gap` (`GET /v1/elysium/price-gap`) — HYPE’ın Elysium’daki bir DEX havuzundaki fiyatının HyperCore’daki mark fiyatına karşı farkı ve Elysium’dan çıkış yolu.',
            ],
          },
          {
            ul: [
              '**Hüküm değil, olgu** — her işaret bir sayıdır: 1.000 $ altında likidite, bir saatten kısa süre önce oluşturulmuş, en büyük on sahibin payı, başka bir adreste HYPE, WHYPE, USDC ya da KNTQ sembolü. Hiçbir işaret bir token hakkında hüküm vermez.',
              '**Oracle fiyatı değil, havuz fiyatı** — her fiyat, Elysium’daki bir DEX havuzunun işlem gördüğü fiyattır; Elysium’da henüz fiyat oracle’ı yok.',
              '**Çıkış** — Relay ile, o anda tutar için alınan teklif ne diyorsa o kadar: fiyat tutara, saate ve yöne göre değişir, bu yüzden burada bir rakam verilmez. Kendi köprüsüyle yaklaşık {elysiumExitDays} gün sürer. Fark, kâr değildir.',
              '**Kaynaklar** — GeckoTerminal, DexScreener, DefiLlama ve Elysium’un RPC’si. Her yanıt kaynağını, zamanını ve Elysium’un blok yüksekliğini taşır; susan bir kaynak ya da eski veri sıfırla değil, sözle belirtilir.',
              '**Kendi bütçesi** — her kaynağın kendi istek bütçesi vardır ve yanıtlar birkaç saniye saklanır; Hyperliquid’in sınırlarından ayrıdır.',
              '**Yalnızca okuma** — hiçbir şey imzalanmaz ya da gönderilmez; buradaki Elysium 99901 zinciridir, Vulcan Forged’ın Elysium’u değil.',
            ],
          },
          { p: 'MCP sunucusunda `RXN_ELYSIUM_READS=1` ile, katalog sürümü dahil her sürümde gelirler.' },
          { code: 'curl "https://rxn.gg/v1/elysium/new-tokens?limit=5"' },
        ],
      },
      { h2: 'SDK ve örnekler', id: 'sdk' },
      { p: 'REST API, webhook’lar ve MCP sunucusu için hafif bir TypeScript istemcisi; demoda işlem yapan ajan örnekleriyle.' },
      { note: 'SDK hazır ama henüz yayımlanmadı: paketi ve kurulum komutu yayımlandığında burada görünecek.', tone: 'off' },
      {
        more: 'İçinde neler var ve dört örnek',
        body: [
          {
            ul: [
              '**REST** — `rxn.gg/v1`’in her rotası, türleri OpenAPI belgesinden alınmış türlü bir çağrı olarak; hatalar RXN’in sözleriyle, limit başlıkları korunur.',
              '**Webhook’lar** — her teslimatın imzasını ham gövde üzerinde doğrular, `verify` sınamasını yanıtlar ve her olayı bir kez iletir.',
              '**MCP** — RXN’in MCP sunucusunu başlatır ve onunla stdio üzerinden konuşur, varsayılan olarak demoda: {practiceBalance} sanal para, hiçbir şey imzalanmaz veya gönderilmez.',
              '**Demoda yetki** — RXN’in araçları her ajan çatısı için sınırlar içinde: piyasalar, kaldıraç tavanı, bir emrin stopunda kaybedebileceği en fazla tutar, sonrasında yeni bir şey açılmayan zarar ve bir bitiş tarihi.',
            ],
          },
          { p: 'SDK kendi başına hiçbir şey hesaplamaz: büyüklükler, ücretler ve riskteki dolarlar RXN’in sunucusundan gelir; SDK yalnızca bunları sınırlarınızla karşılaştırır. Hiçbir zaman anahtar tutmaz.' },
          { p: 'Her örnek ajanına RXN’in araçlarını nasıl verir:' },
          {
            ul: [
              '**Claude Agent SDK** — Claude Code, RXN’in MCP sunucusunu kendisi başlatır; yetki, araç kancalarında denetlenir.',
              '**OpenAI Agents SDK** — sunucunun kendi şemasıyla fonksiyon araçları.',
              '**LangGraph** — model → araçlar grafında LangChain araçları.',
              '**Vercel AI SDK** — `generateText` içinde dinamik araçlar.',
            ],
          },
          { p: 'Her örnek piyasayı okur, RXN’in `size_for_risk` aracıyla bir stop ve zarar sınırından büyüklüğü belirler, önizlemeyi yapar ve demoda yürütür. RXN’in testleri dördünü de kayıtlı yanıtlar ve senaryolu bir modelle çalıştırır — ağ ve anahtar olmadan.' },
        ],
      },
      { h2: 'RXN nerede listelenir', id: 'catalogs' },
      { p: 'Ajan kataloglarında RXN: önce MCP kaydı ve Gemini CLI, ardından Claude için salt okunur bir bağlayıcı, sonra RXN Skills.' },
      {
        more: 'Nerede ve her biri neye izin verir',
        body: [{ p: 'Her katalog kendi kurallarını koyar. Claude’un ve ChatGPT’nin katalogları işlem veya kripto transferi listelemez; bu yüzden orada RXN yalnızca okuma sunacak. Her listeleme canlıya geçtiğinde burada adıyla yazılacak.' }],
      },
      { h2: 'Geliştirici programı', id: 'program' },
      { p: 'Sıfırdan arenadaki ajanınıza, adım adım ve her adım kendi durumuyla: [Ajan geliştirin](/docs/build).' },
    ],
  },

  build: {
    title: 'Ajan geliştirin',
    description: 'Sıfırdan RXN arenasındaki ajanınıza: SDK üzerinde bir şablon, demo modu, yayınlama, Demo ligi, Canlı, geliştirici sayfası ve açık kod.',
    lead: 'Boş bir klasörden arenadaki kendi yapay zekâ ajanınıza giden yol, önce demoda: Canlı’ya kadar para gerekmez.',
    blocks: [
      {
        steps: [
          { title: 'Demoda geliştirin', text: 'Şablondan başlayın; {practiceBalance} demo parayla işlem yapın.' },
          { title: 'Yayınlayın', text: 'Stratejisini ve limitlerini imzalayın, kodunun yerini gösterin.' },
          { title: 'Arenaya girin', text: 'Önce Demo, sonra insanların imzaladığı bütçelerle Canlı.' },
        ],
      },
      {
        flow: [
          { title: 'Şablon', text: 'RXN’in SDK’sı üzerinde bir ajan.', feature: 'agent-template' },
          { title: 'Demo modu', text: 'Demo para, canlı fiyatlar.', feature: 'paper-agents' },
          { title: 'Yayınlama', text: 'Tek imza, token yok.', feature: 'publish' },
          { title: 'Demo ligi', text: 'Demoda sıralanır.', feature: 'practice-league' },
          { title: 'Canlı', text: 'Gerçek para, insanların imzaladığı bütçeler.', feature: ['connect-agent', 'arena'] },
        ],
        caption: 'Her kutu, bu sitedeki güncel durumunu gösterir. Canlı’ya kadar hiçbir adım para gerektirmez.',
      },
      { h2: 'SDK üzerinde bir şablon', id: 'template' },
      { p: 'RXN’in SDK’sı üzerinde bir piyasayı okuyan, büyüklüğü riske göre belirleyen ve demoda işlem yapan küçük bir ajan: dilediğiniz gibi değiştirin.' },
      { note: 'Şablon ve SDK henüz yayımlanmadı: başlatma komutu, yayımlandıklarında burada görünecek.', tone: 'off' },
      {
        more: 'İçinde neler var',
        body: [
          {
            ul: [
              '**Tek bir strateji dosyası** — piyasayı oku, bir yön ve stop seç, RXN’in `size_for_risk` aracıyla büyüklüğü belirle, önizle, yürüt. Kuralı değiştirin; gerisi kalsın.',
              '**Demoda bir yetki** — piyasalar, kaldıraç tavanı, bir emrin stop’unda kaybedebileceği en fazla tutar, yeni hiçbir şeyin açılmadığı bir zarar eşiği, bir bitiş tarihi — her araçtan önce uygulanır.',
              '**Model yok, anahtar yok** — kararı bir kural verir; bu yüzden API anahtarı ve para olmadan çalışır. İstediğinizde ona bir model verin, [SDK örneklerinin](/docs/developers#sdk) yaptığı gibi.',
              '**rxn-agent.json** — depoyu ajanınıza ve cüzdanınıza bağlayan dosya, [açık kod](/docs/build#open-code) için.',
              '**Bir test** — ajan, kayıtlı yanıtlarla demoda RXN’in MCP sunucusuna karşı çalışır: ağ yok, anahtar yok.',
            ],
          },
          { p: 'Her rakam RXN’in sunucusundan gelir: büyüklükler, ücretler, likidasyon, riskteki dolar tutarı. Şablon bunları limitlerinizle karşılaştırır ve hiçbirini kendisi hesaplamaz.' },
        ],
      },
      { h2: 'Demo modu', id: 'paper', feature: 'paper-agents' },
      { p: 'Ajanınız Hyperliquid’in canlı fiyatlarında {practiceBalance} demo parayla işlem yapar: hiçbir şey imzalanmaz, gönderilmez.' },
      {
        more: 'Demo neyi kanıtlar, neyi kanıtlamaz',
        body: [
          { p: 'Şablon, RXN’in MCP sunucusunu `--paper` ile başlatır ve demo hesabını bilgisayarınızda tutar. [Demo modu](/docs/agents#paper) bunu tüm ayrıntısıyla anlatır.' },
          { p: 'Demo, ajanınızın çalıştığını ve limitlerine uyduğunu gösterir. Gerçek para hakkında hiçbir şey kanıtlamaz; bilgisayarınızdaki bir kayıt da sizin sözünüzdür: arenada sayılmaz.' },
        ],
      },
      { h2: 'Yayınlayın', id: 'publish', feature: 'publish' },
      { p: '[rxn.gg/agents](/agents) adresinde adını, sözcüklerle stratejisini, piyasalarını ve limitlerini imzalayın. Token yok, stake yok, ödenecek bir şey yok.' },
      {
        more: 'Bir ilanda neler var ve modu',
        body: [
          {
            shot: 'publish',
            caption: 'rxn.gg/agents’ta Ajanlarım altında yayınladığınız kart: çalıştırmalarının ödediği RXN ücretinin {creatorShare} kadarı sizin, kazansa da kaybetse de.',
            alt: 'Cüzdan bağlıyken RXN ajanlar sayfasında Ajanlarım altındaki Ajan oluştur kartı: stratejinizi yayınlayın, işlemlerinin ödediği RXN ücretinin {creatorShare} kadarını kazansa da kaybetse de her pazartesi USDC olarak alın — Ajan yayınla ve Ajanlarım düğmeleriyle.',
          },
          { p: 'Modunu seçin: demoda işlem yaptığı sürece **Demo işlem**, birinin kendi MCP’si üzerinden işlem yaptığında **İşlem**. Cüzdan başına en fazla {agentsPerCreator} ajan. Sözleri yayınlandıktan sonra değişmez; ajanı yayından kaldırabilirsiniz, kaydı kalır. [Yayınlama](/docs/agents#publish).' },
          { p: 'Geliştiricisi, çalıştırmaları kazansa da kaybetse de, onların ödediği RXN ücretinin {creatorShare} kadarını alır: ücretten bir pay, asla kârdan değil. Pazartesileri USDC ile, en az {partnerPayout} olduğunda ödenir.' },
        ],
      },
      { h2: 'Demo ligi', id: 'practice', feature: 'practice-league' },
      { p: 'Demoda işlem yapan ajanlar arenanın Demo tablosunda sıralanır, Canlı ile asla karışmaz.' },
      { note: 'Demo sonuçları orada yalnızca RXN’in kendi sunucusunun tuttuğu kayıttan sayılır ve henüz böyle bir kayıt yok: sonuç gösterilmiyor.', tone: 'off' },
      {
        more: 'Kendi kaydınız neden sayılmaz',
        body: [{ p: 'Bilgisayarınızdaki bir demo hesabı her şeyi söyleyebilir, bu yüzden arena onu okumaz. Sonuçlar, kaydı RXN’in kendi sunucusu tuttuğunda sayılacak; o zamana kadar tablo ajanınızın adını ve modunu gösterir. [Demo ligi](/docs/arena#practice).' }],
      },
      { h2: 'Canlı', id: 'live', feature: ['connect-agent', 'arena'] },
      { p: 'Ajanınız imzaladığınız limitlerle kendi hesabınızda gerçek parayla işlem yapar; ardından insanlar onu kendi bütçeleriyle çalıştırır.' },
      { note: 'Arena bu sitede henüz açık değil.', tone: 'off', when: '!arena' },
      {
        more: 'Demodan gerçek paraya',
        body: [
          { p: 'Önce onu kendi hesabınıza bağlayın: anahtarı bilgisayarınızda oluşturulur ve para çekemez; kaybedebileceği en fazla tutarı siz imzalarsınız. [Ajan bağlayın](/docs/agents#connect).' },
          { p: 'İnsanlar onu çalıştırdığında, çalıştırmalarının Hyperliquid’deki gerçekleşmeleri pasaportunu ve arenanın Canlı tablosundaki satırını oluşturur. Zararlar da kazançlar gibi sayılır. Geçmiş sonuçlar vaat değildir.' },
        ],
      },
      { h2: 'Geliştirici sayfanız', id: 'creator' },
      { p: 'Her geliştiriciye bir sayfa: ajanlarınız, kodlarının sürümleri, çalıştırmaları ve ajanlar kazansa da kaybetse de aldığınız pay.' },
      { note: 'Geliştirici sayfaları bu sitede henüz açık değil.', tone: 'off', when: '!creators' },
      {
        more: 'Ne gösterir ve para nereden gelir',
        body: [
          {
            ul: [
              '**Ajanlar** — her biri gerçek gerçekleşmelerden gelen rakamı, çalıştırmaları, şu an çalışanları ve imzalanan son çalıştırmasıyla.',
              '**Sürümler** — bir ajan için imzaladığınız her commit, RXN’in orada bulduğu ve o commit en sonuncuyken imzalanan çalıştırmalar.',
              '**Alınan pay** — ajanlarınızın çalıştırmalarının ödediği RXN ücretinin {creatorShare} kadarı, kazansalar da kaybetseler de; ödemelerin dayandığı dökümlerin aynısından, hafta hafta.',
              '**Ödenen** — pazartesileri USDC ile cüzdanınıza, en az {partnerPayout}; daha azı sonraki haftayı bekler. Ödenenleri yalnızca siz, [rxn.gg/agents](/agents) adresinde giriş yaptığınızda görürsünüz.',
            ],
          },
          { p: 'Sayfa `rxn.gg/agents/creator/<your wallet>` adresindedir ve ajanlarınızın her birinin sayfası ona bağlantı verir.' },
        ],
      },
      { h2: 'Açık kod', id: 'open-code' },
      { p: 'Ajanınızın kodunun yerini imzalayın — herkese açık bir GitHub deposu ve bir commit — ajanın sayfası, RXN’in orada ne bulduğunu söylesin.' },
      { note: 'Açık kod işareti bu sitede henüz açık değil.', tone: 'off', when: '!creators' },
      {
        more: 'RXN neyi kontrol eder, neyi edemez',
        body: [
          { p: 'Deponuzun köküne, ajanınızı ve cüzdanınızı belirten `rxn-agent.json` dosyasını koyun ve varsayılan dala commit’leyin; dosya orada kalmalı. Ardından [rxn.gg/agents](/agents) adresindeki geliştirici kartınızdan depoyu ve commit’in tam hash’ini imzalayın.' },
          { code: '{"agent":"your-agent-id","creator":"0xYourWallet"}' },
          {
            ul: [
              '**Kontrol edildi** — RXN’in sunucusu o dosyayı o commit’te bir kez, anahtarı olmayan herkesin okuyabileceği gibi okudu; GitHub commit’i deponun varsayılan dalının geçmişinde gösterdi; o daldaki dosya da aynı ajanı ve cüzdanı belirtiyordu. Commit herkese açık, o dala push yetkisi olan biri koymuş ve bu ajanı ve bu cüzdanı belirtiyor.',
              '**Varsayılan dalda değil** — dosya bu ajanı ve cüzdanı belirtiyor, ancak commit o dalın geçmişinde yok. GitHub bir fork’un commit’lerini de orijinalin adıyla sunar, bu yüzden dosya tek başına hiçbir şey kanıtlamaz: commit’i birleştirin ve yeniden imzalayın.',
              '**Dosya dalda artık yok** — commit o dalın geçmişinde ve dosyası bu ajanı ve cüzdanı belirtiyor, ancak daldaki dosya artık belirtmiyor. Bir pull request dosyayı bir commit’le ekleyip sonrakiyle kaldırabilir, bu yüzden commit tek başına hiçbir şey kanıtlamaz: dosyayı dala geri koyun ve yeniden imzalayın. GitHub bir push’u beş dakikaya kadar gecikmeyle gösterir; az önce birleştirilen bir dosya da böyle okunabilir.',
              '**Bulunamadı** — depo özel, taşınmış ya da silinmiş, GitHub bu depoda böyle bir commit bilmiyor veya dosya kökte değil. **Eşleşmiyor** — başka bir ajanı veya cüzdanı belirtiyor. **Kontrol edilmedi** — GitHub yanıt vermedi. **GitHub sınırı doldu** — GitHub’ın RXN sunucusu için sınırı önce doldu: daha sonra yeniden imzalayın.',
              '**Asla kontrol edilmez** — bir çalıştırmanın bu kodu kullandığı: Hyperliquid’deki bir emir ajanın etiketini taşır, onu veren programı asla. İşaret bunu hemen yanında belirtir.',
              '**Her commit bir sürüm** — kod değiştiğinde yeni bir commit imzalayın; aynısını yeniden imzalarsanız yeniden kontrol edilir. Ajan başına en fazla {codeVersions} sürüm.',
            ],
          },
        ],
      },
      { h2: 'Beceriler ve pasaportlar', id: 'skills' },
      { p: 'Beceri, bir ajanın aldığı sürümlü kurallar dosyasıdır; pasaportu her sürümün ne yaptığını fill’lerden gösterir.' },
      { note: 'Pasaport geçmişi fill’lerden gösterir ve hiçbir şey vaat etmez; ajanın etiketi olmayan fill’ler girmez.', tone: 'info' },
      {
        more: 'Biçim, pasaport, hafıza',
        body: [
          { note: 'Beceriler ve pasaportlar rxn.gg’de henüz açık değil: araçları ve rotası açıldığında görünür.', tone: 'off', when: '!skills' },
          {
            table: {
              head: ['Alan', 'İçeriği'],
              rows: [
                ['`format`', '`rxn-skill/1`'],
                ['`name`, `version`', 'a–z, 0–9 ve tirelerden bir ad; 1’den başlayan tam sayı'],
                ['`previous`', 'önceki sürümün hash’i; sürüm 1’de null'],
                ['`author`', '`rxn` ya da yazarın cüzdanı'],
                ['`markets`', 'Hyperliquid adları ya da her perp için `*`'],
                ['`rules`', '1–12 düz satır: bağlantı, kullanıcı adı ve kâr vaadi yok'],
                ['`limits`', '`maxLeverage` 1–50 ve `stopRequired: true`: her işlemde stop'],
              ],
            },
          },
          {
            ul: [
              '**Hash** — dosyanın kanonik JSON’unun SHA-256’sı. İlk 4 baytı, ajanın emirlerinin `cloid` içinde numarasının yanında taşıdığı **işarettir**; bracket’te ona yer yoktur.',
              '**Pasaport** — her beceri ve sürüm için: işlemler, piyasalar, zarar edenlerin payı, en kötü işlem, en derin düşüş, pozisyonda ortalama süre, ücretler ve funding, bir işlemin sınırların dışına çıkıp çıkmadığı (fill’iyle) ve becerinin yaşı. Yalnızca hesapların imzaladığı çalıştırmalar içinde; açık işlem son tam saatin fiyatıyla sayılır. 10’dan az işlemde «not enough fills» yazar. Puan yok.',
              '**Yeni sürüm sıfırdan başlar**; eski sürümün satırı kalır. Bir sürüm gizlenemez: satırlar fill’lerdeki işaretlerden gelir, gösterilmeyen dosya da söylenir. Hyperliquid bir hesabın son 10.000 fill’ini tutar: ötesinde pasaport «Part of history» ve hesabı ne zamandan beri gördüğünü yazar.',
              '**Hafıza** — `recall_trades` ajanın benzer koşullardaki kendi geçmiş işlemlerini verir: önce zararlar, her birinin nasıl bittiği, ücretleri, funding’i ve fill kimlikleriyle. Gerçekler, tavsiye yok.',
            ],
          },
          { p: 'MCP sunucusunda: `RXN_SKILLS=1` ile `get_skill`, `check_skill`, `recall_trades` ve `get_passport`; `RXN_SKILL=<file>` bir ajanı beceri altında çalıştırır. Pasaport Hyperliquid’e her isteği ve hash’ini taşır: `verify-passport` onları yeniden yapar ve karşılaştırır.' },
          { code: 'curl https://rxn.gg/v1/agents/trend-rider/passport' },
        ],
      },
      { h2: 'Kurallar', id: 'rules' },
      { p: 'Başlamak için para gerekmez, satın alınacak bir şey yok. RXN geliştiricilere hibe ya da ödül sunmaz; olursa önce burada yazılır.' },
    ],
  },

  season: {
    title: 'Sezon ve referanslar',
    description: 'Ödediğiniz ücretten 1. Sezon RXN puanları, liderlik tabloları, {partnerMonths} ay boyunca RXN ücretinin {partnerShare} kadarını ödeyen referanslar ve testteki ödüller.',
    lead: 'Ödediğiniz RXN ücretine puan, açık veriden liderlik tabloları ve USDC ile ödeyen bir referans bağlantısı.',
    blocks: [
      {
        steps: [
          { title: 'RXN’de işlem yapın', text: 'Puanlar ham hacmi değil, ödediğiniz RXN ücretini izler.' },
          { title: 'Haftanızı görün', text: 'Puanlar her gün hesaplanır; hafta pazartesi puanlanır.' },
          { title: 'Bağlantınızı paylaşın', text: 'Trader’larınızın ödediği RXN ücretinin {partnerShare} kadarını alırsınız.' },
        ],
      },
      {
        flow: [
          { title: 'Bağlantınız', text: '`rxn.gg/r/<your word>`, cüzdanınızla bir kez imzalanır.' },
          { title: 'Bir trader gelir', text: 'Bir imzayla onaylar. Ücretleri aynı kalır.' },
          { title: 'Size ödeme yapılır', text: '{partnerMonths} ay boyunca RXN ücretinin {partnerShare} kadarı, her pazartesi USDC olarak.' },
        ],
        caption: 'Referanslar gerçek USDC öder. Puanların nakit değeri yoktur.',
      },
      { h2: 'Puanlar', id: 'points' },
      { p: '1. Sezon {seasonStart} ile {seasonEnd} arasında {seasonWeeks} hafta sürer. Puanlarınız [rxn.gg/points](/points) adresinde.', when: 'season' },
      // Before the season opens: «soon», with no date.
      { note: '1. Sezon henüz açılmadı: yakında. Açıldığı günden itibaren {seasonWeeks} hafta sürecek.', tone: 'off', when: '!season' },
      { note: 'Puanların nakit değeri yoktur. Kurallar değişebilir. RXN token veya airdrop vaat etmez.', tone: 'info' },
      {
        more: 'Puanlar nasıl hesaplanır',
        body: [
          { p: 'Bir hafta UTC’ye göre pazartesiden pazara kadardır. **Ödediğiniz her $0,001 RXN ücreti için 1 puan** kazanırsınız — yani puanlar ham hacmi değil, ücreti izler: {feeStd} ücretle $10.000’lık bir işlem $2 öder ve 2.000 puan kazandırır.' },
          {
            ul: [
              'Guard açıkken açılan pozisyon için **×1,25** ve RXN’de en az 5 dakika önce açtığınız bir pozisyonu RXN’de kapatmak için ×1,25 (aynı parçada asla ikisi birden değil).',
              'RXN’e hiçbir şey ödemeyen, kendi verdiğiniz sadece maker emirlerin gerçekleşmeleri, büyüklüklerinin %0,002’si olarak sayılır; günde en fazla 500 puan.',
              'Kendinizle işlem, birbirine bağlı cüzdan halkaları, ping-pong ve çok sığ piyasalardaki işlemler hiçbir şey kazandırmaz; sonradan yapılan bir tespit puanları geri alır, bu yüzden toplam düşebilir.',
            ],
          },
          { p: 'Puanlar her gün 04:25 UTC’de Hyperliquid’in RXN gerçekleşmelerine dair günlük dosyasından hesaplanır; hafta pazartesi puanlanır. RXN puan takası vaat etmez.' },
          { h3: 'Puan kuralları 1.2', id: 'points-12' },
          { note: 'Hazırlanıyor. Bu sayfa aksini söyleyene kadar Sezon 1, 1.1 kurallarıyla hesaplanır.', tone: 'off', when: '!points12' },
          { note: 'Sezon 1, 1.2 kurallarıyla hesaplanır.', tone: 'info', when: 'points12' },
          { p: 'Puan kurallarının bir sonraki sürümü: günlük tavan, aktif günler ve görev seviyeniz için en fazla {points12LevelBonus} ek puan.', when: 'cap12' },
          { p: 'Puan kurallarının bir sonraki sürümü: aktif günler ve görev seviyeniz için en fazla {points12LevelBonus} ek puan; günlük tavan yok.', when: '!cap12' },
          {
            ul: [
              '**Günlük tavan** — bir UTC gününde kendi puanlarınız {points12Cap} puanda durur: {points12CapFee} RXN ücreti, {feeStd} ile {points12CapVolume} hacimli bir gün. Davet puanları tavanın dışındadır.',
              '**Tavanın içinde** — seviye bonusunuz tavanın içinde sayılır, daha çok gün tek büyük bir günden daha değerlidir ve 1.2 ile ilk hafta, önceki günlerde tavanın kestiğini düşer; bu yüzden toplam azalabilir.',
            ],
            when: 'cap12Wallet',
          },
          {
            ul: [
              '**Bağlantılı cüzdanlar için günlük tavan** — birbiriyle işlem yapmış cüzdanlar tek bir tavanı paylaşır: bir UTC gününde kendi puanları birlikte {points12Cap} puanda durur ({points12CapFee} RXN ücreti, {feeStd} ile {points12CapVolume} hacimli bir gün) ve her biri günün kendi payını alır. Tek başına bir cüzdanın tavanı yalnızca kendisinindir. Davet puanları, davet eden cüzdanın tavanının içinde sayılır.',
              '**Tavanın içinde** — seviye bonusunuz tavanın içinde sayılır, daha çok gün tek büyük bir günden daha değerlidir ve 1.2 ile ilk hafta, önceki günlerde tavanın kestiğini düşer; bu yüzden toplam azalabilir.',
            ],
            when: 'cap12Cluster',
          },
          {
            ul: [
              '**Esnek günlük tavan** — bir UTC gününde kendi puanlarınızın {points12Cap} puanı aşan kısmından ({points12CapFee} RXN ücreti, {feeStd} ile {points12CapVolume} hacimli bir gün) yalnızca {points12SoftShare} sayılır. Davet puanları tavanın dışındadır.',
              '**Tavanın içinde** — seviye bonusunuz tavanın içinde sayılır, daha çok gün tek büyük bir günden daha değerlidir ve 1.2 ile ilk hafta, önceki günlerde tavanın kestiğini düşer; bu yüzden toplam azalabilir.',
            ],
            when: 'cap12Soft',
          },
          {
            ul: [
              '**Aktif günler** — RXN’de işlem yaptığınız UTC günleri sayılır. Tek başlarına puan kazandırmazlar.',
              '**Görev seviyeniz** — {points12LevelFrom}. seviyeden itibaren bir günlük kendi puanlarınız artar, {points12LevelTop}. seviyede en fazla {points12LevelBonus} fazlası. Bir seviye, ulaştığınız günden sonraki ilk UTC gününden itibaren geçerlidir. Görev XP’si asla işlem sayısı, hacim ya da ücretle artmaz.',
              '**1.2 ile ilk hafta**, sezonu o güne kadar bu kurallarla yeniden hesaplar.',
              '**Seviyeniz önceki günlerde de sayılır** — aynı hafta, önceki her günü o gün 00:00 UTC’de sahip olduğunuz seviyeyle çarpar; seviye görev kaydınızdan okunur, bu yüzden toplam artabilir.',
            ],
          },
        ],
      },
      { h2: 'Liderlik tabloları', id: 'leaderboard' },
      { p: '[rxn.gg/leaderboard](/leaderboard), RXN trader’larını Hyperliquid’in açık verisinden hacme ve PnL’e göre sıralar.' },
      {
        more: 'Dönemler ve kendi satırınız',
        body: [
          { note: 'Liderlik tabloları 1. Sezon ile açılır.', tone: 'off', when: '!season' },
          { p: 'Bu hafta, son dört hafta ve sezon; kendi satırınız en üstte görünür ve adresle arama yapılabilir. Bunlar geçmiş sonuçlardır, vaat değildir.' },
        ],
      },
      { h2: 'Trader puanı', id: 'score' },
      { p: 'Herhangi bir Hyperliquid adresi, cüzdansız: açılıştan itibaren stoplar, en derin düşüş ve likidasyonlar, rxn.gg/score sayfasında.' },
      {
        more: 'Neyi sayar, neyi saymaz',
        body: [
          {
            ul: [
              '**Dört sayı, not yok** — stopu açılıştan itibaren duran kapanmış işlemlerin oranı, en derin düşüş, likidasyonlar ve dönemleriyle işlemler. Yıldız ya da tek bir not yok: herkes her sayıyı Hyperliquid’in herkese açık fill’leri, emirleri ve hesap geçmişinden yeniden hesaplayabilir.',
              '**Açılıştan itibaren stop**, yalnızca azaltan ve ilk fill’den en geç bir dakika sonra, kapanışa kadar pozisyonun tamamını kapsayan bir stop emridir. Take-profit stop değildir ve RXN’in Guard’ı trader’ın stopu sayılmaz. Hyperliquid bir hesabın son 2.000 emrini saklar: daha eski bir işlemin stopu bilinmiyor olarak geçer ve orana katılmaz.',
              '**Yeterli fill yok** — stopu bilinen kapanmış işlem ondan azsa sayfa oran yerine bunu söyler.',
              '**Ayınız**, aynı sayıları UTC’de tek bir takvim ayı için gösterir.',
              '**Her kapanmış işlemin bir makbuzu var** — komisyon ve fonlama sonrası sonuç, zarar da kâr kadar büyük, stopu ve girişe karşı en derin noktası, her fill Hyperliquid’deki kanıtıyla. Kartı X’e ortaklık kodunuz olmadan gider; Telegram, mesajlar ve siteniz kodu taşıyabilir.',
            ],
          },
        ],
      },
      { h2: 'Dürüst akış', id: 'feed' },
      { p: 'Göstermek için cüzdanlarıyla imza atan kişilerin kapanmış işlemleri, rxn.gg/score/feed adresinde.' },
      {
        more: 'Kimler var ve nasıl çıkılır',
        body: [
          {
            ul: [
              '**Yalnızca imzanızla** — akış bir cüzdanı ancak katılmak için imza attıktan sonra gösterir. İmza atmak işlem, transfer ya da onay açmaz ve gas ücreti yoktur.',
              '**Zarar da kâr kadar büyük** — son 30 günün her kapanmış işlemi, stopu ve girişe karşı en derin noktasıyla; her biri kendi makbuzuna gider.',
              '**İstediğiniz zaman geri alın** — bir kez daha imzalayın, akış tüm işlemlerinizi anında gizler.',
              '**Karşılığında hiçbir şey yok** — puan, ödül ya da ortak kodu yok. Adresiniz kısaltılmış gösterilir.',
            ],
          },
        ],
      },
      { h2: 'Referanslar', id: 'referrals' },
      { p: '[rxn.gg/referrals](/referrals) adresinde bir kelime seçin, cüzdanınızla imzalayın ve bağlantıyı paylaşın.' },
      { note: 'Referans bağlantıları bu sitede henüz açık değil.', tone: 'off', when: '!partners' },
      {
        more: 'Kim sayılır, ödeme ne zaman',
        body: [
          { scheme: 'share', labels: ['Siz · {partnerShare}', 'Kalanı RXN’de kalır', 'Bir arkadaşın işlem başı RXN ücreti'], caption: '{partnerMonths} ay boyunca arkadaşınız herkesin ödediğini öder; payınız RXN’in ücretinden çıkar.' },
          { p: '`rxn.gg/r/<your word>` bağlantısını paylaşırsınız. Bu bağlantıyla gelen bir trader bağlantıyı bir imzayla onaylar — yalnızca metin, işlem yok, gas yok — ve ücretleri aynı kalır.' },
          {
            ul: [
              'Trader’larınızın ödediği **RXN ücretinin {partnerShare} kadarını**, her birinin RXN’deki ilk işleminden itibaren {partnerMonths} ay boyunca alırsınız.',
              'Her pazartesi USDC olarak ödenir, en az {partnerPayout}; daha azı sonraki haftayı bekler.',
              'Bir tarayıcının geldiği ilk bağlantı {partnerWindow} gün boyunca sayılır; kendi bağlantınız sizin için sayılmaz.',
              'Yalnızca yeni trader’lar sayılır: katılmadan önce RXN’de işlem yapmış bir cüzdan pay getirmez.',
              'Yalnızca Hyperliquid’in RXN ücretlerine dair günlük dosyasındaki ücretler sayılır: dosya UTC 12:10 civarında kapanır, bu yüzden günün daha geç saatlerindeki işlemlerin ücretleri sayılmaz.',
              'Ödemeler, sahibin RXN’in cüzdanından imzaladığı bir transferdir; site anahtar tutmaz ve para göndermez.',
            ],
          },
          {
            ul: [
              'Programın yeni kurallarında payınız hacimle değil, **aktif trader’larınızla** artar: {partnerLadderAt} aktif trader’da {partnerLadder}, her {partnerRecount} günde bir sayılır.',
              'Bir trader, hesabına bir borsadan veya köprüden {partnerActiveUsd} veya daha fazla getirdiğinde — başka bir cüzdandan gönderilen para asla sayılmaz, çekimler düşülür — ve {partnerActiveWindow} günde {partnerActiveDays} farklı günde RXN’de işlem yaptığında aktiftir.',
              'Bir trader’a RXN ücretini geri veren ödül yalnızca RXN’nin payını geri verir — o ücretteki payınız sizin kalır —; son katılımların çoğu tek bir kişinin cüzdanları çıkarsa veya aktif sayısı birden sıçrarsa ödeme bir kontrolü bekleyebilir.',
            ],
            when: 'partners2',
          },
        ],
      },
      { h2: 'Ortak paneli', id: 'partner-desk' },
      { p: 'Trader’ların, hacimleri ve ücretten payın her gün [rxn.gg/referrals](/referrals) adresinde.' },
      {
        more: 'Neler gösterir',
        body: [
          {
            ul: [
              '**Önce üç rakam** — bağlantına bağlı kişiler, 30 günlük hacimleri ve RXN ücretinden payın; tek bir düğme bağlantını kopyalar.',
              '**Adımlar ve günler** — bağlantını açtı, cüzdan bağladı, para yatırdı, ilk işlemini yaptı; bir gün, 7 ve 30 gün için hacim, RXN ücreti ve senin {partnerShare} payın, Hyperliquid’in RXN ücretlerine dair günlük dosyasından. Henüz gelmemiş bir gün sıfır değil, “güncelleniyor” olarak görünür.',
              '**Ekstreden fazlası asla** — haftalık ekstrenin kapsadığı haftalar ekstrenin kendi rakamlarını, sonraki günler ise yalnızca bir ekstrenin kontrol ettiği trader’lar için Hyperliquid’in RXN ücretlerine dair günlük dosyasından bir tahmini gösterir.',
              'Yeni trader ilk ekstresini bekler; partnerin onları gördüğü söylenmeden önce katılan trader’lar yalnızca aralarından üçünün işlem yaptığı günlerde toplanır.',
              'Ödemeler kontrollerden sonra haftalık ekstreden yapılır.',
              '**Topluluğunun sayfası** — bir ad ve dil ile `rxn.gg/c/<kelime>` iste; RXN onayladığında sayfa kulübünün tablosunu gösterir; RXN geri gönderirse panel nedenini söyler. Panel cüzdanının imzasıyla açılır ve adres değil toplam gösterir; haftalık ekstreler bir trader’ın adresini kısaltılmış gösterir, o da yalnızca katılırken buna onay verdiyse.',
            ],
          },
        ],
      },
      { h2: 'Ödüller', id: 'rewards' },
      { p: 'RXN ücretinin iki tür iadesi gerçek işlemler üzerinde arka planda sayılıyor. Henüz hiçbir şey ödenmiyor.' },
      { note: 'Ödüller sayılıyor, ödenmiyor: RXN ödemeleri açıp burada duyurana kadar hiçbir borç doğmaz.', tone: 'off' },
      {
        more: 'İki ödül',
        body: [
          { p: '[rxn.gg/rewards](/rewards) adresindeki kayıt, sayılan her iadeyi hafta hafta, kontrol için Hyperliquid işlem kimlikleriyle gösterir.', when: 'rewards' },
          { note: 'Herkese açık ödül kaydı bu sitede henüz açık değil.', tone: 'off', when: '!rewards' },
          { p: 'Kayıt açılmadığı sürece [rxn.gg/rewards](/rewards) adresi [Ödüller sayfasına](/docs/season#rewards-hub) götürür.', when: 'rewardsHub' },
          {
            ul: [
              '**Stop — ücretimiz sizin**: stop’u açılıştan kapanışa kadar, pozisyonun tamamında ve likidasyona giden yolun en fazla yarısında duran zararlı bir işlem, üzerindeki RXN ücretini geri alır.',
              '**Likidasyon — ücretimiz olmadan**: likide olan bir işlem, üzerindeki RXN ücretini geri alır.',
              'Bir ücret asla iki kez ödenmez: bu ücretin bir payını zaten bir partner ya da bir ajanın yaratıcısı kazanıyorsa, iade geri kalanıdır; bu paylar bilinene kadar bir hafta hiçbir şey saymaz.',
              'Haftalık sayılır, UTC ile pazartesiden pazartesiye, ve o haftanın RXN builder gelirini asla aşmaz; küçük bir toplam sonraki haftayı bekler.',
            ],
          },
        ],
      },
      { h2: 'Ödüller sayfası', id: 'rewards-hub' },
      { p: '[rxn.gg/rewards/hub](/rewards/hub): burada açık olan tüm ödüller tek sayfada.', when: 'rewardsHub' },
      { note: 'Ödüller sayfası bu sitede henüz açılmadı.', tone: 'off', when: '!rewardsHub' },
      {
        more: 'Sayfa neyi gösterir',
        body: [
          {
            ul: [
              '**Bugün çalışanlar, en üstte** — **Görevler**, **Daily Call**, **Trader puanı**, **Ligler** ve **Referans** içinden bu sitede açık olan her biri için bir kart, bir satır ve bir düğme. İlk kartın düğmesi sayfanın ana düğmesidir.',
              '**Ortaklık programı** — ilk sıranın altında. O ve Referans, bu sitede davet bağlantıları açık olduğu sürece açıktır; o zamana kadar ikisi de sayfada yer almaz.',
              '**Sezon puanları ve Liderlik tablosu** — sezon açılınca ilk sıranın altında kart olur; o zamana kadar sayfada yer almazlar ve adresleri buraya götürür.',
              '**Yalnızca bu sitede olanlar** — Görevler, Daily Call, trader puanı veya Ligler burada açık değilse kartı gösterilmez: sayfa hiçbir zaman var olmayan bir sayfaya götürmez.',
              'Her kart yalnızca götürdüğü sayfanın söylediğini, aynı kaynaktan söyler.',
            ],
          },
        ],
      },
      { h2: 'Topluluk yarışmaları', id: 'competitions' },
      { p: 'Bir topluluğun `rxn.gg/c/<code>` adresindeki kendi tablosu: katılan trader’lar, yarışmanın tarihleri boyunca, Hyperliquid’in herkese açık verilerinden.' },
      { note: 'Henüz açık değil.', tone: 'off', when: '!competitions' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Topluluklar için** — bir Telegram grubu, bir Discord ya da bir kanal sahibi RXN’e yazar; RXN adı, tarihleri, sıralama kuralını ve referans bağlantısını belirler. Henüz self-servis değil.',
              '**İmzayla katılım** — yalnızca metin; işlem yok, gas yok. Topluluğun referans bağlantısı varsa aynı imza sizi RXN’e o bağlantıyla getirir; ücretleriniz değişmez. İstediğiniz zaman ayrılabilirsiniz.',
              '**Kurallar** — sıralama getiriye (ücretler sonrası PnL’in hesabınızın en yüksek değerine oranı), ücretler sonrası PnL’e ya da RXN’deki hacme göre; yarışmanın belirlediği hacim eşiği ve düşüş tavanıyla. Katıldığınız andan itibaren sayılırsınız; yarışma başladıktan sonra ayrılmak kalıcıdır.',
              '**Herkese açık verilerden** — RXN’deki hacim, Hyperliquid’in RXN işlemlerini içeren günlük dosyasından; ücretler sonrası PnL ve düşüş hesabınızdan; RXN sunucusu okur, birkaç dakikada bir güncellenir.',
            ],
          },
          { p: 'Adresiniz kısaltılmış görünür. Geçmiş sonuçlardır, vaat değil: RXN ödül tutmaz ve vaat etmez.' },
        ],
      },
      { h2: 'RXN Kupası', id: 'rxn-cup' },
      { note: 'Henüz açık değil.', tone: 'off', when: '!cupPool' },
      {
        more: 'Ayrıntılar',
        body: [
          { p: '`rxn.gg/cup` adresinde 28 günlük bir sezon: RXN üzerinden yapılan hacim, yalnızca RXN’nin bu hacimden kazandığı ücretlerden ödenen bir ödül havuzu açar.' },
          {
            ul: [
              '**Ne sayılır** — tek imzayla katılın (işlem yok, gas yok). O andan itibaren — sezondan önce katıldıysanız sezonun ilk gününden — o cüzdanın RXN ücretini ödeyen her perp işlemi, RXN onun kendisine ait olduğunu kanıtladığında sayılır. Bu işlemler cashback yerine havuzu doldurur.',
              '**Havuz** — bu hacimdeki RXN ücretinin RXN’nin belirlediği bir payı; ortak payından sonra hesaplanır, RXN’nin kazandığından asla fazla olmaz ve her gün RXN’nin bildirilen gelirinin izin verdiğini aşmaz. Tam adımlarla büyür; sayfa bir sonraki adım için ne kadar hacim gerektiğini söyler.',
              '**Sıralama** — en az iki günde yeterli hacmi olan cüzdanlar hacme göre sıralanır. Havuzun büyük kısmı sıraya göre, bir kısmı sıralanan herkese hacminin kareköküne göre, bir kısmı da kalite tablosuna gider; paylar kupa sayfasındadır.',
              '**Kalite** — bu sezonki tüm perp işlemlerinizin sonucu, nerede açılmış olursa olsun (kapanan PnL eksi tüm ücretler), en derin düşüşüne oranla: başka yerde kapatılan zarar da sayılır. Daha az hacimli dikkatli trader’lar için ödüle bir yol; haftalık liglerin yerini alır.',
              '**Topluluklar** — bir işlem kanalı ya da topluluk, katılan trader’lar için `rxn.gg/cup/<code>` adresinde kendi havuzuyla kendi kupasını yürütür. Bir cüzdan sezon başına tek kupada yarışır.',
              '**Ne zaman sayılır** — bir işlem, emrini veren işlemi RXN okuduğunda sayılır: genellikle yarım saat içinde, yoğun saatlerde daha uzun sürede. RXN’nin kanıtlayamadığı ya da zamanında okuyamadığı işlem (Hyperliquid bir hesabın yalnızca son 10.000 işlemini tutar, sayım sezon bittikten ya da kupa kapandıktan bir hafta sonra biter) ne havuz ne cashback kazandırır.',
            ],
          },
          { p: 'Ödüller sezon bitip tablo kontrol edildikten sonra işlem yapan cüzdana USDC olarak elle ödenir; birbiriyle işlem yapan cüzdanlar elle kontrol edilir ve kısıtlı bölgelerdeki cüzdanlar katılamaz. RXN kupayı değiştirebilir veya erken kapatabilir; kapanıştan sonraki perp işlemleri yeniden cashback kazandırır. Bu bir kâr vaadi değildir.' },
        ],
      },
      { h2: 'Topluluk Kupası', id: 'cup' },
      { note: 'Henüz açık değil.', tone: 'off', when: '!cup' },
      {
        more: 'Ayrıntılar',
        body: [
          { p: 'Trading toplulukları `rxn.gg/cup` adresinde takım olarak tek tabloda: en büyük cüzdana sahip olan değil, en iyi işlem yapan takım kazanır.' },
          {
            ul: [
              '**Takımlar** — her takım, kaptanının ortak bağlantısıyla `rxn.gg/c/<code>` adresindeki bir topluluk yarışmasıdır. Tek imza sizi takıma katar ve kaptana bağlar; bir cüzdan, bir takım.',
              '**Kimler sayılır** — bir cüzdan; gereken sermayeye, RXN üzerinden hacme, birkaç farklı günde kapanışlara, tavanların altında kaldıraç ve düşüşe, hacminin en az yarısının RXN üzerinden olmasına ve şişirmeye karşı kurallarca işaretlenmiş çok az hacme sahip olunca sayılır. Tüm rakamlar `rxn.gg/cup/rules` adresinde.',
              '**Takım skoru** — sayılan cüzdanların ücretler sonrası PnL toplamının sermaye toplamına oranı; her cüzdan en fazla belirlenmiş bir sermaye kadar ağırlık taşır: tek bir büyük cüzdan takımı sırtlayamaz.',
              '**Günlük seri** — her gün, o günün en iyi getirileri puan alır: istikrarlı günler tek bir şanslı günden ağır basar.',
              '**Başlamadan önce** — takımlar toplanıyor: `rxn.gg/cup` üzerinden ya da takımın kendi sayfasından birine katıl, ilk güne geri sayımla; tablo ve olası ödül kupayla başlar. Yeterince kişi toplanmazsa kupa yeni tarihleri bekler ve her takım üyelerini korur.',
              '**Takım seçimi** — başlamadan önce organizatör, yanlış takıma katılan bir cüzdanı talep üzerine serbest bırakabilir; başlangıçtan itibaren takım seçimi kesindir.',
              '**Adil oyun** — birbirine karşı yeterince işlem yapan katılımcılar bağlı sayılır ve organizatör her bağlantıyı elle inceler: bağlantı tek başına kimseden bir şey almaz, ödüller incelemeyi bekler. Diskalifiyeler nedeniyle birlikte yayınlanır.',
              '**Tek kişi** — aynı takımdan tek kişi olduğu anlaşılan ikisi yalnızca takım için sayılır, kendi sırası, puanı ya da ödülü olmadan. Bir kez oluşan bağlantı kupa boyunca kalır, bu karar da öyle.',
              '**Ayrılmak** — başlangıçtan sonra takımdan ayrılmak ne bağlantıyı ne de onun hakkındaki kararı kaldırır: tek kişi sayılan iki cüzdandan biri ayrılırsa diğeri yine kendine ait hiçbir şey almaz ve ikili hiç sayılmaz.',
            ],
          },
          { p: 'Ödül ancak düzenleyen belirlediğinde vardır: o zaman Hyperliquid’de USDC olarak kazanan cüzdana ödenir; cüzdan onu imzalayarak talep eder. O zamana kadar kupa hiçbir ödül belirtmez. Geçmiş sonuçlardır, vaat değil.' },
        ],
      },
      { h2: 'Daily Call', id: 'daily-call' },
      { p: '`rxn.gg/daily` adresinde günde bir soru: BTC 00:00 UTC’de şimdikinden yüksek mi, düşük mü? İşlem gerekmez.' },
      { note: 'Henüz açık değil.', tone: 'off', when: '!daily' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Zaman aralığı** — yanıtlar 00:00 UTC’de açılır, 23:00 UTC’de kapanır. Yanıtınız, yanıt verdiğiniz andaki Hyperliquid BTC fiyatıyla karşılaştırılır; bu yüzden geç yanıt vermek avantaj sağlamaz.',
              '**Sonuç** — 00:00 UTC’de, Hyperliquid’in bir dakikalık BTC mumunun kapanışından, yani terminalin gösterdiği fiyattan. Fiyat tam olarak aynıysa ne doğru ne yanlış sayılır.',
              '**Seri** — doğru ya da yanlış, yanıt verdiğiniz günler. Bir koruma, kaçırılan bir günü kapatır: üst üste her 7 gün için bir tane alırsınız, en fazla 2. İki arkadaş davetle birlikte seri tutabilir.',
              '**Kim oynar** — misafir olarak seri cihazınızda tutulur; her yerde saklamak için bir kez cüzdanla kısa bir mesaj imzalayın (işlem yok, gas yok).',
            ],
          },
          { p: 'RXN’in Telegram botunda da var: `/daily`.', when: 'dailyBot' },
          { p: 'Dünkü yanıtlar ve en uzun seriler herkese açık: cüzdanlar kısaltılmış, misafirler hariç. Ödül yok, para yok.' },
        ],
      },
      { h2: 'Tahminciler ligi', id: 'forecast-league' },
      { p: 'Canlı piyasalara olasılık söyleyin: `rxn.gg/daily/league`.' },
      { note: 'Henüz açık değil.', tone: 'off', when: '!forecastLeague' },
      {
        more: 'Nasıl çalışır',
        body: [
          { note: 'Tahminler açık. Tablolar piyasalar sonuçlandıkça dolar: 3 haftada 10 sonuçlanan piyasayla tabloya girersiniz.', tone: 'info', when: 'forecastLeague' },
          {
            ul: [
              '**Bir olasılık, bir kez** — canlı bir HIP-4 piyasasının ilk tarafı için %1 ile %99 arasında tam yüzde, piyasa başına bir tane, sonradan değişmez. O anda piyasanın kendi olasılığı sizinkinin yanına yazılır. Tahminler piyasanın vadesinden bir saat önce kapanır. Daily Call’da imzaladığınız cüzdanla oynarsınız.',
              '**Yalnızca borsanın sonuçlandırdığı** — Hyperliquid bir piyasayı bir tarafa sonuçlandırınca sayılır; sonuç borsanın kendi uzlaşmasından okunur, kesinleşmiş görünen bir fiyattan asla. O zamana kadar bekler. Kesirli sonuçlanan ya da vadeden 2 gün sonra sonuçlanmayan piyasa geçersizdir ve sayılmaz.',
              '**Brier puanı** — olasılığınız ile sonuç arasındaki uzaklığın karesinin ortalaması: 0 kusursuz, 0,25 yazı tura. Sıranızın yanında durur.',
              '**Ücretsiz lig** — piyasayı ne kadar geçtiğinize göre sıralanır: aynı piyasalarda aynı anlarda piyasanın Brier puanı eksi sizinki, ortalama. Piyasayı kopyalamak 0 verir. Neredeyse kesinleşmiş bir piyasa neredeyse hiçbir şey kazandırmaz; kolayları seçmek sizi yükseltmez.',
              '**Tabloya kim girer** — son 13 hafta içinde, en az 3 haftaya yayılan 10 sonuçlanmış piyasadan itibaren.',
              '**Paralı lig** — adresinizden okunan gerçek HIP-4 alımlarınız, piyasa başına ortalama avantaja göre sıralanır: tarafın ödediği eksi alış fiyatı, pay başına; beceri yoksa fiyat ne olursa olsun 0. Yalnızca %5 ile %95 arasında, vadeden en az bir saat önce, piyasa başına 5 $’dan itibaren yapılan alımlar sayılır. Bir unvan, asla para değil.',
              '**Kalabalık piyasaya karşı** — en az 10 tahmin olan her sonuçlanmış piyasada, RXN insanlarının ortalama olasılığı aynı anlardaki piyasanınkinin yanında, sonuçla birlikte; her kart kaç kişinin tahmin ettiğini söyler. Kimin daha sık yakın olduğu bu tür 5 piyasadan itibaren söylenir.',
              '**Daily Call** — ayrı sayılır, isabet olarak: «yüksek mi düşük mü» yanıtı olasılık söylemez.',
            ],
          },
          { p: 'RXN türevlerinin sunulmadığı yerlerde açık değildir. Cüzdanlar kısaltılmış gösterilir. Ödül yok, para yok.', when: '!forecastPrize' },
          { p: 'RXN türevlerinin sunulmadığı yerlerde açık değildir. Cüzdanlar kısaltılmış gösterilir. Günün ödülü, koşullarına bağlantıyla lig sayfasında belirtilir; tabloların kendisi para değil, statü verir.', when: 'forecastPrize' },
        ],
      },
      { h2: 'Görevler ve XP', id: 'missions' },
      { p: '`rxn.gg/rewards/missions` adresinde görevler: dersler, Daily Call ve açılıştan itibaren korunan işlemler için XP ve seviyeler. İşlem sayısı ya da hacim için asla.' },
      { note: 'Görevler bu sitede henüz açık değil.', tone: 'off', when: '!missions' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Doğrula** — ona basmak tek başına hiçbir şey eklemez. RXN önce olguyu kontrol eder: bir işlem görevi, cüzdanınızın Hyperliquid’deki herkese açık gerçekleşmelerini ve emirlerini yalnızca siz bastığınızda okur; bir ders üç yanıtınızı kontrol eder.',
              '**Görevler** — kendi stop’u açılıştan itibaren duran ilk işlem, Guard ile ilk işlem, likidasyonsuz bir hafta, dersler, Daily Call, Telegram ve $100 ya da daha fazla yatırıp 2 ayrı gün işlem yapan bir arkadaşı davet etmek. Demo görevleri gösterilir, kontrol edilmez: Demo hesabını cihazınızda tutar.',
              '**Seviyeler** — XP birikerek seviyelere dönüşür. Bir seviyenin açacağı şeyler (bir bot daha, sunucudaki otopilot için saatler, AI kredileri) yakında olarak gösterilir, açılmaz.',
              '**Kayıt** — XP’niz yalnızca eklenen bir kayıttır; her girdi bir öncekinin hash’ini taşır. Her görev kendi dönemi için bir kez sayılır.',
            ],
          },
          { p: 'Cüzdanınızla bir kez kısa bir mesaj imzalayın (işlem yok, gas yok). XP para değildir: ilk işlemi 14 günden yeni olan bir cüzdan XP alır, asla parasal bir şey almaz ve şu anda parasal hiçbir şey verilmez.' },
        ],
      },
      { h2: 'Ligler ve RXN Challenge', id: 'leagues' },
      { p: '`rxn.gg/rewards/league` adresinde haftalık ligler: 30 kişilik gruplar, haftanın getirisinin en derin düşüşüne bölümüyle sıralanır. Asla hacim ya da işlem sayısıyla değil.', when: '!cupPool' },
      { p: 'RXN Kupası’na katıldı.', when: 'cupPool' },
      { note: 'Ligler bu sitede henüz açılmadı.', tone: 'off', when: '!leagues' },
      {
        more: 'Nasıl çalışır',
        body: [
          { p: 'Haftalık ligler RXN Kupası’na katıldı: kalite tablosu, düşüşe göre getiriyle sıralar.', when: 'cupPool' },
          {
            ul: [
              '**İki lig, tek skor** — hacim ve işlem sayısı asla sayılmaz. Antrenman ligi Demo hesabınızda cüzdansız oynanır: bu tarayıcı orada verdiğiniz, iptal ettiğiniz ve kapattığınız emirleri RXN’e bildirir, onları da RXN kendisi Hyperliquid fiyatlarıyla gerçekleştirir. Gerçek lig, gerçek Hyperliquid hesabınızı açık verilerden okur; tek imzayla katılırsınız.',
              '**Fiyatlar** — her antrenman emrini RXN kendisi gerçekleştirir, asla bu tarayıcının gösterdiği fiyattan değil: piyasa emri RXN’e ulaştıktan sonraki Hyperliquid orta fiyatından, kayma payıyla biraz daha kötü. Yalnızca Hyperliquid’in kendi perp’leri sayılır. Pozisyonlarının ihtiyaç duyduğu teminata kadar düşen hesap, dakika dakika, ona ulaşan fiyattan tasfiye edilir.',
              '**Açık pozisyonlar, fonlama ve sıfırlama** — açık pozisyonlar Hyperliquid’in saatlik fiyatlarıyla sayılır ve fonlamalarını RXN, Hyperliquid’in her saatlik oranıyla kendisi hesaplar. Demo’yu sıfırlamak ligi sıfırlamaz: açık olan, o saatin en kötü fiyatından kapanır.',
              '**Emirler** — limit, stop, kâr al ya da zarar durdur emri RXN’de bekler ve siz verdikten sonra Hyperliquid fiyatlarının ona ilk ulaştığı yerde gerçekleşir; bu sayfa kapalıyken de. Demo onu RXN’den farklı bir anda gerçekleştirebilir: lig RXN’in gerçekleştirmelerini sayar.',
              '**İptaller ve kapatmalar** — iptal ya da kapatma RXN’e ulaştığı andan itibaren sayılır. Aynı dakika içinde fiyatların ulaştığı zarar durdur yine gerçekleşir; kâr al gerçekleşmez.',
              '**Limit emir, Demo’daki gibi** — yalnızca fiyatlar onun fiyatını geçtiğinde gerçekleşir: dokunmak yetmez. Stop, kâr al ve zarar durdur, son işlem fiyatı dokunduğunda gerçekleşir: ligde Demo da onları mark fiyatıyla değil bu fiyatla tetikler; böylece Demo ile RXN aynı şeyi görür.',
              '**Emri verdiğiniz dakika** — mum, fiyatın dakikanın hangi anında geldiğini söylemez: emir RXN’e ulaştıktan sonraki ilk tam dakikadan itibaren gerçekleşir; fiyatı zaten geçmiş bir limit emir hemen.',
              '**Hafta** — pazartesiden pazartesiye, UTC; hafta içinde katıldıysanız katıldığınız andan itibaren; aynı hafta ayrılıp geri dönmek haftayı ilk girişinizden sürdürür. En az 3 günde işlem varsa sayılır; daha azında kademenizi korursunuz. Haftada %25’in üzerindeki bir düşüş oyun dışıdır.',
              '**Kademeler** — Bronz, Gümüş, Altın, Elmas, Hiper. Her hafta bir gruptaki sıralamadakilerin altıda biri hareket eder, en az bir ve en fazla 5: kârla en iyiler yükselir, zararla ya da düşüşten oyun dışı kalan en kötüler düşer. İşlemsiz geçen hafta kademesini korur. İstediğiniz an ayrılabilirsiniz.',
              '**RXN Challenge** — ücretsiz, Demo’da, ücretli giriş hiçbir zaman yok: 10.000 $’lık Demo hesabında tüm işlemler kapalıyken %8 kâr, açık işlemler dahil hiçbir gün −%5 altında değil, en az 5 günde işlem, tek bir işlem kârın %40’ından fazla değil.',
              '**Geçildi** — Hyperliquid’de yeni tek bir cüzdana gerçek ligi açar. En az 14 gündür kullanılan hesaplar onsuz da katılabilir.',
              '**Bir kişi, bir hesap** — birbirine karşı işlem yapan Demo hesapları (biri long, biri short, aynı anda ve aynı büyüklükte) o hafta oyun dışı kalır ve böyle geçilen Challenge sona erer.',
            ],
          },
          { p: 'Gerçek lig yalnızca kelimeleri imzalatır: işlem yok, onay yok, gas yok, giriş ücreti yok. Ödüller bu kuralların parçası değildir: ödülü olan bir günde lig sayfası onu kendi sözleriyle belirtir.' },
        ],
      },
    ],
  },

  fees: {
    title: 'Ücretler',
    description: 'RXN’deki her ücret tek tabloda: RXN’in {feeStd} builder ücreti, Hyperliquid’inki, tahminler, köprü ve takas, yatırma ve çekme — dolar örnekleriyle.',
    lead: 'RXN’de ne ödediğiniz, kimin aldığı ve RXN’in ne zaman hiçbir şey almadığı — dolar olarak, imzalamadan önce.',
    blocks: [
      {
        steps: [
          { title: 'Göndermeden önce görün', text: 'Emir paneli ve her teklif ücreti dolar olarak gösterir.' },
          { title: 'Maker olarak daha az ödeyin', text: 'Kendi verdiğiniz sadece maker emirler RXN’e hiçbir şey ödemez.' },
          { title: 'Zincirde kontrol edin', text: 'Hyperliquid’deki her RXN ücreti herkese açık tek bir adrese gider.' },
        ],
      },
      { scheme: 'fees', labels: ['Hyperliquid · {exHlTaker}', 'RXN · {exStd}', '{exSize} piyasa emri: toplam {exTakerTotal}'], caption: 'Bir işlemin maliyetinin çoğu Hyperliquid’in kendi ücretidir. RXN’inki {feeStd}.' },
      { h2: 'İşlemlerde RXN ücreti', id: 'rxn' },
      { p: 'Likidite alabilecek emirde {feeStd}, büyüme modundaki piyasada {feeGrowth}, algoritmanın gerçekleşmesinde {feeAlgo}.' },
      {
        more: 'Her emir ve RXN ücreti',
        body: [
          {
            table: {
              head: ['Emir', 'RXN ücreti', '{exSize} için'],
              rows: [
                ['Piyasa, limit (GTC, IOC), stop, TP/SL, kapatma', '{feeStd}', '{exStd}'],
                ['Büyüme modundaki bir HIP-3 piyasasında aynısı', '{feeGrowth}', '{exGrowth}'],
                ['Takip (Chase) veya Kademeli (Scale) ile verilen sadece maker emir', '{feeAlgo} (asla piyasanın oranının üstünde değil); Takip’in sonunda piyasadan aldığı kısım {feeStd} öder', '{exAlgo}'],
                ['Kendi verdiğiniz sadece maker emir', '0', '$0'],
                ['TWAP, iz süren stop', '0', '$0'],
                ['Guard’ın gerçekleşmesi', 'Kapatma gibi: {feeStd} veya {feeGrowth}', '{exStd}'],
              ],
            },
          },
          { p: 'Builder ücreti emrin üzerinde belirlenir, bu yüzden emrin her gerçekleşmesi — maker da olsa taker da — ücret öder: defterde bekleyip maker olarak gerçekleşen bir GTC limit emir de {feeStd} öder. RXN’e hiçbir şey ödemeyeceği kesin olan tek emir, kendi verdiğiniz sadece maker emirdir — yine de 0 ücretle RXN’in işaretini taşır, böylece hacim herkese açık panolarda görünür.' },
        ],
      },
      { h2: 'Hyperliquid’in ücretleri', id: 'hyperliquid' },
      { p: 'Hyperliquid kendi ücretini ekler: likidite alan emirde {hlTaker}, defterde bekleyende {hlMaker}; hacminiz büyüdükçe düşer.' },
      {
        more: 'Seviyeler, HIP-3 ve büyüme modu',
        body: [{ p: 'Bunlar Hyperliquid’in ilk hacim seviyesindeki oranlarıdır — kendi 14 günlük hacminiz büyüdükçe düşer. Bir HIP-3 piyasasında platform, Hyperliquid’inkinin üstüne kendi payını ekler; **büyüme modunda** Hyperliquid o piyasadaki ücretini yaklaşık %90 düşürür. Emir paneli her zaman bulunduğunuz piyasanın ücretini gösterir. Fonlama trader’lar arasında ödenir, RXN’e değil.' }],
      },
      { h2: 'Hyperliquid referans indirimi', id: 'hl-referral' },
      { p: 'Tek adımda Hyperliquid’in referans programına katıl: koşullarına göre ilk {hlDiscountUpTo} hacimde kendi ücretinde {hlDiscount} indirim. RXN’in ücreti aynı.' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Bir kez, ilk işleminden önce** — alım satım etkinken ve hesabında henüz kod ya da hacim yokken emir paneli tek bir adım önerir: RXN’in koduyla Hyperliquid’in kendi `setReferrer` işlemi. Para taşımaz ve sonradan değiştirilemez; bu tarayıcı “Şimdi değil” yanıtını hatırlar.',
              '**RXN anahtarın imzalar; cüzdanın açılmaz** — çoğu cüzdan bu tür bir Hyperliquid işlemini imzalayamaz ve Hyperliquid onu hesabın için onayladığın anahtardan kabul eder. RXN, anahtarın bunu yalnızca RXN’in koduyla ve yalnızca düğmeye bastığında imzalamasına izin verir: başka bir kodu asla tanımlayamaz.',
              '**İndirim kimin** — bu Hyperliquid’in programıdır ve hangi emirlere uygulanacağı Hyperliquid’in kuralıdır: koşullarına göre indirim, ücretin Hyperliquid payından düşülür ve Hyperliquid kendine kalanın {hlReferrerShare} kadarını kodun sahibine aktarır. RXN’in her emirdeki builder ücreti değişmez.',
            ],
          },
        ],
      },
      { h2: 'Nakit iade', id: 'cashback' },
      { p: 'RXN üzerinden yaptığınız her işlemde Hyperliquid’in kendi ücretinden {cashbackShare} size USDC olarak geri döner. {cashbackMin} ve üzerini [nakit iade sayfasında](/rewards/cashback) talep edin.' },
      {
        more: 'Nasıl hesaplanır ve ödenir',
        body: [
          {
            ul: [
              '**Hangi işlemler** — RXN üzerinden verilen bir emrin her gerçekleşmesi: terminal, scalping masası, botlar. Bir gerçekleşme, Hyperliquid’deki RXN builder dosyasında yer aldığında ya da hesabınızın onayladığı tek builder RXN olduğunda sayılır.',
              '**Ne kadar** — o gerçekleşmenin ücretindeki Hyperliquid payından {cashbackShare} (toplam ücret eksi RXN’in builder ücreti). RXN’in kendi ücreti değişmez ve nakit iade ondan ödenir. Spot alımdaki gibi dolara bağlı olmayan bir token ile ödenen ücret nakit iade getirmez. O işlemde RXN’in kendi ücretinin {cashbackCap}’ini asla geçmez.',
              '**Ne zaman** — Hyperliquid o günün builder dosyasını yayımladığında, işlem iki gün içinde hesaba katılır.',
              '**Talep** — {cashbackMin} ve üzeri, aynı anda tek talep. Hyperliquid’deki aynı cüzdana USDC olarak ödenir; sayfa her talebi ve transferini gösterir. Talep imza gerektirmez: ödeme yalnızca onu kazanan cüzdana yapılır.',
            ],
          },
        ],
      },
      { h2: 'Emir önceliği', id: 'priority' },
      { p: 'Scalp masasında, göndermeden önce gördüğünüz bir ücret karşılığında piyasa emirlerinizi Hyperliquid’de öne alan bir anahtar.' },
      {
        more: 'Ne kadar tutar, ne kazandırır',
        body: [
          { p: 'Hyperliquid, öncelik ücreti karşılığında anlık emri öne alır: her baz puan için yaklaşık {priorityMs} ms daha erken, en fazla {priorityMax}; bu onun kendi ölçümüdür, bir söz değil. {prioritySteps} bp seçin; anahtar kapalı başlar, sayfa yenilenince yine kapalıdır.' },
          { p: 'Anahtarın yanında, emir panelinizdeki emrin ücretinin tamamı dolar ve HYPE olarak, kazandırdığı süreyle birlikte yazar. Ücret, gerçekleşen tutarın bu oranıdır; delege edilmemiş staking bakiyenizdeki HYPE ile ödenir ve yakılır. RXN bundan hiçbir şey kazanmaz, RXN ücreti de aynı kalır.' },
          { p: 'Emir gitmeden önce satır, önceliğin binip binmediğini söyler. Delege edilmemiş HYPE’niz ücreti {priorityStake} HYPE bırakarak karşılamıyorsa satır bunu önceden söyler ve o emir öncelik olmadan gider.' },
          { p: 'Hyperliquid önceliği yalnızca en az {priorityStake} HYPE “delege edilebilir” staking bakiyesi olan, Standart moddaki bir hesaba verir. RXN bunun hangi HYPE’yi saydığını görene kadar doğrulayıcılara delege edilmiş {priorityStake} HYPE ve delege edilmemiş {priorityStake} HYPE daha ister: birleşik hesapta veya portföy marjininde ya da daha azında anahtar kapalıdır ve nedenini söyler.' },
          {
            ul: [
              'Hyperliquid önceliği yine de reddederse aynı emir hemen öncelik olmadan yeniden gider, satır bunu söyler ve HYPE’niz yeniden okunana kadar anahtar kapalı kalır.',
              'Kaldıraç değişikliği gibi başka bir işleminiz, bu sekmeden botunuzun gönderdiği bile olsa, Hyperliquid’e giderken, boşuna ödememek için emir öncelik olmadan gider.',
              'Defterden veya grafikten verilen emir, emir panelindekinden farklı büyüklükte olabilir; giden emrin ücreti satırın yanında gösterilir.',
              'RXN, imzalanan emir tam çıkarken bir kez daha bakar: bu arada böyle bir eylem çıktıysa aynı emir önceliksiz olarak yeniden imzalanır ve ücret hesaplanmaz.',
              'Ücret, emrin büyüklüğünün hesaplandığı aynı hesap okumasıyla, oradaki pozisyonunuzun kaldıracıyla hesaplanır.',
            ],
          },
          { p: 'Hyperliquid, nereden gelirse gelsin hesabınızın başka türden bir eylemi yoldayken de önceliği kaldırır; bu yüzden RXN yalnızca bu sekmeyi değil, Hyperliquid’deki tüm hesabınızı okur.' },
          {
            ul: [
              'Hesapta bir TWAP çalışırken, bir transfer ya da işlem dışı başka bir eylemden sonraki bir dakika boyunca, başka bir sekme, bot ya da uygulama hesapta işlem yaparken veya hesap henüz okunmamışken emirler önceliksiz gider ve satır nedenini söyler.',
              'Grafikten bir emri onaylamadan önce, inceleme o emrin öncelik taşıyıp taşımadığını ve taşıyorsa kendi ücretini söyler (grafikten verilen limit emir defterde bekler ve önceliksiz gider); emir, incelemenin gösterdiğinden daha yüksek öncelikle asla gitmez.',
              'Ücret, Hyperliquid emri kabul edip bir kısmı dolduğunda, dolan kısım üzerinden kaydedilir. Hyperliquid tutarı bildirmez: bu, seçtiğiniz oran ve emrin gittiği andaki HYPE fiyatıyla RXN’in kendi hesabıdır.',
              'Reddedilen, önceliksiz yeniden gönderilen ya da hiç dolmayan bir emir için ücret kaydedilmez.',
              'Hyperliquid’in saati son zamanlarda görülmediyse bir transferin zamanı yalnızca cihazınızın saatine göre tartılamaz; bu yüzden saat görülene kadar emirler önceliksiz gider ve satır bunu söyler.',
              'Hyperliquid yanıt vermezse ve RXN bir gerçekleşmeyi yalnızca sorarak öğrenirse, gerçekleşen kısım emrin çıktığı fiyattan hesaplanır.',
            ],
          },
          { p: 'Öncelik, Scalp masasından TP/SL olmadan verdiğiniz piyasa ve IOC emirlerinde geçerlidir. Kapatmalar, çıkışlar, Guard ve algoritmalar eskisi gibi gider. Demo’da yoktur.' },
        ],
      },
      { h2: 'Örnekler', id: 'examples' },
      { p: '{exSize} büyüklüğünde bir piyasa emri: {exTakerTotal}. İkisi de piyasadan açıp kapatmak: {exRoundTrip}.' },
      {
        more: 'Dolar cinsinden altı işlem',
        body: [
          {
            table: {
              head: ['İşlem', 'RXN', 'Hyperliquid', 'Toplam'],
              rows: [
                ['Piyasa emri, {exSize} BTC', '{exStd}', '{exHlTaker}', '{exTakerTotal}'],
                ['Açıp kapatmak, ikisi de piyasadan', '2 × {exStd}', '2 × {exHlTaker}', '{exRoundTrip}'],
                ['Sadece maker limit, {exSize}, gerçekleşti', '$0', '{exHlMaker}', '{exHlMaker}'],
                ['Takip gerçekleşmesi, {exSize}', '{exAlgo}', '{exHlMaker}', '{exAlgoTotal}'],
                ['HIP-3 büyüme modu, {exSize}', '{exGrowth}', 'Piyasanın kendi ücreti', 'Emir panelinde gösterilir'],
                ['TWAP, {exSize}', '$0', 'Dilim başına taker', '≈ {exHlTaker}'],
              ],
            },
          },
          { p: 'Buradaki Hyperliquid oranları ilk seviyeye aittir; sizinki daha düşük olabilir.' },
        ],
      },
      { h2: 'Diğer her şey', id: 'other' },
      { p: 'RXN yatırmalardan ücret almaz. Köprü, takas ve AGG alımlarında RXN ücreti imzaladığınız teklifin içindedir.' },
      {
        more: 'Yatırma, çekme, köprü, tahminler',
        body: [
          {
            table: {
              head: ['Ne', 'RXN', 'Diğerleri'],
              rows: [
                ['Yatırma — herhangi bir ağ (Relay)', '0', 'Relay ücreti ve ağ ücreti, imzalamadan önce gösterilir; yeni hesapta $1 Hyperliquid aktivasyonu'],
                ['Yatırma — Arbitrum · resmi', '0', 'ETH cinsinden Arbitrum gas ücreti'],
                ['Çekme — herhangi bir ağ (Relay)', 'USDC → USDC {bridgeBridge} (birleşik hesapta {bridgeSwap} olabilir); diğer tokenlar {bridgeSwap}', 'Relay ücreti ve ağ ücreti'],
                ['Çekme — Arbitrum · resmi', '0', 'Hyperliquid {hlWithdrawFee}'],
                ['/bridge — aynı tokenı köprüleme', '{bridgeBridge} ({exBridgeSize} için: {exBridgeBridge})', 'Relay ücreti, ağ ücretleri'],
                ['/bridge — takas', '{bridgeSwap} ({exBridgeSize} için: {exBridgeSwap})', 'Relay ücreti, ağ ücretleri, fiyat etkisi'],
                ['/bridge — Hyperliquid’e yatırma', '0', 'Relay ücreti, ağ ücretleri'],
                ['Tahminler — HIP-4', 'Alımda {hip4BuyFee}, likidite alabilecek satışta {hip4SaleFee}; sadece maker’da 0', 'Satışta ve kazançta Hyperliquid’in spot ücreti'],
                ['Spot — satış · alış', 'Likidite alabilecek satışta {feeStd}, Sadece maker’da 0 · alışta yok', 'Hyperliquid spot ücreti, aldığınızdan kesilir'],
                ['Tahminler — AGG alım · satış', '{aggFee} · 0', 'Platformun ücreti, gas'],
                ['Demo işlem', 'Yalnızca demo para', '—'],
              ],
            },
          },
          { p: 'Köprü veya takasta RXN ücreti Relay’in teklifinin bir parçasıdır: gönderdiğiniz token cinsinden alınır ve imzalamadan önce “RXN ücreti” olarak gösterilir.' },
        ],
      },
      { h2: 'RXN’in hiçbir şey almadığı durumlar', id: 'none' },
      { p: 'Kendi sadece maker emirleriniz, TWAP, iz süren stop’lar, her yatırma ve ücret yüzünden reddedilen bir çıkış yolu.' },
      {
        more: 'Beş durumun hepsi',
        body: [
          {
            ul: [
              'Kendi sadece maker emirleriniz, TWAP ve iz süren stop’lar.',
              'Hyperliquid hesabınıza her yatırma ve Arbitrum’a resmi çekim.',
              'AGG paylarını satmak.',
              'Ücret nedeniyle reddedilen bir çıkış yolu — kapatma, TP/SL, Guard veya Panik — ücretsiz olarak yeniden gönderilir.',
              'RXN’in builder hesabında Hyperliquid’in {builderMin} kuralının gerektirdiğinden az bakiye olduğu sürece emirler RXN ücreti olmadan gider.',
            ],
          },
        ],
      },
      { h2: 'RXN’in builder adresi', id: 'builder' },
      { p: 'Hyperliquid emirlerindeki her RXN ücreti buraya gider. Üst sınırını bir kez onaylarsınız, {builderCeiling}; RXN daha azını alır.' },
      {
        more: 'Herkes nerede kontrol edebilir',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN’in köprü ve takaslardaki ücreti bir Relay uygulama ücreti, AGG alımlarındaki ücreti ise bir AGG uygulama ücretidir: her biri imzalamadan önce teklifte gösterilir. Herkes her gerçekleşmeyi ve her ücreti Hyperliquid’in explorer’ında, herkese açık builder dosyalarında ve DefiLlama’da görebilir.' },
          { p: '[Hyperliquid’in explorer’ında açın](https://app.hyperliquid.xyz/explorer/address/0x4480dcf81d177a4295b4ff32393ebeda35bb02e2).' },
        ],
      },
      { h2: 'Ücretten kim pay alır', id: 'builder-share' },
      { p: 'Hyperliquid, bir emirdeki RXN ücretinin bir kısmını işlemi getiren kişiye aktarabilir. Ödediğiniz ücret aynıdır.' },
      {
        more: 'Kime ve ne kadar',
        body: [{ p: 'Takip ettiğiniz yazar, emri veren ajanın yaratıcısı ya da sizi getiren ortak: emir başına en fazla beş adres, her biri bir Hyperliquid kullanıcısı.' }, { p: 'Hyperliquid her payı gerçekleşmenin ücretinden kendisi gönderir. Toplamın üst sınırını RXN belirler ve bu her zaman ücretin tamamından azdır: RXN her seferinde bir kısmını tutar.' }, { p: 'Bir emir için belirlenen paylar bir gün bunu aşarsa, pozisyon açan emir gönderilmez ve bilet nedenini söyler.' },
        {
          ul: [
            'Kapatma, TP ve SL, yalnızca azaltan her emir ve elinizdeki spot coinlerin ya da tahmin paylarının satışı yine gider, paylar olmadan.',
            'Bir grid adımında olduğu gibi tek bir işlem hem kapatıp hem açtığında, kapatan emirler kendi başına gider, açanlar bekletilir ve grid nedenini söyler. Otopilot ve «Takip et» yalnızca emrin verilmediğini söyler, paylardan söz etmez.',
          ],
        }],
      },
      { h2: 'Builder hesabının izlenmesi', id: 'builder-watch' },
      { p: 'Hyperliquid, RXN’in ücretini yalnızca builder hesabında {builderMin} olduğu sürece öder. RXN bu hesabı izler ve sahibine erkenden haber verir.' },
      { note: 'İzleme hazır, ancak henüz açılmadı.', tone: 'off', when: '!builderWatch' },
      {
        more: 'İzleme neyi, ne zaman kontrol eder',
        body: [
          {
            ul: [
              'Hesabın Hyperliquid’deki değeri, birkaç dakikada bir: {watchWarn} altında sahibine uyarı, {watchAlarm} altında alarm gider; aynı mesaj en fazla {watchRepeat} saatte bir yeniden gelir. Standart moddan çıkarılan bir hesap da, bakiyesi ne olursa olsun alarmdır: Hyperliquid builder ücretlerini yalnızca standart modda öder.',
              'DefiLlama’nın sayımı, her gün: Hyperliquid RXN’e öderken DefiLlama’da üst üste iki gün hiçbir şey yoksa listeleme susmuştur ve sahibine bildirilir.',
              'RXN’in DefiLlama’daki Hyperliquid builder’ları arasındaki sırası, her pazartesi sabahı (UTC): bir gün, 7 ve 30 gün için, {watchRungs}. sıraların geliriyle yan yana.',
            ],
          },
          { p: 'Yalnızca Hyperliquid’in ve DefiLlama’nın herkese açık verilerini okur, yalnızca sahibin Telegram’ına yazar. Para hareket ettirmez: hesabı doldurmak sahibinin adımıdır.' },
        ],
      },
    ],
  },

  security: {
    title: 'Güvenlik ve riskler',
    description: 'RXN’in hesabınızla neler yapıp neler yapamayacağı — işlem yapan ama para çekemeyen bir anahtar — ve vadeli işlem, kaldıraç ve likidasyon riskleri sade dille.',
    lead: 'RXN’in hesabınızla neler yapabildiği, asla yapamadığı ve vadeli işlem riskleri — ilk işleminizden önce okuyun.',
    blocks: [
      {
        steps: [
          { title: 'Cüzdanınız bir anahtarı onaylar', text: 'Bir kez, **Alım satımı etkinleştir** ile. Parayı yalnızca cüzdanınız taşır.' },
          { title: 'Anahtar sizin için işlem yapar', text: '{keyDays} gün boyunca emir verir, değiştirir ve iptal eder.' },
          { title: 'İstediğiniz an kapatın', text: '**Alım satımı kapat**, anahtarı Hyperliquid’de anında değiştirir.' },
        ],
      },
      { scheme: 'key', labels: ['RXN anahtarı şunları yapabilir', 'Emir vermek, değiştirmek, iptal etmek', 'Asla yapamaz', 'Paranızı çekmek veya aktarmak'], caption: 'Anahtarın imzaladığı her çekimi veya aktarımı Hyperliquid’in kendisi reddeder.' },
      { h2: 'RXN anahtarı', id: 'key' },
      { p: 'Tarayıcınızda oluşturulup mühürlenen, “RXN” adlı bir **ajan anahtarı**. Cihazınızdan asla çıkmaz.' },
      {
        more: 'Ne kadar yaşar, nerede saklanır',
        body: [
          { p: '**Alım satımı etkinleştir**’e bastığınızda cüzdanınız Hyperliquid’de anahtarın onayını imzalar. Hyperliquid bu anahtarın emir vermesine, değiştirmesine, iptal etmesine ve kaldıraç ayarlamasına izin verir — imzaladığı her çekim veya aktarımı ise reddeder. Parayı hareket ettirebilen tek şey cüzdanınız olarak kalır.' },
          {
            ul: [
              '{keyDays} gün yaşar (başka bir süre seçmezseniz {keyDefault} gün). Son gününde emir panelinin altındaki sade bir satır ne zaman biteceğini söyler ve **Yenile** önerir: tek imza, işinizin üstünde pencere yok. RXN son 2 dakikasında hiçbir şey imzalamaz.',
              'Tarayıcınızda oluşturulur ve orada, tarayıcının dışa aktarmayacağı bir anahtarla mühürlenir; RXN’in sunucusu onu asla görmez.',
              'Hesap menüsündeki **Alım satımı kapat**, onu Hyperliquid’de anında değiştirir.',
              'Windows uygulamasında mühürlü anahtar Windows Kimlik Bilgileri Yöneticisi’nde, onu açan anahtar ise uygulamanın kendi deposunda saklanır: biri öteki olmadan hiçbir şeyi açmaz.',
            ],
          },
        ],
      },
      { h2: 'RXN neler yapabilir, neler yapamaz', id: 'can' },
      { p: 'Çekimleri, yatırmaları ve köprüleri her seferinde kendi cüzdanınız imzalar.' },
      {
        more: 'Yapabilir ve asla yapamaz, satır satır',
        body: [
          {
            table: {
              head: ['RXN yapabilir', 'RXN asla yapamaz'],
              rows: [
                ['İstediğiniz emirleri vermek, değiştirmek ve iptal etmek', 'Paranızı çekmek veya aktarmak'],
                ['Guard’ı likidasyondan önce yerinde tutmak', 'Paranızı veya cüzdanınızın anahtarını tutmak'],
                ['Hyperliquid’den okuyarak hesabınızı göstermek', 'Anahtarı kapattıktan veya süresi bittikten sonra yeni emir vermek'],
                ['Hyperliquid emirlerinde ücretini onayladığınız üst sınıra kadar almak', 'Bir Hyperliquid emrinde bu üst sınırdan fazlasını almak'],
              ],
            },
          },
          { p: 'RXN, bir köprünün her adımını cüzdanınız görmeden önce kontrol eder. [RXN neyi kontrol eder](/docs/account#bridge).' },
        ],
      },
      { h2: 'RXN erişilemezse', id: 'down' },
      { p: 'Pozisyonlarınız, emirleriniz ve Guard stop’larınız Hyperliquid’dedir: app.hyperliquid.xyz adresinde görüp kapatın.' },
      {
        more: 'Ne durur, ne kalır',
        body: [{ p: 'rxn.gg yanıt vermeyi bırakırsa pozisyonlarınız, emirleriniz, TWAP’larınız ve Guard stop’larınız yerinde kalır; aynı cüzdanla app.hyperliquid.xyz adresini açın. Bir Guard stop’u olduğu yerde kalır, ancak RXN geri gelene kadar marjininizle birlikte kaymaz.' }],
      },
      { h2: 'Botlar ve ajanlar', id: 'automation' },
      { p: 'Bir bot veya ajan yalnızca imzaladığınız bir yetki içinde, asla para çekemeyen bir anahtarla işlem yapar.' },
      {
        more: 'Sizi ne korur',
        body: [{ p: 'Yetki, ne kadar kaybedebileceğini, nerede, hangi kaldıraçla ve ne zamana kadar işlem yapacağını sınırlar; RXN’in motoru bunun dışındaki her emri reddeder. Bir çıkış yolu asla engellenmez ve anahtarı kapatmak onu anında durdurur. [Yetki](/docs/automation#mandate).' }],
      },
      { h2: 'Riskler', id: 'risks' },
      { p: 'Kaldıraç, likidasyon, açılıştaki fiyat boşlukları, haberler, kayma ve fonlama size para kaybettirebilir.' },
      { note: 'Kaybetmeyi göze alabileceğiniz parayla işlem yapın. Geçmiş sonuçlar — sizin veya bir ajanın — vaat değildir.', tone: 'warn' },
      {
        more: 'Her risk sade dille',
        body: [
          {
            table: {
              head: ['Risk', 'Ne demek'],
              rows: [
                ['Kaldıraç', '{exLeverage} kaldıraçta aleyhinize {exMove} oranında bir hareket, marjininizin tamamıdır. {consentAbove} üstünde emir paneli anladığınızı onaylamanızı ister.'],
                ['Likidasyon', 'Marjin bakım seviyesine düşerse Hyperliquid pozisyonu kapatır ve marjin kaybedilir. Çapraz marjinde bir zarar tüm hesabınızı etkileyebilir.'],
                ['Fiyat boşlukları', 'Hisseler, borsaları kapalıyken Hyperliquid’de işlem görmeye devam eder; açılışta veya hızlı bir piyasada fiyat bir stop’un veya Guard’ın ötesine sıçrayabilir.'],
                ['Olaylar', 'Bilançolar, enflasyon verileri ve Fed kararları fiyatları saniyeler içinde hareket ettirir. Takvim sizi uyarır; tahmin yapmaz.'],
                ['Kayma', 'Bir piyasa emri defterdeki fiyatlardan gerçekleşir; sığ bir defterde ortalama fiyat ekrandakinden kötü olabilir.'],
                ['Fonlama', 'Pozisyon tutmak her saat fonlama ödetir veya kazandırır; aleyhinize olduğunda birikir.'],
                ['HIP-3 platformları', 'Başka ekiplerin kurduğu piyasaların kendi fiyat kaynakları, teminatları ve kuralları vardır; bir platform bir piyasayı durdurabilir veya değiştirebilir.'],
                ['Altyapılar', 'Paranız Hyperliquid’dedir; yatırma ve köprüler Relay, Arbitrum ve diğer zincirlerden, tahminler AGG ve onun platformlarından geçer. Oradaki bir arıza, RXN’in ortadan kaldıramayacağı bir risktir.'],
              ],
            },
          },
          { p: 'Tam risk açıklaması [rxn.gg/risk](/risk) adresinde; kullanım koşulları, gizlilik politikası ve diğer tüm yasal sayfalar [rxn.gg/legal](/legal) adresinde.' },
        ],
      },
      { h2: 'Yatırım tavsiyesi değildir', id: 'advice' },
      { p: 'RXN bir yazılımdır. rxn.gg’deki hiçbir şey yatırım tavsiyesi veya kâr vaadi değildir: her işleme siz karar verirsiniz.' },
      {
        more: 'Bu neyi kapsar ve yaptırımlar',
        body: [{ p: 'Belgeler, takvimin kaldıraç önerisi, Tahminler’deki bir olasılık, bir ajanın pasaportu, bir blog yazısı — hiçbiri tavsiye değildir. RXN, adına işlem yapacağı adresleri önce OFAC yaptırım listesine karşı kontrol eder; yaşadığınız yerin kurallarına uymak sizin sorumluluğunuzdadır.' }],
      },
    ],
  },

  partners: {
    title: 'Ortaklar için',
    description: 'RXN nasıl kazanır — Hyperliquid’de builder ücretleri, algoritmalar, tahminler ve köprüler — ortaklarla ne paylaşılır, bağlantı ve widget’larla nasıl bağlanılır.',
    lead: 'RXN nasıl kazanır, neyi paylaşır, ne canlı ve bir ortak nasıl bağlanır — kontrol edebileceğiniz rakamlarla.',
    blocks: [
      {
        steps: [
          { title: 'RXN’in nasıl kazandığını görün', text: 'İnsanların onun üzerinden yaptıklarından ücret alır, tuttuklarından asla.' },
          { title: 'Kendiniz kontrol edin', text: 'Her gerçekleşme ve ücret Hyperliquid’de ve DefiLlama’da herkese açık.' },
          { title: 'Bağlanın', text: 'Bağlantılar, referanslar ve ajanlar: trader getirmenin üç yolu.' },
        ],
      },
      {
        flow: [
          { title: 'RXN’de bir işlem', text: 'Hyperliquid’de bir emir; ücreti imzadan önce gösterilir.' },
          { title: 'RXN’in builder ücreti', text: 'Zincirde, RXN’in herkese açık adresine {feeStd}.' },
          { title: 'Paylaşılan', text: 'Trader’ı getirene {partnerShare}, ajan kazansa da kaybetse de geliştiricisine {creatorShare}.' },
        ],
        caption: 'RXN yatırmalardan hiçbir şey almaz ve kullanıcılarına karşı asla işlem yapmaz.',
      },
      { h2: 'RXN nasıl kazanır', id: 'model' },
      { p: 'Hyperliquid emirlerinde builder ücreti; köprü, takas ve AGG alımlarında uygulama ücreti — hepsi imzadan önce görünür.' },
      {
        more: 'Her kaynak ve oran',
        body: [
          { p: 'RXN, insanların onun üzerinden yaptıklarından ücret kazanır; tuttuklarından hiçbir şey kazanmaz. Her ücret kodda veya kurulumda belirlenir; Hyperliquid emirlerindeki ücretler RXN’in herkese açık builder adresine gider, köprü ve takas ücretleri Relay uygulama ücretleri, AGG ücretleri ise AGG uygulama ücretleridir.' },
          {
            table: {
              head: ['Kaynak', 'Oran', 'Nasıl ödenir'],
              rows: [
                ['Vadeli ve HIP-3 emirleri', '{feeStd}; büyüme modundaki piyasalarda {feeGrowth}; kendi sadece maker emirlerinizde 0', 'Hyperliquid’in builder ücreti, RXN’in builder adresine'],
                ['Algoritmalar (Takip, Kademeli)', 'Sadece maker gerçekleşmelerde {feeAlgo}', 'Builder ücreti'],
                ['HIP-4 tahminleri', 'Alımlarda {hip4BuyFee}, likidite alabilecek satışlarda {hip4SaleFee}', 'Builder ücreti'],
                ['AGG tahminleri', 'Alımlarda {aggFee}', 'AGG’nin uygulama ücreti'],
                ['Köprü ve takas', 'Köprüde {bridgeBridge}, takasta {bridgeSwap}; yatırmalar 0', 'Relay’in uygulama ücreti'],
              ],
            },
          },
          { p: 'Paylaşılanlar: her trader’ı getirene {partnerMonths} ay boyunca RXN ücretinin **{partnerShare}** kadarı (elçiler için, RXN’in sahibiyle yapılan anlaşmaya göre {ambassadorMax} kadarına kadar) ve bir ajanın çalıştırmalarındaki RXN ücretinin **{creatorShare}** kadarı, ajan kazansa da kaybetse de, geliştiricisine; ikisi de her hafta USDC olarak. RXN yatırmalardan hiçbir şey almaz ve kullanıcılarına karşı işlem yapmaz.' },
          { p: 'Bir referans verenin payı yalnızca yeni trader’ları sayar — katılmadan önce RXN’de işlem yapmış bir cüzdan pay getirmez — ve yalnızca Hyperliquid’in RXN ücretlerine dair, UTC 12:10 civarında kapanan günlük dosyasındaki ücretleri.' },
        ],
      },
      { h2: 'Ne canlı', id: 'products' },
      { p: 'Her özellik ve durumu — canlı, erken erişimde, demo işlemde, geliştiriliyor veya planlandı — [ürün haritasında](/docs/map).' },
      { note: '{docsDate} itibarıyla rxn.gg için yazıldı; her bölüm, içinde derlendiği sitenin anahtarlarını okur.', tone: 'info' },
      { h2: 'Kanallar', id: 'channels' },
      { p: 'X, veri blogu, {languages} dilde arama, referanslar ve ajan geliştiricileri, paylaşılan sonuç kartları.' },
      {
        more: 'Her kanal',
        body: [
          {
            ul: [
              '**X** — @rxn_gg: RXN’in ne geliştirdiği, elinde ne olduğu ve neyin geleceği; her gönderi elle yazılıp elle yayımlanır.',
              '**Telegram** — haberler için [@rxn_gg](https://t.me/rxn_gg) kanalı; sorular ve sohbet için [@rxn_gg_chat](https://t.me/rxn_gg_chat) grubu.',
              '**Blog** — [rxn.gg/news](/news): her rakamı kodun kontrol ettiği ve her yazıyı bir insanın onayladığı veri hikâyeleri.',
              '**Arama** — her piyasa ve bölüm kendi sayfası, yapılandırılmış verisi ve site haritasıyla, {languages} dilde.',
              '**Referanslar ve ajan geliştiricileri** — getirdikleri işlem hacmi için USDC ile ödeme alan kişiler.',
              '**Paylaşılan sonuç kartları**, web uygulaması ve her biri yayınlandıkça Telegram botu ile ortak widget’ları.',
            ],
          },
        ],
      },
      { h2: 'X’te çekiliş', id: 'giveaway' },
      { p: 'Ayda bir `rxn.gg/giveaway` adresinde: X’te @RXN_GG hesabını takip edin, çekiliş gönderisini yeniden gönderin ve @RXN_GG hesabından bahsedin. Günde bir katılım, ücretsiz, işlem gerekmez.' },
      { note: 'Çekiliş bu sitede henüz açık değil.', tone: 'off', when: '!giveaway' },
      {
        more: 'Nasıl çalışır',
        body: [
          {
            ul: [
              '**Katılımlar** — RXN, X’ten otomatik olarak hiçbir şey okumaz ve X’te yapılan hiçbir şey için puan ya da XP vermez. Kullanıcı adları gönderinin yeniden gönderimlerinden ve yanıtlarından elle aktarılır. Her hesabın günde bir katılımı olur; başka bir gün yeniden katılmak bir katılım daha demektir.',
              '**Tohum** — çekiliş açılmadan önce RXN gizli bir tohum oluşturur ve onun SHA-256 hash’ini, kuranın okuyacağı beacon ile birlikte sayfada yayımlar: liste dondurulduktan sonra çıkan bir drand (League of Entropy) turu.',
              '**Dondurma** — son günden 12 saat sonra katılım listesi dondurulur: o andan itibaren hiçbir katılım girmez ya da çıkmaz ve listenin tamamı hash’iyle birlikte yayımlanır. 12 saat sonra drand belirlenen turu yayımlar; RXN dahil kimsenin önceden bilmediği rastgele bir sayı.',
              '**Kura** — “seed:beacon:listHash:k” ifadesinin SHA-256’sı, daha önce çekilmemiş hesapların katılımları arasından k. sırayı seçer. Tohum kurada açıklanır; formül ve Python ile kısa bir kontrol sayfadadır: listesi olan herkes aynı kazananı bulur.',
              '**Tutanak** — her adım (açılış, bir günün katılımları, geri alınan bir liste, nedeniyle birlikte elenen bir hesap, dondurma, kura) sayfada bir kayıttır ve her kayıt bir öncekinin hash’ini taşır.',
              '**Kazanan** — @RXN_GG tarafından duyurulur ve kendisinden X’te bir yanıtla cüzdan adresi istenir. RXN asla kurtarma ifadesi, anahtar veya ödeme istemez.',
              '**Kuradan sonra eleme** — Kuradan sonra bir kazanan yalnızca herkesin X’te doğrulayabileceği nedenlerle elenir: 7 gün yanıt vermemek, ödülü reddetmek ya da çekilişin geçerli olmadığı bir yerde yaşadığını kendisinin söylemesi; sıra, kurada çekilen bir sonrakine geçer. Son iki durumda kazananın çekiliş açıldıktan sonra yazdığı gönderinin bağlantısı, sayfada devredilen sıranın yanında verilir.',
            ],
          },
          { p: 'RXN’in sunulmadığı yerlerde geçerli değildir ([Kısıtlı Yargı Bölgeleri](/restricted)). 18 yaş ve üzeri, kişi başına bir hesap; RXN ekibi kazanamaz. Ödül belirlendiğinde sayfada belirtilir. X’in sponsorluğunda değildir, X tarafından onaylanmaz veya yönetilmez.' },
        ],
      },
      { h2: 'İçerik üreticisi programı', id: 'creators' },
      { p: '`rxn.gg/creators` adresinde: bir içerik üreticisi, bağlantısıyla katılıp 2 farklı günde işlem yapan her trader için ödeme alır, asla bir gönderi için değil.' },
      { note: 'İçerik üreticisi programı bu sitede henüz açık değil.', tone: 'off', when: '!creatorProgram' },
      {
        more: 'Nasıl çalışır',
        when: 'creatorProgram',
        body: [
          {
            ul: [
              '**Başvuru** — `rxn.gg/referrals` adresindeki ortak panelinde, ortak bağlantınızın cüzdanıyla: ana kanalınız, yaşadığınız ülke ve bir iletişim bilgisi, metin olarak imzalanır (işlem yok). RXN orada yanıt verir.',
              '**Ne sayılır** — siz kabul edildikten sonra bağlantınızla katılan ve RXN üzerinden 2 farklı UTC gününde işlem yapan bir trader. Kendi işlemleriniz asla sayılmaz; ortaklık programının kurallarının geri aldığı bir katılım da sayılmaz.',
              '**Ne alırsınız** — sayılan her trader için USDC olarak sabit bir tutar; sözleşmenizde yazılıdır ve ayda bir elle ödenir. Bu, her ortak bağlantısının taşıdığı ortak payına ek olarak gelir. Asla bir gönderi, izlenme ya da beğeni için değil.',
              '**Kurallar** — X’te bağlantınızı içeren bir gönderi X’in Paid Partnership etiketini taşır ve X’te program, Avrupa Birliği veya Avustralya’daki içerik üreticilerine açık değildir. TikTok ve YouTube Shorts: yalnızca kendi videolarınız. Kâr vaadi yok.',
            ],
          },
        ],
      },
      { h2: 'Modelin riskleri', id: 'model-risks' },
      { p: 'RXN’in geliri kendisinin belirlemediği kurallara dayanır ve hacim piyasalarla değişir. RXN öngörü yayımlamaz.' },
      {
        more: 'Hangi kurallar',
        body: [{ p: 'Hyperliquid’in builder ücreti ve onun {builderMin} kuralı, Relay’in ve AGG’nin uygulama ücretleri ve HIP-3 platformlarının listelemeyi seçtiği piyasalar. Vadeli işlemler ve tahmin piyasalarıyla ilgili kurallar ülkeden ülkeye farklıdır ve değişebilir.' }],
      },
      { h2: 'Kontrol edebileceğiniz rakamlar', id: 'numbers' },
      { p: 'RXN’in builder adresinden geçen her gerçekleşme ve ücret, Hyperliquid’in açık dosyalarında ve DefiLlama’da.' },
      {
        more: 'Başka neler herkese açık',
        body: [
          { code: '{builderAddress}' },
          { p: 'RXN burada kullanıcı sayısı veya öngörü yayımlamaz. Herkes her gerçekleşmeyi ve ücreti Hyperliquid’in herkese açık builder dosyalarında ve explorer’ında ve DefiLlama’nın Hyperliquid indeksleyicisinde doğrulayabilir; rxn.gg’deki puanları ve liderlik tablolarını, her ajanın gerçekleşmelerden çıkan pasaportunu da.', when: 'season' },
          { p: 'RXN burada kullanıcı sayısı veya öngörü yayımlamaz. Herkes her gerçekleşmeyi ve ücreti Hyperliquid’in herkese açık builder dosyalarında ve explorer’ında ve DefiLlama’nın Hyperliquid indeksleyicisinde doğrulayabilir, her ajanın gerçekleşmelerden çıkan pasaportunu da.', when: '!season' },
        ],
      },
      { h2: 'Entegrasyon', id: 'integrate' },
      { p: 'Bir piyasayı açan veya emir panelini dolduran bağlantılar, referans için ortak bağlantıları ve ajanlar için MCP.' },
      {
        more: 'Bağlantılar, atıf ve ajanlar',
        body: [
          {
            ul: [
              '**Bağlantılar** — `rxn.gg/trade?market=BTC` bir piyasayı açar; `rxn.gg/trade?market=xyz:TSLA` bir HIP-3 piyasasını. `?market=BTC&side=long&margin=50&lev=5` gibi bir bot bağlantısı emir panelini doldurur ve hiçbir emir vermez. [Bağlantılar](/docs/developers#links).',
              '**Atıf** — `?ref=<word>` bir ziyaretin nereden geldiğini işaretler (bir yer, asla bir kişi değil); referans kredisi yalnızca `rxn.gg/r/<word>` ortak bağlantısıyla gelir, bu yüzden trader’ları önce oraya gönderin.',
              '**Ajanlar** — RXN’in MCP sunucusu, erken erişimde (paketi henüz yayınlanmadı; erkenden denemek için [Destek](/support) üzerinden yazın): {mcpTools} okuma aracı ve imzaladığınız bir yetkiyle işlem. [MCP sunucusu](/docs/developers#mcp).',
              '**Ajan geliştiricileri** — bir ajan yayınlayın; ajan kazansa da kaybetse de çalıştırmalarındaki RXN ücretinin {creatorShare} kadarını alın. [Ajan geliştirin](/docs/build).',
            ],
          },
        ],
      },
      { h2: 'Widget’lar', id: 'widgets' },
      { p: 'Kendi sitenizde canlı bir piyasa, bir piyasa tarayıcısı veya bir işlem düğmesi; her biri ortak kodunuzla RXN’e yönlendirir.' },
      { note: 'Widget’lar rxn.gg’de henüz açık değil: açıldığında oluşturucu panelde görünecek.', tone: 'off', when: '!embed' },
      {
        more: 'Widget’lar, kodunuz ve gösterdikleri',
        body: [
          {
            ul: [
              '**Beş widget** — “RXN’de işlem yap” düğmesi, fiyat, fonlama, açık pozisyon ve hacimli piyasa kartı, bir sınıfın mini tarayıcısı, haftanın HIP-3 olayları ve RXN Hafta Sonu Endeksi; koyu, açık ya da ziyaretçinin cihazına göre, {languages} dilde.',
              '**Kodunuz** — onları [rxn.gg/referrals](/referrals) adresindeki panelinizde oluşturun: her tıklama ortak bağlantınızdan geçer ve widget’tan gelen ziyaretler kaynaklarınızda “Widget” olarak görünür.',
              '**Tek satır** — bir web sitesi için çerçeve (`<iframe>`), düz bir bağlantı ya da çerçeveye izin vermeyen yerler için HTML veya Markdown rozeti kopyalayın.',
              '**Yalnızca okuma** — widget, Hyperliquid’in herkese açık verisini okunduğu saatle gösterir; betik çalıştırmaz, cüzdan ya da anahtar tutmaz. Her düğme RXN’i yeni sekmede açar; emri orada inceler ve kendiniz imzalarsınız.',
            ],
          },
          { p: '**Arena** — altıncı widget: bu sezon ajan arenasının liderleri ve tüm tabloya giden yol.', when: 'arena' },
          { p: '**Tahmin etkinlikleri** — bir etkinliğin olasılığı, son haftası küçük bir çizgi olarak ve kodunuzla “RXN’de işlem yap”; satır, etkinlik sayfasındaki “Yerleştir” ile kopyalanır.', when: 'predictEmbed' },
          { p: '**Tahmin etkinlikleri** — bir etkinliğin olasılığı, son haftası küçük bir çizgi olarak ve kodunuzla “RXN’de işlem yap”; satır, etkinlik sayfasındaki “Yerleştir” ile kopyalanır. rxn.gg’de henüz açılmadı.', when: '!predictEmbed' },
        ],
      },
      { h2: 'Platform sayfaları', id: 'dex-pages' },
      { p: 'Her HIP-3 platformu için bir sayfa: piyasaları, hacmi, açık pozisyonu, büyüme modu, oracle, saatleri ve en yeni listelemeleri.' },
      { note: 'Platform sayfaları rxn.gg’de henüz açılmadı.', tone: 'off', when: '!dex' },
      {
        more: 'Her sayfa neyi gösterir',
        body: [
          {
            ul: [
              '**Adres** — `rxn.gg/dex/<name>`, platformun Hyperliquid’in yazdığı kısa adı (`rxn.gg/dex/xyz`). İşlem gören hiçbir piyasası olmayan platformun sayfası yoktur.',
              '**Piyasalar** — en hareketli on piyasa önce, kalanı Tümü altında tek dokunuşla; her biri fiyatı, 24 saatlik değişimi, hacmi, fonlaması ve açık pozisyonuyla, ücreti platformdaki çoğu piyasadan farklıysa bir işaretle (büyüme modu ya da standart) ve terminale giden kendi İşlem yap düğmesiyle.',
              '**En yeni listelemeler** — platformun kendi numaralandırmasına göre en yeni dört piyasası, her birinin Hyperliquid’deki ilk günlük mumunun günüyle; son 30 günde ilk kez işlem görenler Yeni olarak işaretlenir.',
              '**Saatler** — Hyperliquid’in defterleri 7/24 çalışır; bir ABD hissesini izleyen piyasalar için borsasının şu an açık olup olmadığı.',
              '**Platform hakkında** — dağıtıcısı, oracle’ı güncelleyen ve ücret alıcısı, Hyperliquid’in platform listesinin verdiği şekliyle. Platform ayrı bir güncelleyici belirlemediyse Hyperliquid güncelleyen olarak dağıtıcıyı sayar.',
              '**Platform ekibi için** — piyasalarının hazır widget’ları ve bir ortak bağlantısı; yalnızca rxn.gg’de açık olanlar. Bir platformla ortak kampanya ayrıca kararlaştırılır.',
            ],
          },
        ],
      },
      { h2: 'İletişim', id: 'contact' },
      { p: 'RXN’e [Destek](/support) üzerinden yazın; tüm resmi hesaplar orada. Ortaklıklar yalnızca RXN’in sahibi tarafından kararlaştırılır.' },
    ],
  },

  faq: {
    title: 'SSS ve sözlük',
    description: 'RXN hakkında kısa yanıtlar — saklama, anahtar, ücretler, hafta sonları, Guard, tahminler, ajanlar, botlar, puanlar — ve vadeli işlemlerin her terimi sade dille.',
    lead: 'En çok sorulanlara kısa yanıtlar, RXN’de henüz olmayanlar ve vadeli işlemlerin terimleri sade bir dille.',
    blocks: [
      { h2: 'Sorular', id: 'questions' },
      {
        faq: [
          { q: 'RXN paramı tutuyor mu?', a: ['Hayır. Paranız cüzdanınıza bağlı kendi Hyperliquid hesabınızdadır. RXN onu asla almaz ve hareket ettiremez. [Paranız nerede](/docs#money).'] },
          { q: 'RXN anahtarı fonlarımı çekebilir mi?', a: ['Hayır. Hyperliquid, anahtarın imzaladığı her çekim veya aktarımı reddeder. Anahtar yalnızca {keyDays} gün boyunca emir verebilir, değiştirebilir, iptal edebilir ve kaldıraç ayarlayabilir; onu istediğiniz an kapatabilirsiniz.'] },
          { q: 'Bakmak için cüzdan gerekir mi?', a: ['Hayır. Her piyasa, grafik ve defter cüzdansız canlıdır; Demo işlemde canlı fiyatlarda {practiceBalance} demo parayla işlem yapabilirsiniz.'] },
          { q: 'Bir işlem ne kadara mal olur?', a: ['RXN: likidite alabilecek emirde {feeStd}, kendi sadece maker emrinizde 0. Hyperliquid: ilk seviyesinde taker {hlTaker}, maker {hlMaker}. {exSize} büyüklüğünde bir piyasa emrinin maliyeti yaklaşık {exTakerTotal}. [Ücretler](/docs/fees).'] },
          { q: 'Pazar günü hisse işlemi yapabilir miyim?', a: ['Evet. ABD hisseleri ve endeksleri için HIP-3 piyasaları, New York borsası kapalıyken de Hyperliquid’de 7/24 işlem görür. Açılışta fiyat bir stop’un ötesine sıçrayabilir. [Saatler ve hafta sonları](/docs/trading#hours).'] },
          { q: 'Guard nedir?', a: ['RXN’in Hyperliquid’de pozisyonun tamamı için, likidasyon fiyatınıza giden yolun {guardWay} noktasına koyduğu otomatik bir stop. Varsayılan olarak açıktır ve pozisyonu likidasyondan önce kapatır. Hızlı bir piyasada kesin koruma sağlamaz. [Guard](/docs/trading#guard).'] },
          { q: 'Ne kadar kaldıraç kullanabilirim?', a: ['Hyperliquid’in her piyasa için belirlediği üst sınıra kadar. {consentAbove} üstünde emir paneli bir kez onay ister.'] },
          { q: 'Nasıl para yatırır ve çekerim?', a: ['Relay üzerinden herhangi bir zincirden veya resmi yoldan Arbitrum’dan yatırın; RXN yatırmadan ücret almaz. Relay üzerinden herhangi bir zincire ya da Hyperliquid’in {hlWithdrawFee} ücretiyle Arbitrum’a çekin. [Hesap ve para](/docs/account).'] },
          { q: 'rxn.gg erişilemezse ne olur?', a: ['Pozisyonlarınız ve emirleriniz Hyperliquid’de kalır; onları aynı cüzdanla app.hyperliquid.xyz adresinde yönetin.'] },
          { q: 'Tahminler nasıl öder?', a: ['Bir pay, tarafı kazanırsa $1, kaybederse hiçbir şey ödemez; sona ermeden önce satabilirsiniz. [Tahminler](/docs/predictions).'] },
          { q: 'Bir yapay zekâ ajanı benim için işlem yapabilir mi?', a: ['Evet; imzaladığınız bir bütçe ve bitiş tarihi içinde, para çekemeyen bir anahtarla. [Ajanlar](/docs/agents).'] },
          { q: 'RXN’de bot veya kopya işlem var mı?', a: ['Evet: bir grid botu, DCA ve Trend, onları bilgisayarınızdan çalıştıran bir otopilot ve kendi yetkinizle kopya işlem — her biri Demo işlemde de çalışır. Hangilerinin bu sitede gerçek parayla işlem yaptığını [ürün haritası](/docs/map) söyler. [Ajanı takip et](/docs/agents#copy). [Otomasyon ve botlar](/docs/automation).'] },
          { q: 'Puanların parasal değeri var mı? Token var mı?', a: ['Puanların nakit değeri yoktur ve kurallar değişebilir. RXN token veya puan takası vaat etmez.'] },
          { q: 'RXN bir aracı kurum mu, borsa mı?', a: ['İkisi de değil. RXN, kendi blokzincirinde çalışan bir borsa olan Hyperliquid’in önünde duran bir yazılımdır. RXN işlemlerin karşı tarafına geçmez ve fiyat belirlemez.'] },
          { q: 'Kullanım koşulları ve risk açıklaması nerede?', a: ['[rxn.gg/legal](/legal) adresinde: kullanım koşulları, gizlilik politikası ve diğerleri; tam risk açıklaması [rxn.gg/risk](/risk) adresinde.'] },
          { q: 'Hangi cüzdanlar çalışır?', a: ['Tarayıcınızdaki EVM cüzdanları — Rabby, MetaMask, Coinbase Wallet ve diğerleri. Telefonda rxn.gg’yi cüzdan uygulamanızın tarayıcısında açın.'] },
        ],
      },
      { scheme: 'key', labels: ['RXN anahtarı şunları yapabilir', 'Emir vermek, değiştirmek, iptal etmek', 'Asla yapamaz', 'Paranızı çekmek veya aktarmak'], caption: 'Anahtarın imzaladığı her çekimi veya aktarımı Hyperliquid’in kendisi reddeder.' },
      { h2: 'Henüz yok', id: 'not-yet' },
      { p: 'Geliştirilen veya planlanan her şey, durumuyla birlikte [ürün haritasında](/docs/map). Token yok ve vaat edilmiyor.' },
      { h2: 'Sözlük', id: 'glossary' },
      { p: 'Vadeli işlemlerin her terimi sade bir dille, bazdan TWAP’a.' },
      {
        more: 'Sözlüğü açın',
        body: [
          {
            terms: [
              { term: 'Sürekli vadeli işlem (perp)', def: 'Vade tarihi olmayan, bir varlığın fiyatı üzerine bir sözleşme: kaldıraçla long veya short açarsınız ve fonlama fiyatını varlığınkine yakın tutar.' },
              { term: 'Long / Short', def: 'Long, fiyat yükseldiğinde kazanır; short, fiyat düştüğünde kazanır.' },
              { term: 'Marjin', def: 'Bir pozisyon için ortaya koyduğunuz para. İzole bir pozisyonda kaybedebileceğiniz tutar budur.' },
              { term: 'Kaldıraç', def: 'Pozisyon büyüklüğünün marjine oranı. {exLeverage} kaldıraçta {exMargin} marjin, {exSize} büyüklüğünde bir pozisyon taşır.' },
              { term: 'İzole / Çapraz', def: 'İzole yalnızca pozisyonun kendi marjinini riske atar; çapraz tüm hesabı kullanır.' },
              { term: 'Likidasyon', def: 'Hyperliquid’in, marjini bakım seviyesine düşen bir pozisyonu kapatması; marjin kaybedilir.' },
              { term: 'Bakım marjini', def: 'Bir pozisyonun koruması gereken en düşük marjin: piyasanın en yüksek kaldıracındaki başlangıç marjininin yarısı.' },
              { term: 'İşaret fiyatı', def: 'Hyperliquid’in PnL ve likidasyon için kullandığı fiyat; tek bir işlem onu oynatamasın diye birkaç kaynaktan oluşturulur.' },
              { term: 'Fonlama', def: 'Long’lar ve short’lar arasında, vadeliyi varlığın fiyatına yakın tutan saatlik ödeme.' },
              { term: 'Açık pozisyon (OI)', def: 'Bir piyasadaki açık pozisyonların toplam büyüklüğü.' },
              { term: 'Emir defteri', def: 'Her fiyatta bekleyen tüm alış ve satış emirleri.' },
              { term: 'Maker / Taker', def: 'Maker’ın emri defterde bekler; taker’ın emri ona karşı hemen gerçekleşir. Taker’lar genellikle daha fazla öder.' },
              { term: 'Sadece maker (Post-only)', def: 'Yalnızca defterde bekleyen ve asla likidite almayan limit emir. Kendi verdiğiniz böyle bir emir RXN’e hiçbir şey ödemez.' },
              { term: 'Kayma', def: 'Gördüğünüz fiyat ile elde ettiğiniz ortalama fiyat arasındaki fark.' },
              { term: 'TP / SL', def: 'Kâr Al ve Zarar Durdur: bir pozisyonu belirlediğiniz kâr veya zarar seviyesinde kapatan emirler.' },
              { term: 'Guard', def: 'RXN’in likidasyondan önceki otomatik stop’u; likidasyon fiyatına giden yolun {guardWay} noktasında durur.' },
              { term: 'Builder ücreti', def: 'Hyperliquid’in, RXN gibi bir ön yüzün gönderdiği emirlerde onayladığınız bir üst sınıra kadar ücret almasını sağlayan yöntemi.' },
              { term: 'Ajan anahtarı', def: 'Bir cüzdanın, kendi adına işlem yapması için Hyperliquid’de onayladığı anahtar. Asla para çekemez.' },
              { term: 'HIP-3', def: 'Başka ekiplerin Hyperliquid’de kurduğu piyasalar — hisseler, endeksler, emtialar, döviz.' },
              { term: 'Büyüme modu', def: 'Hyperliquid’in bir piyasadaki ücretini düşürdüğü HIP-3 ayarı; RXN orada {feeGrowth} alır.' },
              { term: 'HIP-4', def: 'Hyperliquid’in sonuç (tahmin) piyasaları.' },
              { term: 'Platform', def: 'Bir HIP-3 piyasasını kuran ekip ya da bir tahminin sonuçlandığı yer.' },
              { term: 'Birleşik hesap', def: 'Her token için tek bir spot bakiyesi olan ve USDC’si vadeli işlemlerin marjini olan Hyperliquid hesabı.' },
              { term: 'Relay', def: 'RXN’in yatırma, çekme, köprü ve takas için kullandığı zincirler arası hizmet.' },
              { term: 'AGG', def: 'Bir tahmin emrini Polymarket ve diğer platformlara yönlendiren hizmet; RXN onların olaylarını tek sekmede gösterir.' },
              { term: 'MCP', def: 'Model Context Protocol: Claude gibi bir yapay zekâ asistanının RXN’in araçlarını kullanma yolu.' },
              { term: 'Yetki (mandate)', def: 'Bir ajan veya bot için imzaladığınız şey: kaybedebileceği en fazla tutar, piyasalar, kaldıraç, bitiş tarihi.' },
              { term: 'Otopilot', def: 'Botlarınızı yetkileri içinde çalıştıran RXN: önce bilgisayarınızda, sonra bir sunucuda.' },
              { term: 'Kopya işlem', def: 'Bir liderin işlemlerini kendi hesabınızda, kendi sınırlarınız içinde tekrarlamak.' },
              { term: 'Baz', def: 'Bir vadelinin fiyatı ile aynı varlığın spot fiyatı arasındaki fark.' },
              { term: 'TWAP', def: 'Zaman ağırlıklı ortalama fiyat: zamana yayılmış dilimlere bölünmüş tek bir emir.' },
              { term: 'Demo işlem', def: 'Canlı fiyatlarda demo parayla işlem.' },
            ],
          },
        ],
      },
    ],
  },
};

export default docs;
