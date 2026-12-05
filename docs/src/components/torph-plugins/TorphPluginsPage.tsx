// The Numora x Torph plugins page. One number, three ways of looking at it (Poster + Anatomy + Specimen).

/* ─────────────────────────────────────────────────────────
 * ANIMATION STORYBOARD
 *
 * Act 1 (the sentence, first viewport)
 *    0ms   page mounts; the sentence words are waiting (opacity 0, y 32)
 *  100ms   words spring in, staggered 70ms apart (ENTER)
 * 2200ms   unattended typing loop starts, one key per 230ms (LOOP); the
 *          first pointerdown / keydown / focus ends it for good
 *   any    focus line springs 0 -> 1 across the number (FOCUS_LINE)
 *   any    refused / pasted junk springs in struck through, 1.5s later drops away (JUNK)
 *
 * Act 2 (why it moves, once scrolled in)
 *  scroll  heading + body spring up (REVEAL)
 *  +650ms  the field opens by itself: two layers pull apart on a tilted plane (EXPLODE)
 * +1800ms  the field types by itself, one key per 220ms, and repeats (LOOP); it is its
 *          own input, apart from the sentence, and waits while the reader is in it
 *
 * Act 3 (the specimen)
 *  scroll  the section fades in (REVEAL); rows do not move, Torph measures them
 * +2100ms  every row types the same numbers by itself, one key per 340ms, and repeats (LOOP)
 *   tap    a row sets verb + plugin + colour, the page springs back to the hero (SCROLL)
 * ───────────────────────────────────────────────────────── */

