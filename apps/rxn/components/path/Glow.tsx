'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { inside, joined, tagSide, type Box } from '@/lib/path/ring';
import s from './path.module.css';

/**
 * The step's part of the terminal, lit where it stands: a ring around the real element — the ticket's lines,
 * the position's stop, its close — and a short tag beside the first ring. It draws nothing of its own and catches no tap:
 * the element under it stays the one pressed. Groups are tried in order: the first with an element in sight is lit, with
 * that group's tag — or none, where a tag would say what the lit part does not hold.
 *
 * Nothing is polled: the ring is measured again only when something could have moved it — the window resized or
 * scrolled, a lit element or one of its ancestors resized, a sheet's or a dialog's opening ended, or an element the step
 * lights came or went — and at most once a frame. Under a modal dialog (the wallet's, any `aria-modal`) or a part of the
 * page made `inert`, nothing is lit.
 */

const PAD = 4;
/** A dialog that takes the page: while it stands, the ring stays off the page beneath it. */
const MODAL = 'dialog[open], [aria-modal="true"]';

/** In sight: drawn, in the window, and not behind a sheet or a dialog that took the page's focus (`inert`, a modal). */
function seen(el: Element): Box | null {
  if (el.closest('[inert]')) return null;
  const modal = document.querySelector(MODAL);
  if (modal && !modal.contains(el)) return null;
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) return null;
  const style = getComputedStyle(el);
  if (style.visibility === 'hidden' || style.display === 'none' || Number(style.opacity) === 0) return null;
  return inside({ top: r.top - PAD, left: r.left - PAD, width: r.width + 2 * PAD, height: r.height + 2 * PAD }, innerWidth);
}

/**
 * The tag's edge of the ring: the top, unless something stands right there — a control or a line of text (the ticket's
 * Short over its lines, a position's TP / SL over its Close) — then the bottom, if that is free; so the tag lies on
 * nothing but the page's ground. The ring layer catches no tap, so a point finds what is under it.
 */
function tagEdge(b: Box, words: string): 'top' | 'bottom' {
  const width = Math.min(innerWidth - 24, words.length * 6.6 + 12);
  const from = tagSide(b, innerWidth) === 'start' ? b.left + 10 : b.left + b.width - 10 - width;
  /* The tag's outer half stands past the ring's line: what lies in that band, sampled across the tag's width. Its inner
     half lies on the lit part's own edge, which is what it names. */
  const taken = (edge: number, out: 1 | -1) => [3, 8].some((d) => near(edge + out * d));
  const near = (y: number) => {
    if (y < 0 || y > innerHeight) return true;
    for (let x = from + 4; x <= from + width - 4; x += 16) {
      const el = document.elementFromPoint(x, y);
      if (!el) continue;
      if (el.closest('button, a, input, select, [role="button"], svg, img')) return true;
      if ([...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== '')) return true;
    }
    return false;
  };
  if (!taken(b.top, -1)) return 'top';
  return taken(b.top + b.height, 1) ? 'top' : 'bottom';
}

/** The first group with something in sight: which one, its boxes (two at most) and the elements under them. */
function litOf(groups: readonly (readonly string[])[]): Readonly<{ at: number; boxes: Box[]; els: Element[] }> {
  for (const [at, group] of groups.entries()) {
    const found = group.flatMap((sel) => {
      for (const el of document.querySelectorAll(sel)) {
        const box = seen(el);
        if (box) return [{ box, el }];
      }
      return [];
    });
    if (found.length) return { at, boxes: joined(found.slice(0, 2).map((f) => f.box)), els: found.slice(0, 2).map((f) => f.el) };
  }
  return { at: -1, boxes: [], els: [] };
}

const same = (a: readonly Box[], b: readonly Box[]) => a.length === b.length && a.every((x, i) => x.top === b[i]!.top && x.left === b[i]!.left && x.width === b[i]!.width && x.height === b[i]!.height);

/** `tags`: one a group, in the groups' order; an empty one — the group's ring stands without a tag. */
export function Glow({ groups, tags }: { groups: readonly (readonly string[])[]; tags: readonly string[] }) {
  const [boxes, setBoxes] = useState<Box[]>([]);
  const [edge, setEdge] = useState<'top' | 'bottom'>('top');
  const [at, setAt] = useState(-1);
  /* The tags by their words: a new array of the same words each render does not measure the page again. */
  const words = tags.join('\n');
  useEffect(() => {
    if (!groups.length) return setBoxes([]);
    const wanted = [...groups.flat(), MODAL].join(', ');
    let frame = 0;
    let lit: Element[] = [];
    const sizes = new ResizeObserver(() => soon());
    const look = () => {
      frame = 0;
      const now = litOf(groups);
      const tag = tags[now.at] ?? '';
      setBoxes((was) => (same(was, now.boxes) ? was : now.boxes));
      setAt(now.at);
      setEdge(now.boxes[0] && tag ? tagEdge(now.boxes[0], tag) : 'top');
      if (now.els.length === lit.length && now.els.every((el, i) => el === lit[i])) return;
      /* The lit elements and their ancestors: a box above them that grows or shrinks moves them. */
      sizes.disconnect();
      lit = now.els;
      for (const el of lit) for (let at: Element | null = el; at && at !== document.documentElement; at = at.parentElement) sizes.observe(at);
    };
    const soon = () => {
      if (!frame) frame = window.requestAnimationFrame(look);
    };
    /* A transition's or an animation's end: a sheet that slid in, or a box that moved what is lit. */
    const ended = (event: Event) => {
      const target = event.target;
      if (!lit.length || (target instanceof Element && lit.some((el) => target.contains(el)))) soon();
    };
    /* A node that came or went matters only if it is, holds or held what the step lights, or a dialog. */
    const matters = (node: Node) => node instanceof Element && (node.matches(wanted) || node.querySelector(wanted) !== null || lit.some((el) => node.contains(el)));
    const changes = new MutationObserver((list) => {
      if (list.some((m) => m.type === 'attributes' || [...m.addedNodes].some(matters) || [...m.removedNodes].some(matters))) soon();
    });
    changes.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['inert', 'hidden', 'open', 'aria-modal'] });
    look();
    window.addEventListener('resize', soon);
    window.addEventListener('scroll', soon, true);
    document.addEventListener('transitionend', ended, true);
    document.addEventListener('animationend', ended, true);
    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener('resize', soon);
      window.removeEventListener('scroll', soon, true);
      document.removeEventListener('transitionend', ended, true);
      document.removeEventListener('animationend', ended, true);
    };
  }, [groups, words]);
  if (!boxes.length) return null;
  const tag = tags[at] ?? '';
  return createPortal(
    <div className={s.glowLayer} aria-hidden="true" data-path-glow="">
      {boxes.map((b, i) => (
        <span key={i} className={s.glow} style={{ top: b.top, left: b.left, width: b.width, height: b.height }}>
          {/* The tag on the ring's side nearer the window's middle: it reads whole and never leaves the screen. */}
          {i === 0 && tag !== '' && (
            <span className={s.glowTag} data-side={tagSide(b, innerWidth)} data-edge={edge}>
              {tag}
            </span>
          )}
        </span>
      ))}
    </div>,
    document.body,
  );
}
