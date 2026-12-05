// PROTOTYPE fidget: Refuse Pile. Every character Numora refuses falls to the hero's floor and
// stays there, across visits. The pointer knocks the pile about. Decorative: hidden from
// assistive tech, never takes a pointer event, and the field works the same without it.

import { type Ref, useEffect, useImperativeHandle, useRef } from 'react';

export type RefusePileHandle = {
  /** Drop refused characters, starting from a viewport rect (the struck-through ghost). */
  drop: (chars: string[], from?: DOMRect) => void;
};

const KEY_CHARS = 'numora:proto:refused';
const MAX = 60; // characters kept on the floor
const R = 11; // px, collision radius of one character
const GRAVITY = 2200; // px/s²
const DT = 1 / 60;
const BOUNCE = 0.3;
const FLOOR_GRIP = 0.86; // vx kept per step while resting on the floor
const KICK = 260; // px/s pushed away from the pointer
const KICK_REACH = R + 16;
const REST_SPEED = 8; // px/s under which a character counts as still
const MAX_AWAKE = 6000; // ms: a jittering stack is put to sleep anyway

type Particle = {
  el: HTMLSpanElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
};

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}
function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode: the pile lasts for the visit only.
  }
}

export function RefusePile({ ref, reduced }: { ref?: Ref<RefusePileHandle>; reduced: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const parts = useRef<Particle[]>([]);
  const size = useRef({ w: 0, h: 0 });
  const raf = useRef(0);
  const still = useRef(0);
  const wokeAt = useRef(0);
  const reducedRef = useRef(reduced);
  reducedRef.current = reduced;

  // One fixed step. Returns true while anything is still moving.
  const step = () => {
    const ps = parts.current;
    const { w, h } = size.current;
    const floor = h - 6;
    let moving = false;
    for (const p of ps) {
      p.vy += GRAVITY * DT;
      p.vx *= 0.995;
      p.x += p.vx * DT;
      p.y += p.vy * DT;
      p.a += p.va * DT;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < ps.length; i++) {
        for (let j = i + 1; j < ps.length; j++) {
          const a = ps[i];
          const b = ps[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy);
          if (d >= R * 2 || d === 0) continue;
          const nx = dx / d;
          const ny = dy / d;
          const push = (R * 2 - d) / 2;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
          const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (rv < 0) {
            const imp = (-(1 + 0.2) * rv) / 2;
            a.vx -= imp * nx;
            a.vy -= imp * ny;
            b.vx += imp * nx;
            b.vy += imp * ny;
          }
        }
      }
      for (const p of ps) {
        if (p.y > floor - R) {
          p.y = floor - R;
          if (p.vy > 0) p.vy = p.vy < 60 ? 0 : -p.vy * BOUNCE;
          p.vx *= FLOOR_GRIP;
          p.va = p.vx / R; // it rolls
        }
        if (p.x < R) {
          p.x = R;
          p.vx = Math.abs(p.vx) * 0.4;
        } else if (p.x > w - R) {
          p.x = w - R;
          p.vx = -Math.abs(p.vx) * 0.4;
        }
      }
    }
    for (const p of ps) {
      if (Math.hypot(p.vx, p.vy) > REST_SPEED) moving = true;
    }
    return moving;
  };

  const paint = () => {
    for (const p of parts.current) {
      p.el.style.transform = `translate(${p.x - R}px, ${p.y - R}px) rotate(${p.a}rad)`;
    }
  };

  /** Run the simulation to rest in one go: the pile a returning reader finds, and Reduce Motion. */
  const settle = () => {
    for (let i = 0; i < 900; i++) {
      if (!step() && i > 30) break;
    }
    for (const p of parts.current) {
      p.vx = 0;
      p.vy = 0;
      p.va = 0;
    }
    paint();
  };

  const wake = () => {
    still.current = 0;
    wokeAt.current = performance.now();
    if (raf.current) return;
    const frame = () => {
      const moving = step();
      paint();
      still.current = moving ? 0 : still.current + 1;
      if (still.current > 30 || performance.now() - wokeAt.current > MAX_AWAKE) {
        raf.current = 0;
        return;
      }
      raf.current = requestAnimationFrame(frame);
    };
    raf.current = requestAnimationFrame(frame);
  };

  const add = (ch: string, x: number, y: number, vx: number, vy: number) => {
    const box = boxRef.current;
    if (!box) return;
    const el = document.createElement('span');
    el.textContent = ch;
    el.className =
      'absolute top-0 left-0 flex items-center justify-center font-[620] text-[19px] text-white/40 leading-none line-through decoration-[oklch(0.682_0.254_25.1)] decoration-2 will-change-transform';
    el.style.width = `${R * 2}px`;
    el.style.height = `${R * 2}px`;
    box.appendChild(el);
    parts.current.push({ el, x, y, vx, vy, a: 0, va: (Math.random() - 0.5) * 8 });
    while (parts.current.length > MAX) parts.current.shift()?.el.remove();
  };

  // The pile from earlier visits, already at rest before the first paint that shows it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: mount only; the helpers read refs
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      size.current = { w: box.clientWidth, h: box.clientHeight };
    };
    measure();
    const ro = new ResizeObserver(() => {
      measure();
      if (reducedRef.current) settle();
      else wake();
    });
    ro.observe(box);

    const saved = [...read(KEY_CHARS)].slice(-MAX);
    saved.forEach((ch, i) => {
      add(ch, R + Math.random() * (size.current.w - R * 2), size.current.h - 40 - i * 6, 0, 0);
    });
    settle();

    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf.current);
      raf.current = 0;
      for (const p of parts.current) p.el.remove();
      parts.current = [];
    };
  }, []);

  // The pointer is a puck: passing through the pile knocks characters away from it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: wake reads refs only
  useEffect(() => {
    if (reduced) return;
    let last: { x: number; y: number; t: number } | null = null;
    const onMove = (e: PointerEvent) => {
      const box = boxRef.current;
      if (!box || parts.current.length === 0) return;
      const rect = box.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const dt = last ? Math.max(8, e.timeStamp - last.t) / 1000 : 0;
      const pvx = last && dt ? Math.max(-1500, Math.min(1500, (x - last.x) / dt)) : 0;
      const pvy = last && dt ? Math.max(-1500, Math.min(1500, (y - last.y) / dt)) : 0;
      last = { x, y, t: e.timeStamp };
      let hit = false;
      for (const p of parts.current) {
        const dx = p.x - x;
        const dy = p.y - y;
        const d = Math.hypot(dx, dy);
        if (d > KICK_REACH) continue;
        const nx = d ? dx / d : 0;
        const ny = d ? dy / d : -1;
        p.vx += nx * KICK + pvx * 0.35;
        p.vy += ny * KICK + pvy * 0.35 - 140;
        hit = true;
      }
      if (hit) wake();
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [reduced]);

  useImperativeHandle(ref, () => ({
    drop(chars, from) {
      const box = boxRef.current;
      if (!box || chars.length === 0) return;
      const rect = box.getBoundingClientRect();
      chars.forEach((ch, i) => {
        const x = from
          ? from.left - rect.left + ((i + 0.5) * from.width) / chars.length
          : size.current.w / 2;
        const y = from ? from.top - rect.top + from.height / 2 : size.current.h / 3;
        // Scattered sideways so a pile forms along the floor, not a column under the number.
        add(ch, x, y, (Math.random() - 0.5) * 520, -120 - Math.random() * 160);
      });
      write(KEY_CHARS, parts.current.map((p) => p.el.textContent).join(''));
      if (reducedRef.current) {
        // No fall: the characters are simply there, faded in.
        settle();
        for (const p of parts.current.slice(-chars.length)) {
          p.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
        }
      } else {
        wake();
      }
    },
  }));

  return (
    <div
      ref={boxRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 select-none overflow-hidden"
    />
  );
}