import {
  AnimatePresence,
  type AnimationPlaybackControls,
  animate,
  motion,
  useInView,
  useMotionValueEvent,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { formatValue } from 'numora';
import { NumoraInput } from 'numora-react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { classic } from 'torph';
import { blur } from 'torph/plugins/blur';
import { flap } from 'torph/plugins/flap';
import { mask } from 'torph/plugins/mask';
import { odometer } from 'torph/plugins/odometer';
import { slot } from 'torph/plugins/slot';
import { squash } from 'torph/plugins/squash';
import { trend } from 'torph/plugins/trend';
import { TextMorph, type TextMorphProps } from 'torph/react';
import { demoOverlayInput } from '@/components/DemoFrame';
import { TorphField } from '@/components/TorphField';
import { startTypingLoop } from '@/hooks/use-typing-loop';
import { RefusePile, type RefusePileHandle } from './RefusePile';
import { TipHeart } from './TipHeart';

type Plugins = NonNullable<TextMorphProps['plugins']>;

const RED = 'oklch(0.682 0.254 25.1)';
const TEAL = 'oklch(0.797 0.188 181.6)';
const BLUE = 'oklch(0.671 0.188 251.5)';
const ORANGE = 'oklch(0.762 0.204 57.1)';
const YELLOW = 'oklch(0.885 0.204 94.9)';
const GREEN = 'oklch(0.756 0.306 147)';
const MAGENTA = 'oklch(0.678 0.315 322.4)';
const PURPLE = 'oklch(0.661 0.189 274.7)';

/* ───────────── Timing and springs ───────────── */

const TIMING = {
  enterStagger: 0.07, // Act 1 words, seconds between each
  enterDelay: 0.1,
  loopStart: 2200, // ms before the unattended loop types
  loopKey: 340, // ms per scripted key
  loopHold: 2100, // ms held on a finished value
  junkLife: 1500, // ms a refused character stays struck through
  phraseSettle: 320, // ms of quiet before the second line rewrites
  explodeDelay: 650, // ms after Act 2 is seen before the layers part
};
const SPRING = { type: 'spring', stiffness: 380, damping: 30 } as const;
const REVEAL = { type: 'spring', stiffness: 130, damping: 20 } as const;
const FOCUS_LINE = { duration: 0.2, ease: [0.2, 0, 0, 1] } as const; // no overshoot past the number
const SCROLL = { type: 'spring', stiffness: 170, damping: 26 } as const;
const EXPLODE = { stiffness: 150, damping: 22 }; // near critical: tilted planes that wobble read as a glitch
const MORPH_EASE = { stiffness: 400, damping: 30 };
const GLIDE = MORPH_EASE; // the mirror moves on the same spring as the hero number
const FAST_EASE = { stiffness: 2000, damping: 200 };
const NONE = { duration: 0 } as const;

/* ───────────── Shared data: one list drives the verb AND the specimen rows ───────────── */

type Entry = {
  verb: string;
  name: string;
  weight: number;
  color: string;
  plugins: Plugins;
};

// Built once at module level: Torph matches plugins by name and options. Sorted by weight.
const ENTRIES: Entry[] = [
  {
    verb: 'Send',
    name: 'Classic',
    weight: 200,
    color: BLUE,
    plugins: [classic()],
  },
  {
    verb: 'Roll',
    name: 'Odometer',
    weight: 320,
    color: YELLOW,
    plugins: [odometer()],
  },
  {
    verb: 'Drop',
    name: 'Slot',
    weight: 440,
    color: ORANGE,
    plugins: [slot()],
  },
  {
    verb: 'Blur',
    name: 'Blur',
    weight: 560,
    color: PURPLE,
    plugins: [blur()],
  },
  {
    verb: 'Climb',
    name: 'Trend',
    weight: 620,
    color: TEAL,
    plugins: [trend()],
  },
  {
    verb: 'Flip',
    name: 'Flap',
    weight: 680,
    color: RED,
    plugins: [flap({ glyphs: '0123456789' })],
  },
  {
    verb: 'Squish',
    name: 'Squash',
    weight: 800,
    color: GREEN,
    plugins: [squash()],
  },
  {
    verb: 'Wipe',
    name: 'Mask',
    weight: 900,
    color: MAGENTA,
    plugins: [mask({ letters: true })],
  },
];

/** The currency word is the locale: tapping it regroups the number. */
const LOCALES = [
  { tag: 'en-US', one: 'dollar', many: 'dollars', group: ',', note: '1,234.56' },
  { tag: 'de-DE', one: 'euro', many: 'euros', group: '.', note: '1.234,56' },
  { tag: 'en-IN', one: 'rupee', many: 'rupees', group: ',', note: 'lakh 12,34,567' },
  { tag: 'de-CH', one: 'franc', many: 'francs', group: '’', note: "1'234.56" },
];

/** What the number is worth, in words. */
function magnitude(value: string): string {
  const n = Number(value);
  if (value === '' || Number.isNaN(n)) return 'nothing yet';
  if (n === 0) return 'nothing at all';
  if (n < 1) return 'less than a coin';
  if (n < 10) return 'pocket change';
  if (n < 100) return 'a fancy coffee';
  if (n < 1_000) return 'a good dinner';
  if (n < 10_000) return 'a weekend away';
  if (n < 100_000) return 'a used car';
  if (n < 1_000_000) return 'a down payment';
  if (n < 1_000_000_000) return 'a small fortune';
  if (n < 1_000_000_000_000) return 'a small country';
  return 'more than exists';
}

/** Typed by the unattended loop. A stable module constant: never an inline array. */
const SEQUENCE = ['1234567.89', '1.5m', '9.99', '987654321012.5', '1'];

/** Typed into the specimen rows while they are on screen. Plain digits: no compact letters. */
const ROW_SEQUENCE = ['1234567.89', '42', '9.99', '987654321012.5', '1'];

/** The longest formatted number the page shows; the hero and the rows are sized for it. */
const LONGEST = '987,654,321,012.5';
/** Measured: the longest verb, LONGEST and the longest currency word on one line, in em. */
const HERO_LINE_EM = 14.8;
/** Measured: the longest verb and LONGEST on one line, in em. */
const HERO_NARROW_EM = 11.6;

/** Characters Numora would drop from a paste, for the struck-through ghosts. */
function rejectedChars(text: string): string[] {
  const out: string[] = [];
  let dot = false;
  let prev = '';
  for (const c of text) {
    if (/\d/.test(c) || c === ',' || /\s/.test(c)) {
      prev = c;
      continue;
    }
    if (c === '.' && !dot) {
      dot = true;
      prev = c;
      continue;
    }
    if (/[kmbt]/i.test(c) && /[\d.]/.test(prev)) {
      prev = c;
      continue;
    }
    out.push(c);
    prev = c;
  }
  return out.slice(0, 9);
}

/** The heart's tip: add to the whole part, keep the decimals. Stops at LONGEST's twelve digits. */
function addTo(value: string, step: number): string {
  if (!/^\d*(\.\d*)?$/.test(value)) return value;
  const [whole = '', frac] = value.split('.');
  const next = (BigInt(whole || '0') + BigInt(step)).toString();
  if (next.length > 12) return value;
  return frac === undefined ? next : `${next}.${frac}`;
}

const digitsOf = (s: string) => (s.match(/\d/g) ?? []).length;

/** How many em the text needs, rounded up so the size steps instead of creeping. */
function widthEm(text: string) {
  const d = digitsOf(text);
  const p = text.length - d;
  return Math.max(2.2, Math.ceil((d * 0.68 + p * 0.34 + 0.3) * 2) / 2);
}

const ROW_EM = widthEm(LONGEST);

type Log = { numora: string; torph: string };

const surface = 'bg-white/[0.06]';
const pill =
  'inline-flex h-11 cursor-pointer items-center justify-center rounded-full px-5 font-[620] text-[15px] outline-none transition-[background-color,color,scale] duration-150 ease-[cubic-bezier(0.2,0,0,1)] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#111] active:scale-[0.96] motion-reduce:transition-none';

/* ───────────── Act 1 pieces ───────────── */

/** An inline word that does something when pressed. A dotted rule says so; focus turns it solid. */
function Word({
  onClick,
  label,
  children,
}: {
  onClick: () => void;
  label: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      // Keep the focus on the number while a word is pressed with a mouse or finger.
      onMouseDown={(e) => e.preventDefault()}
      aria-label={label}
      className="group relative inline-flex h-[1.15em] cursor-pointer items-center whitespace-pre rounded-[0.1em] font-[620] outline-none transition-[color] duration-150 ease-out active:text-(--accent) motion-reduce:transition-none [@media(hover:hover)]:hover:text-(--accent)"
    >
      {children}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-[0.1em] border-white/25 border-b-[0.035em] border-dotted transition-[border-color] duration-150 group-focus-visible:border-(--accent) group-focus-visible:border-solid"
      />
    </button>
  );
}

/** The last value seen while `live` was true. */
function useHeld<T>(value: T, live: boolean): T {
  const held = useRef(value);
  if (live) held.current = value;
  return held.current;
}

function Hint({ k, t }: { k: string; t: string }) {
  return (
    <span className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap">
      <span className="font-[620] text-white/70">{k}</span>
      {t}
    </span>
  );
}

/* ───────────── Act 2 pieces ───────────── */

function Heading({
  n,
  symbol,
  color,
  title,
  sentence,
  id,
}: {
  n: string;
  symbol: string;
  color: string;
  title: string;
  sentence: string;
  id: string;
}) {
  return (
    <>
      <p className="font-[620] text-[15px] tabular-nums" style={{ color }}>
        {n}
      </p>
      <h2
        id={id}
        className="mt-1 text-balance font-[700] text-[clamp(2.25rem,7.5vw,5.25rem)] leading-[0.95] tracking-[-0.03em]"
      >
        <span aria-hidden="true" className="mr-[0.25em] font-[300]" style={{ color }}>
          {symbol}
        </span>
        {title}
      </h2>
      <p className="mt-4 max-w-[52ch] text-pretty font-[420] text-[19px] text-white/70 leading-[1.45]">
        {sentence}
      </p>
    </>
  );
}

/** Typed into the taken-apart field while it is on screen. The last one ends in a compact letter. */
const WHY_SEQUENCE = ['1234567.89', '2500', '1.5m'];

/**
 * A field of its own, taken apart: the real input sits in the top layer and Torph draws the
 * same text in the bottom one. It types by itself in a loop and waits while the reader is in it.
 */
function Exploded({
  locale,
  group,
  xray,
  onXray,
  onLog,
  reduce,
}: {
  locale: string;
  /** The locale's thousands separator, counted for the log. */
  group: string;
  xray: boolean;
  onXray: () => void;
  onLog: (log: Log) => void;
  reduce: boolean;
}) {
  const sliderId = useId();
  const stageRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seen = useInView(stageRef, { once: true, amount: 0.6 });
  const onScreen = useInView(stageRef);
  const [amt, setAmt] = useState(0);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('1234567.89');
  // The first text: onFormattedValueChange does not fire on mount.
  const [text, setText] = useState(() => formatValue(value, { locale, decimalMaxLength: 2 }));
  const [caret, setCaret] = useState<number>();
  const pending = useRef<{ data: string; type: string; pasted?: boolean } | null>(null);
  const shown = text || '0';
  const pos = Math.max(0, Math.min(shown.length, caret ?? shown.length));

  // The unattended loop, only while the field is on screen: Torph morphs off screen too.
  useEffect(() => {
    const input = inputRef.current;
    if (!input || reduce || !onScreen) return;
    return startTypingLoop(input, { sequence: WHY_SEQUENCE });
  }, [reduce, onScreen]);

  // Native listeners in the CAPTURE phase, so they run before Numora's own.
  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;
    const onBefore = (e: Event) => {
      const ev = e as InputEvent;
      const input = ev.target as HTMLInputElement;
      if (!(input instanceof HTMLInputElement)) return;
      pending.current = { data: ev.data ?? '', type: ev.inputType };
      const before = input.value;
      const data = ev.data;
      if (data && data.length === 1) {
        // A refused keystroke leaves the value as it was.
        setTimeout(() => {
          if (input.value !== before) return;
          onLog({
            numora: /\d/.test(data)
              ? `refused "${data}": 2 decimals max`
              : `refused "${data}": not a number`,
            torph: 'nothing to morph, text unchanged',
          });
        }, 0);
      }
    };
    const onPaste = (e: Event) => {
      const clip = (e as ClipboardEvent).clipboardData?.getData('text') ?? '';
      pending.current = { data: clip, type: 'insertFromPaste', pasted: true };
    };
    field.addEventListener('beforeinput', onBefore, true);
    field.addEventListener('paste', onPaste, true);
    return () => {
      field.removeEventListener('beforeinput', onBefore, true);
      field.removeEventListener('paste', onPaste, true);
    };
  }, [onLog]);

  const onFormatted = (next: string) => {
    const p = pending.current;
    pending.current = null;
    setText(next);
    const c = inputRef.current?.selectionStart ?? undefined;
    setCaret(c);
    const seps = [...next].filter((ch) => ch === group || ch === ' ').length;
    const first = p
      ? p.pasted
        ? 'paste stripped to digits'
        : /^[kmbt]$/i.test(p.data)
          ? `"${p.data}" expanded into zeros`
          : p.type.startsWith('delete')
            ? 'deleted, groups re-formed'
            : `accepted "${p.data}", ${seps} separator${seps === 1 ? '' : 's'}`
      : 'reformatted without a keystroke';
    onLog({ numora: first, torph: `caret ${c ?? '–'}: digits move, Classic plays` });
  };

  // The reader's caret, followed live (arrows and clicks too).
  useEffect(() => {
    const onSel = () => {
      const el = inputRef.current;
      if (el && document.activeElement === el) setCaret(el.selectionStart ?? undefined);
    };
    document.addEventListener('selectionchange', onSel);
    return () => document.removeEventListener('selectionchange', onSel);
  }, []);

  const e = useSpring(0, EXPLODE);
  const rotX = useTransform(e, (v) => v * 58);
  const rotZ = useTransform(e, (v) => v * -14);
  const yTop = useTransform(e, (v) => v * -84);
  const yBot = useTransform(e, (v) => v * 84);
  const plate = useTransform(e, (v) => Math.max(0, Math.min(1, v)));
  useMotionValueEvent(e, 'change', (v) => setOpen(v > 0.03));

  const setApart = useCallback(
    (v: number) => {
      setAmt(v);
      if (reduce) e.jump(v);
      else e.set(v);
    },
    [e, reduce]
  );

  // The entrance: seen once, the field opens by itself so the first look teaches.
  useEffect(() => {
    if (!seen) return;
    const t = setTimeout(() => setApart(1), reduce ? 0 : TIMING.explodeDelay);
    return () => clearTimeout(t);
  }, [seen, reduce, setApart]);

  const ink = open || xray;
  const textClass =
    'relative mx-5 h-full font-[700] text-[clamp(1.5rem,7cqw,3.25rem)] leading-none tracking-[-0.02em] tabular-nums';
  const morphLocale = { locale };

  return (
    <div>
      <div ref={stageRef} className="relative mx-auto h-[250px] w-full max-w-[680px] sm:h-[270px]">
        <motion.div
          className="absolute inset-x-6 inset-y-0 sm:inset-x-0"
          // No perspective and no translateZ: Torph's glyph measurements only hold under an
          // affine transform, so the layers part along y inside the tilted plane.
          style={{ rotateX: rotX, rotateZ: rotZ }}
        >
          {/* Bottom layer: Torph draws and morphs. */}
          <motion.div
            style={{ y: yBot }}
            className="@container pointer-events-none absolute inset-x-0 top-1/2 -mt-14 h-28"
            aria-hidden="true"
          >
            <div className={`absolute inset-0 rounded-[24px] ${surface}`} />
            <motion.div
              className="absolute inset-0 rounded-[24px]"
              style={{ opacity: plate, background: `color-mix(in oklch, ${TEAL} 22%, #111)` }}
            />
            <div className={`${textClass} flex items-center`}>
              <span className="whitespace-pre" style={{ color: ink ? TEAL : '#fff' }}>
                <TextMorph cursorIndex={caret} ease={GLIDE} {...morphLocale}>
                  {shown}
                </TextMorph>
              </span>
            </div>
          </motion.div>

          {/* Top layer: the real input. Its text only shows when pulled apart or X-rayed. */}
          <motion.div
            style={{ y: yTop }}
            className="@container absolute inset-x-0 top-1/2 -mt-14 h-28 rounded-[24px] has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-white/70"
          >
            <motion.div
              className="absolute inset-0 rounded-[24px]"
              style={{ opacity: plate, background: `color-mix(in oklch, ${BLUE} 22%, #111)` }}
            />
            <div ref={fieldRef} className={`${textClass} flex items-center`}>
              <span
                aria-hidden="true"
                className="pointer-events-none whitespace-pre"
                style={{ color: ink ? BLUE : 'transparent' }}
              >
                {shown.slice(0, pos)}
                <span className="relative inline-block h-[1em] w-0 align-middle">
                  <span
                    className="absolute top-0 left-[-1.5px] h-full w-[3px] rounded-full"
                    style={{ background: YELLOW }}
                  />
                </span>
                {shown.slice(pos)}
              </span>
              {/* The yellow bar above stands in for the caret, so it shows while the loop types. */}
              <NumoraInput
                ref={inputRef}
                aria-label="Number, drawn in two layers"
                value={value}
                onValueChange={({ value: v }) => setValue(v)}
                onFormattedValueChange={onFormatted}
                formatOn="change"
                locale={locale}
                decimalMaxLength={2}
                allowCompactNotation
                spellCheck={false}
                autoComplete="off"
                className={`${demoOverlayInput} cursor-text caret-transparent selection:bg-white/25`}
              />
            </div>
          </motion.div>
        </motion.div>
      </div>

      <div className="mx-auto mt-2 flex max-w-[680px] flex-wrap items-center gap-x-4 gap-y-2">
        <label htmlFor={sliderId} className="font-[620] text-[15px]">
          Distance
        </label>
        <input
          id={sliderId}
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={amt}
          onChange={(ev) => setApart(Number(ev.target.value))}
          className="h-11 min-w-[160px] flex-1 cursor-pointer accent-white"
        />
        <button
          type="button"
          onClick={() => setApart(amt > 0.5 ? 0 : 1)}
          className={`${pill} bg-white text-[#111]`}
        >
          {amt > 0.5 ? 'Put back' : 'Pull apart'} {amt > 0.5 ? '↓' : '↔'}
        </button>
        <button
          type="button"
          aria-pressed={xray}
          onClick={onXray}
          className={`${pill} ${xray ? 'bg-(--blue) text-[#111]' : `${surface} text-white`}`}
          style={{ '--blue': BLUE } as CSSProperties}
        >
          X-ray <kbd className="ml-2 font-[700] text-[13px] opacity-70">X</kbd>
        </button>
      </div>
      <p className="mx-auto mt-3 min-h-[2.8em] max-w-[680px] text-[15px] text-white/70 leading-snug">
        <span style={{ color: BLUE }}>Blue</span> is the real input and the yellow bar is its caret.{' '}
        <span style={{ color: TEAL }}>Teal</span> is Torph's copy of the same text. Type in the
        field and both follow. X-ray shows both without pulling them apart.
      </p>
    </div>
  );
}

