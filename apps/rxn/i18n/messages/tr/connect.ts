import type { Messages } from '../index.ts';

/** rxn.gg/agents/connect: kendi ajanınızı bağlayın. Ajan anahtarı, limitler, onayla, iptal et — sözlükteki kelimelerle. */
const connect = {
  metaTitle: 'Kendi ajanınızı Hyperliquid’e bağlayın | RXN',
  metaDescription: 'Kendi yapay zekâ ajanınızı Hyperliquid hesabınıza bağlayın. Anahtarı bilgisayarınızda kalır ve asla para çekemez; kaybedebileceği en fazla tutarı, piyasaları, kaldıracı ve süreyi siz belirlersiniz, ajanın programı bunlara uyar. Anahtarını istediğiniz zaman Hyperliquid’de kaldırın.',
  eyebrow: 'Ajanlar',
  title: 'Ajanınızı bağlayın',
  sub: 'Ajanınız Hyperliquid hesabınızda işlem yapar; programı imzaladığınız limitlere uyar. Anahtarı bilgisayarınızda kalır ve asla para çekemez.',

  agent: {
    title: 'Ajanınız',
    lead: 'Ajanınız anahtarını kendi bilgisayarında oluşturur ve bu sayfaya bir bağlantı yazdırır. Buraya yalnızca anahtarın adresi gelir.',
    label: 'Ajan anahtarının adresi',
    placeholder: 'Ajanınızın yazdırdığı 0x…',
    use: 'Bu adresi kullan',
    change: 'Değiştir',
    empty: 'Ajanınızın yazdırdığı adresi yapıştırın.',
    key: 'Bu bir özel anahtar — asla hiçbir yere yapıştırmayın. Buraya yalnızca adres girer: 0x ve 40 karakter. Ajanınız için yeni bir anahtar oluşturun.',
    keyInLink: 'Bu bağlantıda bir özel anahtar vardı. O anahtarı açığa çıkmış sayın: ajanınız için yeni bir anahtar oluşturun.',
    bad: 'Bu bir adres değil: 0x ve 40 karakter olmalı.',
    self: 'Bu, cüzdanınızın kendi adresi. Ajanınızın kendine ait bir anahtarı olmalı.',
    check: 'Son {n} karakteri terminalinizin yazdırdığıyla karşılaştırın:',
    mine: 'Bu anahtarı kendi bilgisayarımda kendim oluşturdum',
    warn: 'Limitlere ajanın programı uyar, Hyperliquid değil. Onayladığınız bir anahtarı elinde tutan, bu hesapta onlarsız işlem yapabilir: size gönderilen bir adresi asla onaylamayın.',
    network: 'Bu bağlantı {network} için; bu site {here} üzerinde işlem yapıyor. Bağlantıyı {here} için yeniden oluşturun.',
  },

  wallet: {
    title: 'Cüzdanınız',
    lead: 'Ajanınızın işlem yapacağı Hyperliquid hesabının cüzdanı.',
  },

  approve: {
    title: 'Anahtarı onaylayın',
    lead: 'Hyperliquid’in API sayfasında: adresi yapıştırın, RXN dışında herhangi bir ad verin (örneğin Claude) ve yetkilendirin. Cüzdanınız bir kez imzalar.',
    open: 'Hyperliquid’i aç',
    copy: 'Adresi kopyala',
    copied: 'Kopyalandı',
    waiting: 'Hyperliquid’in listelemesi bekleniyor…',
    check: 'Yeniden kontrol et',
    done: '"{name}" adıyla {until} tarihine kadar onaylandı.',
    doneUnnamed: 'Adsız olarak {until} tarihine kadar onaylandı.',
    doneNoEnd: '"{name}" adıyla onaylandı.',
    slots: 'Hesabınızdaki adlı anahtarlar: {n}/{max}.',
    full: '{max} adlı anahtarın hepsi dolu. Hyperliquid’de bu anahtara, yerini alacağı anahtarın adını verin ya da önce aşağıdan birini kaldırın.',
    rxnName: 'Bu anahtar RXN adıyla onaylanmış: terminalin kendi anahtarının adı. Terminalin anahtarının yerini çoktan aldı ve orada işlemi açmak da bunun yerini alır. Hyperliquid’de başka bir adla yeniden onaylayın.',
  },

  limits: {
    title: 'Limitleri',
    loss: 'En fazla zarar',
    other: 'Diğer',
    lossBad: '{min} ile {max} arası.',
    markets: 'Piyasalar',
    marketsHint: 'En fazla {max}. Hyperliquid’in kendi vadelileri.',
    leverage: 'En yüksek kaldıraç',
    days: 'Süre',
    daysN: '{n, plural, one {# gün} other {# gün}}',
    summary: 'En fazla {loss} zarar — boşluk veya kesintide daha fazla. En çok {held} pozisyon, en fazla {lev}× kaldıraç, {markets}, bitiş: {until}.',
    sign: 'Limitleri imzala',
    busy: 'Cüzdanınız bekleniyor…',
    fine: 'Cüzdanınız yalnızca metin imzalar: hiçbir şey taşınmaz, hiçbir ücret alınmaz.',
    needsApproval: 'Önce anahtarı onaylayın: limitler onayla birlikte sona erer.',
    fromLink: 'Limitler bağlantıdan dolduruldu — imzalamadan önce her birini kontrol edin.',
    refused: 'Burada böyle bir seçenek olmadığı için bağlantıdan alınmadı: {what, select, loss {en fazla zarar} leverage {en yüksek kaldıraç} markets {piyasalar} other {süre}}. Yerine: {value}.',
  },

  errors: {
    DECLINED: 'Cüzdanınızda reddettiniz.',
    ACCOUNT: 'Cüzdanınızda başka bir hesap açık. {account} hesabına geçin.',
    CONTRACT_SIGNER: 'Bu cüzdan bir sözleşme olarak imzalıyor ve ajan bunu kabul etmez. Hesabın kendi cüzdanıyla imzalayın.',
    WALLET: 'Cüzdanınız yanıt vermedi. Yeniden deneyin.',
    RULES: 'Bu limitler imzalanamıyor. Kontrol edip yeniden deneyin.',
    READ: 'Hyperliquid yanıt vermedi. Yeniden deneniyor…',
  },

  done: {
    title: 'Ajanınıza verin',
    lead: 'İmzalandı. Bunu ajanınızın çalıştığı yere yapıştırın: imzayı kontrol eder ve kaydeder.',
    command: 'RXN’in MCP sunucusuyla',
    code: 'Kod',
    copy: 'Kopyala',
    copied: 'Kopyalandı',
    download: '{file} indir',
    file: 'Ya da dosyayı ajanınızın bilgisayarında ~/.rxn/mandate.json konumuna koyun.',
    again: 'Başka limitler imzala',
  },

  list: {
    title: 'Hesabınızdaki anahtarlar',
    lead: 'Bu hesap için işlem yapabilen tüm anahtarlar. Hiçbiri para çekemez.',
    empty: 'Henüz anahtar yok.',
    connectFirst: 'Görmek için cüzdanınızı bağlayın.',
    unnamed: 'Adsız',
    mine: 'Bu ajan',
    rxn: 'Tarayıcıda RXN',
    until: 'bitiş: {date}',
    noEnd: 'bitiş tarihi yok',
    revoke: 'Hyperliquid’de kaldır',
    revokeHow: 'Hyperliquid’in API sayfasında kaldırın — adresi kopyalandı. Cüzdanınız bir kez imzalar; bu liste kendiliğinden güncellenir.',
    rxnOff: 'Terminalden kapatın.',
  },
} satisfies Messages['connect'];

export default connect;
