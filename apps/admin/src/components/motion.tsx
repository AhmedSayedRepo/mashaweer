'use client';

import { formatEgp } from '@mashaweer/shared';
import { Component, createRef, useLayoutEffect, useRef, type ReactNode } from 'react';

/** Quick on purpose: slow movement reads as loading. */
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
/** How long a finished row shows its tick before the rows under it move up. */
const HOLD_MS = 260;

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

type Spot = { node: HTMLElement; top: number; left: number; width: number; height: number };

/**
 * Moves what a refresh changed inside it. Anything marked `data-motion="key"`: a new one slides in and is lit
 * for a moment, the others glide to their new places, and one that left and is marked `data-done` is ticked
 * and folds away. A class, because only it can measure the page just before React changes it.
 */
export class MotionList extends Component<{ className?: string; children: ReactNode }> {
  private box = createRef<HTMLDivElement>();

  private spots() {
    const spots = new Map<string, Spot>();
    const box = this.box.current;
    if (!box) return spots;
    const origin = box.getBoundingClientRect();
    for (const node of box.querySelectorAll<HTMLElement>('[data-motion]')) {
      const r = node.getBoundingClientRect();
      spots.set(node.dataset.motion!, { node, top: r.top - origin.top, left: r.left - origin.left, width: r.width, height: r.height });
    }
    return spots;
  }

  getSnapshotBeforeUpdate() {
    return document.hidden || still() ? null : this.spots();
  }

  componentDidUpdate(_props: unknown, _state: unknown, before: Map<string, Spot> | null) {
    const box = this.box.current;
    if (!box || !before) return;
    for (const node of box.querySelectorAll<HTMLElement>('[data-motion]')) for (const a of node.getAnimations()) if (a.id === 'motion') a.cancel();
    const now = this.spots();
    // A new panel brings its rows with it: only the outermost new thing slides.
    const came = [...now].filter(([key, { node }]) => {
      const outer = node.parentElement?.closest<HTMLElement>('[data-motion]')?.dataset.motion;
      return !before.has(key) && (!outer || before.has(outer));
    });
    const gone = [...before].filter(([key, was]) => !now.has(key) && was.node.dataset.done !== undefined && was.width > 0);
    // This much at once is another set of data, not something that just happened.
    if (came.length + gone.length > 6) return;

    for (const [, was] of gone) this.fold(box, was);
    const delay = gone.length ? HOLD_MS : 0;

    for (const [, { node }] of came) {
      node.animate(
        [
          { opacity: 0, transform: 'translateX(18px)' },
          { opacity: 1, transform: 'none' },
        ],
        { id: 'motion', duration: 280, easing: EASE, delay, fill: 'backwards' },
      );
      if (node.tagName !== 'LI') continue;
      node.classList.add('motion-new');
      setTimeout(() => node.classList.remove('motion-new'), 1800);
    }

    const moved = (key: string | undefined) => {
      const was = key ? before.get(key) : undefined;
      const is = key ? now.get(key) : undefined;
      return was && is ? { x: was.left - is.left, y: was.top - is.top } : { x: 0, y: 0 };
    };
    for (const [key, { node }] of now) {
      if (!before.has(key)) continue;
      // A row inside a panel that moved already travels with it.
      const own = moved(key);
      const outer = moved(node.parentElement?.closest<HTMLElement>('[data-motion]')?.dataset.motion);
      const x = own.x - outer.x;
      const y = own.y - outer.y;
      if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
      node.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { id: 'motion', duration: 260, easing: EASE, delay, fill: 'backwards' });
    }
  }

  /** A copy of the row that left, where it was: ticked, then folded away. */
  private fold(box: HTMLElement, was: Spot) {
    const ghost = was.node.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('data-motion');
    for (const el of ghost.querySelectorAll('[data-motion], [id]')) {
      el.removeAttribute('data-motion');
      el.removeAttribute('id');
    }
    ghost.classList.add('motion-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    Object.assign(ghost.style, { top: `${was.top}px`, left: `${was.left}px`, width: `${was.width}px`, height: `${was.height}px` });
    const tick = document.createElement('span');
    tick.className = 'motion-tick';
    tick.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M20 6 9 17l-5-5"/></svg>';
    ghost.append(tick);
    box.append(ghost);
    ghost
      .animate(
        [
          { opacity: 1, transform: 'none' },
          { opacity: 1, transform: 'none', offset: 0.55 },
          { opacity: 0, transform: 'translateX(-24px) scaleY(0.6)' },
        ],
        { duration: HOLD_MS * 2, easing: 'ease-in', fill: 'forwards' },
      )
      .finished.finally(() => ghost.remove());
  }

  render() {
    return (
      <div ref={this.box} className={this.props.className}>
        {this.props.children}
      </div>
    );
  }
}

/** A count that hops in when it changes. With `hideZero`, nothing for zero. */
export function Bump({ value, className, label, hideZero }: { value: number | string; className?: string; label?: string; hideZero?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const last = useRef(value);
  useLayoutEffect(() => {
    if (last.current === value) return;
    last.current = value;
    if (still()) return;
    ref.current?.animate(
      [
        { opacity: 0, transform: 'translateY(8px) scale(1.2)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 300, easing: EASE },
    );
  }, [value]);
  if (hideZero && !value) return null;
  return (
    <span ref={ref} className={className ? `bump ${className}` : 'bump'} aria-label={label}>
      {value}
    </span>
  );
}

/** A figure that counts from the old value to the new one, as when the report's period changes. */
export function CountUp({ value, egp }: { value: number; egp?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(value);
  const words = (n: number) => (egp ? formatEgp(n) : String(n));
  useLayoutEffect(() => {
    // Written into React's own text node, so that its next render still lands.
    const node = ref.current?.firstChild;
    const from = shown.current;
    if (!node || from === value || still()) {
      shown.current = value;
      return;
    }
    const write = (n: number) => {
      shown.current = n;
      node.nodeValue = egp ? formatEgp(n) : String(n);
    };
    let frame = 0;
    const began = performance.now();
    const step = (at: number) => {
      const u = Math.min(1, Math.max(0, (at - began) / 420));
      write(u < 1 ? Math.round(from + (value - from) * (1 - (1 - u) ** 3)) : value);
      if (u < 1) frame = requestAnimationFrame(step);
    };
    write(from);
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, egp]);
  return <span ref={ref}>{words(value)}</span>;
}
