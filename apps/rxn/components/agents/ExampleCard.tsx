import { getT } from '@/i18n/server';
import type { Locale } from '@/i18n/config';
import { initialsOf } from './HubCard';
import s from './agents.module.css';
import h from './hub.module.css';

/**
 * The shelf when no agent on it has traded yet: one card in the shelf's own look, marked «Example», that shows what a
 * card holds — its mark, its name, its risk and what it does — with no figure at all, and the one thing to do here:
 * create an agent, or connect one's own AI where creating is not open on this deployment. An agent with no trade is
 * never on the shelf (`lib/agents/hub.ts` `tradedOf`), so the shelf never shows a row of empty cards.
 */
export function ExampleCard({ locale, href, action }: { locale: Locale; href: string; action: 'create' | 'connect' }) {
  const t = getT(locale, 'arena');
  const name = t('hub.example.name');
  return (
    <li className={h.card} data-agent="example">
      <div className={h.cardTop}>
        <span className={h.av} data-hue="0" aria-hidden="true">
          {initialsOf(name)}
        </span>
        <div>
          <h3 className={h.name}>{name}</h3>
          <p className={h.risk}>{t('hub.card.risk', { level: 'low' })}</p>
        </div>
        <span className={`${h.tag} ${h.tagNew}`}>{t('hub.example.tag')}</span>
      </div>
      <p className={h.pitch}>{t('hub.example.pitch')}</p>
      <div className={h.stats}>
        <p className={h.status}>{t('hub.example.line')}</p>
        <a className={`${s.ghost} ${h.go}`} href={href} data-agent-action={action}>
          {action === 'create' ? t('hub.create.title') : t('hub.connect')}
        </a>
      </div>
    </li>
  );
}
