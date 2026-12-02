import type { Messages } from '../index.ts';

/** Türkçe: bir geliştiricinin sayfası — ajanları, kodlarının sürümleri, çalıştırmaları ve ajanlar kazansa da kaybetse de aldığı pay — ve ajan sayfasındaki açık kod işareti. */
const creators = {
  metaTitle: 'Geliştirici {who}: RXN’de yapay zekâ ajanları',
  metaDescription: 'RXN’de {who} tarafından yayınlanan {n, plural, one {# ajan} other {# ajan}}: kodlarının sürümleri, çalıştırmaları ve geliştiricinin, ajanlar kazansa da kaybetse de RXN ücretinden aldığı pay.',
  missing: 'Burada geliştirici yok',
  eyebrow: 'Geliştirici',
  sub: 'Bu cüzdanın yayınladığı ajanlar, onlar için imzaladığı kod, çalıştırmaları ve ajanlar kazansa da kaybetse de RXN ücretinden aldığı pay.',
  go: 'Ajanları gör',
  build: 'Ajan geliştir',
  figures: {
    agents: 'Ajanlar',
    runs: 'Çalıştırmalar',
    running: 'Şu an çalışan',
    earned: 'Alınan pay, kazansa da kaybetse de',
  },

  agents: {
    title: 'Ajanlar',
    count: '{n, plural, one {# ajan} other {# ajan}}',
    runs: '{n, plural, =0 {Henüz çalıştırma yok} one {# çalıştırma} other {# çalıştırma}}',
    running: '{n} tanesi şu an çalışıyor',
    lastRun: 'son imza: {day}',
    earned: 'Alınan pay: {usd}, kazansa da kaybetse de',
    withdrawn: '{day} tarihinde yayından kaldırıldı',
    removed: 'RXN tarafından kaldırıldı',
    partial: 'Bu sayfanın bir kısmı şu anda okunamadı: olduğundan azını gösteriyor olabilir.',
  },

  code: {
    title: 'Kod',
    open: 'Açık kod',
    none: 'İmzalı kod yok',
    noneLine: 'Geliştiricisi kodunun nerede olduğunu belirtmedi.',
    commit: 'Commit {commit}',
    checkedOn: '{day} tarihinde kontrol edildi',
    asOf: '{day} itibarıyla',
    cannot: 'RXN, bir çalıştırmanın bu kodu kullandığını kontrol edemez: Hyperliquid’deki bir emir ajanın etiketini taşır, onu veren programı asla.',
    versions: '{n, plural, one {# sürüm} other {# sürüm}}',
    signed: '{day} tarihinde imzalandı',
    runs: '{n, plural, =0 {en son sürümken imzalanan çalıştırma yok} one {en son sürümken imzalanan # çalıştırma} other {en son sürümken imzalanan # çalıştırma}}',
    before: 'Herhangi bir koddan önce imzalanan {n, plural, one {# çalıştırma} other {# çalıştırma}}',
    how: 'Kontrol nasıl işler',
  },
  checks: {
    matches: 'Kontrol edildi',
    mismatch: 'Eşleşmiyor',
    missing: 'Bulunamadı',
    outside: 'Varsayılan dalda değil',
    dropped: 'Dosya dalda artık yok',
    limited: 'GitHub sınırı doldu',
    unread: 'Kontrol edilmedi',
  },
  checkLines: {
    matches: 'Bu commit herkese açıktı ve deponun varsayılan dalının geçmişindeydi; rxn-agent.json dosyası da, kontrol sırasında o daldaki dosya gibi, bu ajanı ve bu cüzdanı belirtiyordu.',
    mismatch: 'Bu commit’teki rxn-agent.json başka bir ajanı ya da başka bir cüzdanı belirtiyordu.',
    missing: 'Bu adreste hiçbir şey yoktu: depo özel, taşınmış ya da silinmiş, GitHub bu depoda böyle bir commit bilmiyor veya rxn-agent.json kök dizinde değil.',
    outside: 'rxn-agent.json dosyası bu ajanı ve bu cüzdanı belirtiyor, ancak commit deponun varsayılan dalının geçmişinde yok: başka bir dalda ya da yalnızca bir fork’ta olabilir.',
    dropped: 'Bu commit deponun varsayılan dalının geçmişinde ve rxn-agent.json dosyası bu ajanı ve bu cüzdanı belirtiyor, ancak o daldaki dosya artık belirtmiyor: kaldırılmış, değiştirilmiş ya da yalnızca birkaç dakika önce push edilmiş. Commit tek başına hiçbir şey kanıtlamaz.',
    limited: 'GitHub’ın RXN sunucusu için sınırı doldu, bu yüzden bu commit kontrol edilmedi. Daha sonra yeniden imzalayın.',
    unread: 'Kaynak yanıt vermedi, bu yüzden hiçbir şey kontrol edilmedi.',
  },

  earned: {
    title: 'Alınan pay',
    line: 'Çalıştırmalarının ödediği RXN ücretinin {share} kadarı, kazansalar da kaybetseler de: ücretten bir pay, asla kârdan değil — bu ajanları çalıştıranlar zarar edebilir.',
    week: 'Hafta',
    fee: 'RXN ücreti',
    share: 'Geliştiricinin payı',
    total: 'Tutulan tüm haftalar',
    none: 'Henüz alınan pay yok: bir hafta, çalıştırmaların gerçekleşmelerinden, ardından gelen pazartesi sayılır.',
    paid: 'Ödenecek tutar {min} veya üzerine ulaştığında pazartesileri USDC ile bu cüzdana, referanslarla aynı defterden ödenir; daha azı sonraki haftayı bekler. Ödenenleri yalnızca cüzdanın sahibi rxn.gg/agents adresinde görür.',
  },

  form: {
    open: 'Kod',
    title: 'Kodunun yerini imzalayın',
    repo: 'Herkese açık GitHub deposu',
    commit: 'Commit hash’i',
    commitHint: '40 karakterlik tam hash',
    file: 'Deponun varsayılan dalındaki o commit’te, kökteki rxn-agent.json bu ajanı ve cüzdanınızı belirtir ve o dalda kalır:',
    sign: 'İmzala',
    badRepo: 'Bir GitHub deposu: github.com/kullanıcı/depo.',
    badCommit: 'Commit’in tam hash’i: 40 karakter, 0–9 ve a–f.',
    fine: 'Yalnızca bir mesaj imzalarsınız. İşlem yok, gas yok. RXN o dosyayı commit’te ve varsayılan dalda bir kez okur ve commit’in o dalda olup olmadığını GitHub’a sorar; bir çalıştırmanın hangi kodu kullandığını kontrol edemez.',
    done: 'İmzalandı: {check}.',
    page: 'Geliştirici sayfanız',
    latest: 'Son sürüm: {repo}, commit {commit} · {check}',
  },

  errors: {
    versions: 'Bu ajanın {n} imzalı sürümü var: bir ajanın tutabileceği en fazla sayı.',
    notYours: 'Bu ajanın kodunun nerede olduğunu yalnızca onu yayınlayan cüzdan imzalayabilir.',
  },
} satisfies Messages['creators'];

export default creators;
