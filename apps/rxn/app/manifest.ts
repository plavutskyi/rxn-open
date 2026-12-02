import type { MetadataRoute } from 'next';
import { APP_ID, APP_NAME, BACKGROUND_COLOR, ICONS, START_URL, THEME_COLOR } from '@/lib/pwa/app';
import { DESCRIPTION } from '@/lib/site';

/**
 * RXN as an app on a home screen: the mark for its icon, the whole screen without the browser's bar, the
 * terminal at its start. Next serves it at `/manifest.webmanifest` and links it from the head of every page.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: APP_ID,
    name: APP_NAME,
    short_name: APP_NAME,
    description: DESCRIPTION,
    start_url: START_URL,
    scope: '/',
    display: 'standalone',
    background_color: BACKGROUND_COLOR,
    theme_color: THEME_COLOR,
    lang: 'en',
    dir: 'ltr',
    categories: ['finance'],
    icons: ICONS.map((icon) => ({ ...icon })),
  };
}
