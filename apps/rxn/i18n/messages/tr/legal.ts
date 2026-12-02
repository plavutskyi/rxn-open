import type { Messages } from '../index.ts';

/** The legal pages' own words. The documents themselves: lib/legal/text/. */
const legal = {
  eyebrow: 'Yasal',
  titles: { legal: 'Yasal', terms: 'Kullanım Koşulları', privacy: 'Gizlilik Politikası', risk: 'Risk Bildirimi', cookies: 'Çerez Politikası', restricted: 'Kısıtlı Yargı Bölgeleri', disclaimer: 'Sorumluluk Reddi', contact: 'İletişim' },
  desc: {
    legal: 'rxn.gg’nin koşulları, verilerinizi nasıl işlediği, onunla işlem yapmanın riskleri ve ekibe nasıl ulaşılacağı.',
    terms: 'Hyperliquid ve diğer platformlar için emanetsiz bir arayüz olan rxn.gg’yi kullanma koşulları. Fonlarınız kendi hesabınızda kalır.',
    privacy: 'rxn.gg’nin neyi topladığı ve neyi toplamadığı: üçüncü taraf analitik yok, çerezsiz ziyaret sayımı, herkese açık cüzdan adresleri.',
    risk: 'Perpetual vadeli işlemler, kaldıraç, tasfiye, fonlama, HIP-3 piyasaları, tahminler, köprüler ve ajanların riskleri.',
    cookies: 'rxn.gg’nin kullandığı az sayıdaki çerez ve tarayıcı depolaması, her birinin amacı ve nasıl temizleneceği.',
    restricted: 'rxn.gg’nin kullanılamayacağı yerler: yaptırım uygulanan bölgeler ve Hyperliquid ile diğer platformların kısıtladığı yargı bölgeleri.',
    disclaimer: 'rxn.gg’deki hiçbir şey finansal, yatırım, hukuki veya vergi tavsiyesi değildir. Gösterdiği bir şeye güvenmeden önce okuyun.',
    contact: 'RXN ekibine ulaşın: e-posta, Telegram ve X — destek, iş ortakları, basın, güvenlik ve gizlilik talepleri.',
  },
  hubLead: 'rxn.gg’nin koşulları, verilerinizi nasıl işlediği, yapmanıza izin verdiği şeylerin riskleri ve bize nasıl ulaşacağınız.',
  contents: 'İçindekiler',
  points: 'Önemli noktalar',
  updated: 'Son güncelleme: {date}',
  translated: 'Kolaylık için çeviri. Bağlayıcı olan İngilizce sürümdür: <en>İngilizcesini okuyun</en>.',
  englishOnly: 'Bu belge İngilizcedir ve bağlayıcı sürümü budur. <en>İngilizce sayfayı açın</en>.',
  others: 'Diğer belgeler',
  email: 'E-posta',
} satisfies Messages['legal'];

export default legal;
