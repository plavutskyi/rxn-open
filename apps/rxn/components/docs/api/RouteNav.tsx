'use client';

import { useRef, useSyncExternalStore } from 'react';
import { routeOfHash } from '@/lib/docs/api/catalog';
import s from './api.module.css';

type Group = Readonly<{ id: string; title: string; routes: readonly Readonly<{ id: string; title: string; soon: boolean }>[] }>;

const subscribe = (changed: () => void) => {
  window.addEventListener('hashchange', changed);
  return () => window.removeEventListener('hashchange', changed);
};
const hashNow = () => routeOfHash(window.location.hash);
const noHash = () => '';

/**
 * The menu of routes on rxn.gg/docs/api: the groups and their routes, each a link to its own `#route`. The
 * page shows the route its address names by itself (`api.module.css`, `:target`), so the menu works as plain links; the
 * script only lights the route that is open and, on a phone, folds the menu back once a route is picked.
 */
export function RouteNav({ label, soon, groups, links }: { label: string; soon: string; groups: readonly Group[]; links: readonly Readonly<{ href: string; title: string }>[] }) {
  const hash = useSyncExternalStore(subscribe, hashNow, noHash);
  const fold = useRef<HTMLDetailsElement>(null);
  const routes = groups.flatMap((group) => group.routes);
  const open = routes.find((route) => route.id === hash) ?? routes[0];

  const menu = (
    <nav className={s.nav} aria-label={label}>
      {groups.map((group) => (
        <div key={group.id} className={s.group}>
          <p>{group.title}</p>
          <ul>
            {group.routes.map((route) => (
              <li key={route.id}>
                <a href={`#${route.id}`} aria-current={route.id === open?.id ? 'true' : undefined} onClick={() => fold.current?.removeAttribute('open')}>
                  <span>{route.title}</span>
                  {route.soon && <span className={s.navSoon}>{soon}</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
      <ul className={s.navLinks}>
        {links.map((link) => (
          <li key={link.href}>
            <a href={link.href}>
              {link.title}
              <span aria-hidden="true"> →</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <>
      <details className={s.fold} ref={fold}>
        <summary>
          <span>{label}</span>
          <b>{open?.title}</b>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" />
          </svg>
        </summary>
        {menu}
      </details>
      <div className={s.wide}>{menu}</div>
    </>
  );
}
