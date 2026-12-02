import type { Locale } from './config.ts';

/**
 * The one suggestion of a language (`LanguageHint.tsx`), in that language itself: a reader of Korean on the English page reads
 * it in Korean. Every language's words are here, small enough to go with any page.
 */
export const HINT: Readonly<Record<Locale, Readonly<{ line: string; go: string; close: string }>>> = {
  en: { line: 'RXN is also in English.', go: 'Switch to English', close: 'Close' },
  uk: { line: 'RXN є українською.', go: 'Перейти на українську', close: 'Закрити' },
  es: { line: 'RXN también está en español.', go: 'Ver en español', close: 'Cerrar' },
  tr: { line: 'RXN Türkçe olarak da kullanılabilir.', go: 'Türkçeye geç', close: 'Kapat' },
  ru: { line: 'RXN есть на русском.', go: 'Перейти на русский', close: 'Закрыть' },
  zh: { line: 'RXN 提供简体中文版。', go: '切换到简体中文', close: '关闭' },
  ko: { line: 'RXN을 한국어로 이용할 수 있습니다.', go: '한국어로 보기', close: '닫기' },
  pt: { line: 'O RXN também está em português.', go: 'Ver em português', close: 'Fechar' },
  vi: { line: 'RXN có phiên bản tiếng Việt.', go: 'Chuyển sang tiếng Việt', close: 'Đóng' },
  ja: { line: 'RXN は日本語でもご利用いただけます。', go: '日本語で表示', close: '閉じる' },
  id: { line: 'RXN tersedia dalam Bahasa Indonesia.', go: 'Buka dalam Bahasa Indonesia', close: 'Tutup' },
  fr: { line: 'RXN est aussi disponible en français.', go: 'Passer en français', close: 'Fermer' },
};