/* ───────────── Act 3 pieces ───────────── */

function SpecimenRow({
  entry,
  text,
  locale,
  active,
  reduced,
  onPick,
}: {
  entry: Entry;
  text: string;
  locale: string;
  active: boolean;
  reduced: boolean;
  onPick: () => void;
}) {
  return (
    <li className="grid gap-x-6 border-white/10 border-t py-3 md:grid-cols-[12rem_minmax(0,1fr)] md:items-center">
      <button
        type="button"
        onClick={onPick}
        aria-pressed={active}
        aria-label={`${entry.verb}: draw the sentence's number with ${entry.name}`}
        className="flex min-h-11 cursor-pointer flex-col justify-center rounded-xl text-left outline-none transition-[scale] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-white active:scale-[0.97] motion-reduce:transition-none"
      >
        <span className="font-[620] text-[15px] tracking-[-0.01em]" style={{ color: entry.color }}>
          {entry.name} {active && <span aria-hidden="true">★</span>}
        </span>
        <span className="text-[13px] text-white/50 tabular-nums">
          {entry.verb}
          {active ? ' · in the sentence' : ''}
        </span>
      </button>
      <div className="@container min-w-0">
        <div
          className="flex h-[1.3em] items-center whitespace-pre leading-none tracking-[-0.03em] tabular-nums"
          style={
            {
              color: entry.color,
              fontWeight: entry.weight,
              fontSize: `min(5.5rem, calc(96cqw / ${ROW_EM}))`,
            } as CSSProperties
          }
          aria-hidden="true"
        >
          <TextMorph
            plugins={entry.plugins}
            ease={reduced ? FAST_EASE : MORPH_EASE}
            locale={locale}
          >
            {text || '0'}
          </TextMorph>
        </div>
      </div>
    </li>
  );
}

