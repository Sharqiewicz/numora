// PROTOTYPE fidget: Tip Heart. The heart that ends the sentence is a button: each press adds
// to the number, so the chosen Torph plugin plays under the thumb. Fast presses build a combo
// (+1, +10, +100, +1000), a random 3rd-5th press beats twice, and 50 lifetime presses unlock
// a spin.

import { animate, motion, useMotionValue } from 'motion/react';
import { useEffect, useRef } from 'react';

const KEY = 'numora:proto:heart-presses';
const COMBO_GAP = 400; // ms between presses that still count as one run
const COMBO_STEP = 5; // presses per power of ten
const COMBO_REST = 700; // ms of quiet before the heart shrinks back
const SPIN_AT = 50; // lifetime presses that unlock the spin
const PRESS = { type: 'spring', stiffness: 500, damping: 15 } as const;
const GROW = { type: 'spring', stiffness: 380, damping: 30 } as const;

const rollNext = () => 3 + Math.floor(Math.random() * 3);

export function TipHeart({
  reduced,
  onTip,
}: {
  reduced: boolean;
  /** Called first, on every press, with how much to add. */
  onTip: (step: number) => void;
}) {
  const grow = useMotionValue(1);
  const rotate = useMotionValue(0);
  const lastAt = useRef(0);
  const combo = useRef(0);
  const sinceBonus = useRef(0);
  const nextBonus = useRef(rollNext());
  const bonusKind = useRef(0);
  const lifetime = useRef(0);
  const rest = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    try {
      lifetime.current = Number.parseInt(localStorage.getItem(KEY) ?? '', 10) || 0;
    } catch {
      // Private mode: the count lasts for the visit only.
    }
    return () => clearTimeout(rest.current);
  }, []);

  const press = () => {
    const now = performance.now();
    combo.current = now - lastAt.current < COMBO_GAP ? combo.current + 1 : 0;
    lastAt.current = now;
    const level = Math.min(3, Math.floor(combo.current / COMBO_STEP));

    // The action commits before anything moves.
    onTip(10 ** level);

    lifetime.current += 1;
    try {
      localStorage.setItem(KEY, String(lifetime.current));
    } catch {
      // see above
    }
    if (reduced) return;

    const size = 1 + level * 0.12;
    sinceBonus.current += 1;
    if (sinceBonus.current >= nextBonus.current) {
      sinceBonus.current = 0;
      nextBonus.current = rollNext();
      const kinds = lifetime.current >= SPIN_AT ? 2 : 1;
      bonusKind.current = (bonusKind.current + 1) % kinds;
      if (bonusKind.current === 1) {
        rotate.set(0);
        animate(rotate, 360, { type: 'spring', stiffness: 120, damping: 14 });
      } else {
        // Lub-dub.
        animate(grow, [size, size * 1.4, size * 0.92, size * 1.25, size], {
          duration: 0.5,
          ease: 'easeOut',
        });
      }
    } else {
      animate(grow, size, GROW);
    }
    clearTimeout(rest.current);
    rest.current = setTimeout(() => animate(grow, 1, GROW), COMBO_REST);
  };

  return (
    <motion.button
      type="button"
      onClick={press}
      // Keep the focus on the number while the heart is pressed with a mouse or finger.
      onMouseDown={(e) => e.preventDefault()}
      aria-label="Add one to the number. Press quickly to add more"
      whileTap={reduced ? undefined : { scale: 0.82 }}
      transition={PRESS}
      className="inline-flex h-[1.15em] cursor-pointer touch-manipulation items-center rounded-[0.1em] text-(--accent) outline-none focus-visible:ring-2 focus-visible:ring-white active:opacity-70 motion-safe:active:opacity-100"
    >
      <motion.span aria-hidden="true" className="inline-block" style={{ scale: grow, rotate }}>
        ♥
      </motion.span>
    </motion.button>
  );
}