/* ───────────── Page ───────────── */

export function TorphPluginsPage() {
  const reduced = useReducedMotion() ?? false;
  const inputId = useId();
  const whyId = useId();
  const specId = useId();
  const heroRef = useRef<HTMLElement>(null);
  const wrapRef = useRef<HTMLSpanElement>(null);
  const whyRef = useRef<HTMLElement>(null);
  const scrollAnim = useRef<AnimationPlaybackControls | null>(null);

  // The one shared number every act draws.
  const [value, setValue] = useState('1234567.89');
  const [text, setText] = useState('1,234,567.89');
  // The second line answers the finished number, not every key on the way to it.
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), TIMING.phraseSettle);
    return () => clearTimeout(t);
  }, [value]);
  const [verbIdx, setVerbIdx] = useState(0);
  const [localeIdx, setLocaleIdx] = useState(0);
  const [focused, setFocused] = useState(false);
  const [xray, setXray] = useState(false);
  const [log, setLog] = useState<Log>({ numora: 'waiting for a keystroke', torph: 'idle' });
  const [junk, setJunk] = useState<{ id: number; chars: string[] } | null>(null);
  const [size, setSize] = useState({ w: 1440, h: 800 });

  const entry = ENTRIES[verbIdx];
  const locale = LOCALES[localeIdx];
  const heroInView = useInView(heroRef, { amount: 0.2, initial: true });
  // Torph morphs off screen too. Sections out of sight keep their last text and catch up
  // once, when they come back.
  const whyNear = useInView(whyRef, { margin: '200px 0px' });
  // The rows already show the number eight times; the pill would only sit on top of them.
  const rowsRef = useRef<HTMLUListElement>(null);
  const rowsInView = useInView(rowsRef, { margin: '0px 0px -60% 0px' });
  const rowsNear = useInView(rowsRef, { margin: '200px 0px' });
  const heroSeen = useRef(true);
  heroSeen.current = heroInView;
  const junkTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const junkId = useRef(0);
  const restore = useRef<{ s: number; e: number } | null>(null);

  const getInput = useCallback(() => wrapRef.current?.querySelector('input') ?? null, []);

  // The hero's size: the type is scaled so the longest number still fits one line.
  useLayoutEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sized for the longest number, never for the current one: Torph measures glyphs in px,
  // so a size change in the same commit as a text change sends them to the wrong place.
  // A phone cannot fit the whole first line at a readable size, so the currency word gets
  // its own line there. Both layouts are fixed: nothing wraps because the number grew.
  const narrow = size.w < 640;
  const lineEm = narrow ? HERO_NARROW_EM : HERO_LINE_EM;
  const fs = Math.max(24, Math.min(size.w * 0.13, (size.h - 144) * 0.18, (size.w * 0.88) / lineEm));

  /* ── scrolling by spring ── */
  const scrollToY = useCallback(
    (y: number) => {
      scrollAnim.current?.stop();
      if (reduced) {
        window.scrollTo({ top: y, behavior: 'instant' });
        return;
      }
      scrollAnim.current = animate(window.scrollY, y, {
        ...SCROLL,
        // 'instant': the site sets scroll-behavior: smooth, which would re-ease every frame.
        onUpdate: (v) => window.scrollTo({ top: v, behavior: 'instant' }),
      });
    },
    [reduced]
  );
  useEffect(() => {
    // The reader's own scroll always wins over the spring.
    const stop = () => scrollAnim.current?.stop();
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    for (const ev of events) window.addEventListener(ev, stop, { passive: true });
    return () => {
      for (const ev of events) window.removeEventListener(ev, stop);
      scrollAnim.current?.stop();
    };
  }, []);
  const toHero = useCallback(() => scrollToY(0), [scrollToY]);
  const toWhy = useCallback(() => {
    const el = whyRef.current;
    if (el) scrollToY(Math.max(0, el.offsetTop - 80));
  }, [scrollToY]);

  /* ── plugins cannot change on a mounted TextMorph (configure() is "all but plugins"),
        so a new verb remounts the field. Focus and caret are put back afterwards. ── */
  const pickEntry = useCallback(
    (i: number) => {
      const input = getInput();
      if (input && document.activeElement === input) {
        restore.current = { s: input.selectionStart ?? 0, e: input.selectionEnd ?? 0 };
      }
      setVerbIdx(i);
    },
    [getInput]
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the field remounts
  useLayoutEffect(() => {
    const r = restore.current;
    restore.current = null;
    const input = getInput();
    if (!r || !input) return;
    input.focus({ preventScroll: true });
    input.setSelectionRange(r.s, r.e);
  }, [verbIdx]);

  // Fidget prototype: when a ghost leaves, its characters fall onto the hero's floor and stay.
  const pileRef = useRef<RefusePileHandle>(null);
  const junkRef = useRef<HTMLSpanElement>(null);
  const junkChars = useRef<string[]>([]);
  const dropJunk = useCallback(() => {
    const chars = junkChars.current;
    junkChars.current = [];
    if (chars.length) pileRef.current?.drop(chars, junkRef.current?.getBoundingClientRect());
  }, []);

  const showJunk = useCallback(
    (chars: string[]) => {
      if (chars.length === 0) return;
      dropJunk(); // a ghost still on screen is replaced: its characters fall now
      junkChars.current = chars;
      junkId.current += 1;
      setJunk({ id: junkId.current, chars });
      clearTimeout(junkTimer.current);
      junkTimer.current = setTimeout(() => {
        dropJunk();
        setJunk(null);
      }, TIMING.junkLife);
    },
    [dropJunk]
  );

  // Native listeners in the CAPTURE phase on the wrapper, so they run before Numora's own.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const onBefore = (e: Event) => {
      const ev = e as InputEvent;
      const input = ev.target as HTMLInputElement;
      if (!(input instanceof HTMLInputElement)) return;
      const before = input.value;
      const data = ev.data;
      if (data && data.length === 1) {
        // A refused keystroke leaves the value as it was (Numora prevents default on accepted ones too).
        setTimeout(() => {
          if (input.value !== before) return;
          showJunk([data]);
        }, 0);
      }
    };
    const onPaste = (e: Event) => {
      const clip = (e as ClipboardEvent).clipboardData?.getData('text') ?? '';
      showJunk(rejectedChars(clip));
    };
    wrap.addEventListener('beforeinput', onBefore, true);
    wrap.addEventListener('paste', onPaste, true);
    return () => {
      wrap.removeEventListener('beforeinput', onBefore, true);
      wrap.removeEventListener('paste', onPaste, true);
    };
  }, [showJunk]);

  // The unattended loop. Any touch ends it for good (the reader's hands are on it now).
  useEffect(() => {
    if (reduced) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let vi = 0;
    let ci = 0;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    const tick = () => {
      if (stopped) return;
      // Off screen, nobody is watching the sentence: hold instead of morphing the whole page.
      if (!heroSeen.current) {
        timer = setTimeout(tick, 400);
        return;
      }
      const input = getInput();
      if (!input) {
        timer = setTimeout(tick, 300);
        return;
      }
      const target = SEQUENCE[vi];
      const char = target[ci];
      if (ci === 0) input.setSelectionRange(0, input.value.length);
      else input.setSelectionRange(input.value.length, input.value.length);
      const before = new InputEvent('beforeinput', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: char,
      });
      input.dispatchEvent(before);
      if (!before.defaultPrevented) {
        setter?.call(input, ci === 0 ? char : input.value + char);
        input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
      }
      ci += 1;
      if (ci < target.length) {
        timer = setTimeout(tick, TIMING.loopKey);
      } else {
        ci = 0;
        vi = (vi + 1) % SEQUENCE.length;
        timer = setTimeout(tick, TIMING.loopHold);
      }
    };
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      for (const ev of ['pointerdown', 'keydown', 'focusin']) window.removeEventListener(ev, stop);
    };
    for (const ev of ['pointerdown', 'keydown', 'focusin']) window.addEventListener(ev, stop);
    timer = setTimeout(tick, TIMING.loopStart);
    return stop;
  }, [reduced, getInput]);

  // `?` jumps to the explanation (Numora refuses the character, so it never lands in the field).
  // `X` toggles the X-ray from anywhere outside a text field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '?') {
        e.preventDefault();
        toWhy();
        return;
      }
      if (e.key.toLowerCase() !== 'x' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      setXray((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toWhy]);

  const tr = reduced ? NONE : SPRING;
  const enter = (i: number) => ({
    initial: reduced ? false : ({ opacity: 0, y: 32 } as const),
    animate: { opacity: 1, y: 0 },
    transition: reduced
      ? NONE
      : {
          ...SPRING,
          stiffness: 260,
          damping: 26,
          delay: TIMING.enterDelay + i * TIMING.enterStagger,
        },
  });
  const reveal = {
    // Opacity only: Torph measures over several frames, and a section still sliding under it
    // sends new glyphs to the wrong place.
    initial: reduced ? false : ({ opacity: 0 } as const),
    whileInView: { opacity: 1 },
    viewport: { once: true, margin: '0px 0px -12% 0px' },
    transition: reduced ? NONE : REVEAL,
  };
  // From the settled value: the word must not morph while the number's width is moving it.
  const whyLog = useHeld(log, whyNear);
  const rowText = useHeld(text, rowsNear);
  // The rows type by themselves while they are on screen, so every plugin is seen moving.
  // Until the loop's first key they show the sentence's number.
  const rowsSeen = useInView(rowsRef);
  const [rowTyped, setRowTyped] = useState<string | null>(null);
  useEffect(() => {
    if (reduced || !rowsSeen) return;
    let vi = 0;
    let ci = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const target = ROW_SEQUENCE[vi];
      ci += 1;
      setRowTyped(target.slice(0, ci));
      if (ci < target.length) {
        timer = setTimeout(tick, TIMING.loopKey);
      } else {
        ci = 0;
        vi = (vi + 1) % ROW_SEQUENCE.length;
        timer = setTimeout(tick, TIMING.loopHold);
      }
    };
    timer = setTimeout(tick, TIMING.loopHold);
    return () => clearTimeout(timer);
  }, [reduced, rowsSeen]);
  const rowShown =
    rowTyped === null || reduced
      ? rowText
      : formatValue(rowTyped, { locale: locale.tag, decimalMaxLength: 2 });
  const noun = settled === '1' ? locale.one : locale.many;

  return (
    <div
      className="min-h-dvh w-full overflow-x-clip bg-[#111] pb-[120px] font-allo text-white antialiased [font-synthesis:none]"
      style={{ '--accent': entry.color } as CSSProperties}
    >
      <label htmlFor={inputId} className="sr-only">
        Amount
      </label>

      {/* ───────── Act 1: the sentence ───────── */}
      <section ref={heroRef} className="relative h-dvh w-full" aria-label="The number">
        <RefusePile ref={pileRef} reduced={reduced} />
        <main
          className="absolute inset-x-0 top-0 flex items-center justify-center px-[5vw]"
          style={{ bottom: 144 }}
        >
          <div
            // Left-anchored inside a fixed-width block: Torph animates each number's width, and a
            // centred line would slide every word (and Torph's own measurements) on each key.
            className="flex flex-wrap items-center justify-start gap-x-[0.26em] text-left font-[650] leading-none tracking-[-0.025em] [font-variant-numeric:tabular-nums]"
            style={{ fontSize: fs, width: `min(100%, ${lineEm}em)` }}
          >
            <motion.span {...enter(0)}>
              <Word
                onClick={() => pickEntry((verbIdx + 1) % ENTRIES.length)}
                label={`${entry.verb}: Torph plugin ${entry.name}. Press for the next plugin and colour`}
              >
                <TextMorph ease={MORPH_EASE}>{entry.verb}</TextMorph>
              </Word>
            </motion.span>

            <motion.span {...enter(1)} className="relative inline-flex">
              <span
                ref={wrapRef}
                onFocusCapture={() => setFocused(true)}
                onBlurCapture={() => setFocused(false)}
                className={`relative inline-flex h-[1.15em] min-w-[0.6em] cursor-text items-center overflow-x-clip text-(--accent) transition-[color] duration-200 motion-reduce:transition-none`}
              >
                <TorphField
                  key={entry.name}
                  id={inputId}
                  plugins={entry.plugins}
                  value={value}
                  onValueChange={({ value: v }) => setValue(v)}
                  onFormattedValueChange={setText}
                  formatOn="change"
                  locale={locale.tag}
                  decimalMaxLength={2}
                  allowCompactNotation
                  spellCheck={false}
                  autoComplete="off"
                  className="caret-(--accent) selection:bg-(--accent)/30"
                />
                {/* The rest line, and the focus line that springs out to the number's own width. */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-[0.1em] h-[0.04em] rounded-full bg-(--accent) opacity-25"
                />
                <motion.span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-[0.1em] h-[0.04em] origin-left rounded-full bg-(--accent)"
                  initial={false}
                  animate={{ scaleX: focused ? 1 : 0 }}
                  transition={reduced ? NONE : FOCUS_LINE}
                />
              </span>

              {/* Pasted or typed junk: struck through beside the number, then it springs away. */}
              <span
                ref={junkRef}
                aria-hidden="true"
                className="pointer-events-none absolute top-full right-0 z-10 flex -translate-y-[0.3em] gap-[0.04em] text-[0.26em] text-white/55"
              >
                <AnimatePresence>
                  {junk?.chars.map((c, i) => (
                    <motion.span
                      key={`${junk.id}-${i}`}
                      className="inline-block line-through decoration-[oklch(0.682_0.254_25.1)] decoration-[0.12em]"
                      initial={reduced ? false : { opacity: 0, y: -8, scale: 0.8 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={
                        reduced ? { opacity: 0 } : { opacity: 0, y: 26, rotate: i % 2 ? 12 : -12 }
                      }
                      transition={reduced ? NONE : { ...SPRING, delay: i * 0.03 }}
                    >
                      {c}
                    </motion.span>
                  ))}
                </AnimatePresence>
              </span>
            </motion.span>

            {narrow && <span aria-hidden="true" className="h-0 basis-full" />}

            <motion.span {...enter(2)}>
              <Word
                onClick={() => setLocaleIdx((i) => (i + 1) % LOCALES.length)}
                label={`${noun}: locale ${locale.tag}, grouped like ${locale.note}. Press for the next locale`}
              >
                <TextMorph ease={MORPH_EASE}>{noun}</TextMorph>
              </Word>
            </motion.span>

            {/* A fixed break: the second line never moves up or down as the number grows. */}
            <span aria-hidden="true" className="h-0 basis-full" />

            <motion.span {...enter(3)} className="text-white/45">
              <span className="inline-flex h-[1.15em] items-center whitespace-pre">
                <TextMorph ease={MORPH_EASE}>that's</TextMorph>
              </span>
            </motion.span>

            <motion.span {...enter(4)} className="text-white/45">
              <span
                className="inline-flex h-[1.15em] items-center whitespace-pre"
                aria-live="polite"
              >
                <TextMorph ease={MORPH_EASE}>{magnitude(settled)}</TextMorph>
              </span>
            </motion.span>

            <motion.span {...enter(5)}>
              <TipHeart reduced={reduced} onTip={(step) => setValue((v) => addTo(v, step))} />
            </motion.span>
          </div>
        </main>

        <footer className="absolute inset-x-0 bottom-24 flex flex-wrap justify-center gap-x-5 px-6 text-[13px] text-white/50">
          <Hint k="⌘ V" t="paste anything" />
          <Hint k="k m b" t="thousand, million, billion" />
          <Hint k="press a word" t="new plugin or locale" />
          <button
            type="button"
            onClick={toWhy}
            aria-label="Why it moves: what Numora and Torph did on the last keystroke"
            className="inline-flex h-10 min-w-10 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 font-[620] text-white/50 outline-none transition-[color,scale] duration-150 ease-out focus-visible:text-white active:scale-[0.94] motion-reduce:transition-none [@media(hover:hover)]:hover:text-white"
          >
            ? <span aria-hidden="true">↓</span>
          </button>
        </footer>
      </section>

      {/* ───────── Act 2: why it moves ───────── */}
      <motion.section
        ref={whyRef}
        {...reveal}
        aria-labelledby={whyId}
        className="mx-auto mt-24 w-full max-w-[1040px] px-5 sm:mt-32"
      >
        <Heading
          id={whyId}
          n="01"
          symbol="↔"
          color={TEAL}
          title="Why it moves"
          sentence="The number above is two layers. Numora owns the typing, Torph owns the drawing, and Numora tells Torph where your caret is."
        />

        <div className="mt-8" aria-live="polite">
          <p className="font-[560] text-[13px] text-white/60">The last keystroke</p>
          <p className="mt-1 flex min-w-0 gap-3 overflow-hidden whitespace-pre font-[620] text-[15px] tabular-nums">
            <span className="w-14 shrink-0" style={{ color: BLUE }}>
              Numora
            </span>
            <span className="text-white/80">
              <TextMorph ease={MORPH_EASE}>{whyLog.numora}</TextMorph>
            </span>
          </p>
          <p className="mt-1 flex min-w-0 gap-3 overflow-hidden whitespace-pre font-[620] text-[15px] tabular-nums">
            <span className="w-14 shrink-0" style={{ color: TEAL }}>
              Torph
            </span>
            <span className="text-white/80">
              <TextMorph ease={MORPH_EASE}>{whyLog.torph}</TextMorph>
            </span>
          </p>
        </div>

        <div className="mt-10">
          <Exploded
            locale={locale.tag}
            group={locale.group}
            onLog={setLog}
            xray={xray}
            onXray={() => setXray((v) => !v)}
            reduce={reduced}
          />
        </div>
      </motion.section>

      {/* ───────── Act 3: the specimen ───────── */}
      <motion.section
        {...reveal}
        aria-labelledby={specId}
        className="mx-auto mt-32 w-full max-w-[1500px] px-5 sm:mt-40 md:px-10"
      >
        <div className="mx-auto max-w-[1040px] md:mx-0">
          <Heading
            id={specId}
            n="02"
            symbol="★"
            color={YELLOW}
            title="Plugins"
            sentence="The same number, drawn once per Torph plugin. Press a name to use that plugin in the sentence above."
          />
        </div>
        <ul ref={rowsRef} className="mt-8 border-white/10 border-b">
          {ENTRIES.map((en, i) => (
            <SpecimenRow
              key={en.name}
              entry={en}
              text={rowShown}
              locale={locale.tag}
              reduced={reduced}
              active={i === verbIdx}
              onPick={() => {
                pickEntry(i);
                toHero();
              }}
            />
          ))}
        </ul>
        <p className="mt-12 text-balance font-[650] text-[clamp(1.75rem,4vw,3rem)] leading-[1.05] tracking-[-0.025em]">
          Create your own Torph plugin!{' '}
          <a
            href="https://torph.dev/plugins"
            target="_blank"
            rel="noreferrer"
            className="whitespace-nowrap rounded-[0.15em] text-[#ffd60a] underline decoration-2 underline-offset-[0.18em] outline-none transition-[color] duration-150 ease-out focus-visible:ring-2 focus-visible:ring-white motion-reduce:transition-none [@media(hover:hover)]:hover:text-white"
          >
            torph.dev/plugins ↗
          </a>
        </p>
      </motion.section>

      {/* ───────── Now showing: the number, once the sentence has scrolled away ───────── */}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-30 flex justify-end px-4">
        <AnimatePresence>
          {!heroInView && !rowsInView && (
            <motion.button
              type="button"
              onClick={toHero}
              aria-label={`Back to the number, ${text || '0'}`}
              className="pointer-events-auto inline-flex h-11 max-w-[92vw] cursor-pointer items-center gap-2.5 whitespace-pre rounded-full bg-[#262626] px-5 font-[650] text-[17px] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-white"
              style={{ color: entry.color }}
              initial={reduced ? false : { opacity: 0, y: -16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.97 }}
              whileTap={reduced ? undefined : { scale: 0.96 }}
              transition={tr}
            >
              <span aria-hidden="true">{text || '0'}</span>
              <span aria-hidden="true" className="text-white/60">
                ↑
              </span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
