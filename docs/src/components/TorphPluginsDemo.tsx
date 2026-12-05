import { type CSSProperties, useId, useRef, useState } from 'react';
import { classic, scale } from 'torph';
import { blur } from 'torph/plugins/blur';
import { flap } from 'torph/plugins/flap';
import { mask } from 'torph/plugins/mask';
import { odometer } from 'torph/plugins/odometer';
import { slot } from 'torph/plugins/slot';
import { squash } from 'torph/plugins/squash';
import { trend } from 'torph/plugins/trend';
import type { TextMorphProps } from 'torph/react';
import { useTypingLoop } from '@/hooks/use-typing-loop';
import { CodeBlock } from './CodeBlock';
import { TorphField } from './TorphField';

type PluginExample = {
  name: string;
  plugins: NonNullable<TextMorphProps['plugins']>;
  /** The import line for the plugin, as the reader would write it. */
  importLine: string;
  /** The `plugins` value, as source. */
  source: string;
  /** The plugin's colour on the stage: its pill and its number. */
  color: string;
};

// The colours are the Allo specimen page's palette (allo.joshpuckett.me); Trend is white, so
// its own green and red flashes read. Built once: Torph matches plugins by name and options, but a stable array costs nothing.
const EXAMPLES: PluginExample[] = [
  {
    name: 'Blur',
    color: 'oklch(0.671 0.188 251.5)',
    plugins: [blur()],
    importLine: `import { blur } from 'torph/plugins/blur'`,
    source: '[blur()]',
  },
  {
    name: 'Mask',
    color: 'oklch(0.797 0.188 181.6)',
    plugins: [mask({ letters: true })],
    importLine: `import { mask } from 'torph/plugins/mask'`,
    source: '[mask({ letters: true })]',
  },
  {
    name: 'Slot',
    color: 'oklch(0.762 0.204 57.1)',
    plugins: [slot()],
    importLine: `import { slot } from 'torph/plugins/slot'`,
    source: '[slot()]',
  },
  {
    name: 'Odometer',
    color: 'oklch(0.885 0.204 94.9)',
    plugins: [odometer()],
    importLine: `import { odometer } from 'torph/plugins/odometer'`,
    source: '[odometer()]',
  },
  {
    name: 'Flap',
    color: 'oklch(0.682 0.254 25.1)',
    // The default drum starts with the alphabet; a number field flips through digits only.
    plugins: [flap({ glyphs: '0123456789' })],
    importLine: `import { flap } from 'torph/plugins/flap'`,
    source: "[flap({ glyphs: '0123456789' })]",
  },
  {
    name: 'Squash',
    color: 'oklch(0.756 0.306 147)',
    plugins: [squash()],
    importLine: `import { squash } from 'torph/plugins/squash'`,
    source: '[squash()]',
  },
  {
    name: 'Scale',
    color: 'oklch(0.678 0.315 322.4)',
    plugins: [classic(), scale()],
    importLine: `import { classic, scale } from 'torph'`,
    source: '[classic(), scale()]',
  },
  {
    name: 'Trend',
    color: 'oklch(1 0 0)',
    plugins: [trend()],
    importLine: `import { trend } from 'torph/plugins/trend'`,
    source: '[trend()]',
  },
];

/** The stage behind the playground: one flat near-black, as on the Allo specimen page. */
const STAGE = '#111';

/**
 * The field for one plugin. Keyed by plugin, so each gets a fresh morph and typing loop.
 * The number is the loudest thing on the stage: Allo Bold, in the plugin's colour.
 */
function PluginField({ plugins }: Pick<PluginExample, 'plugins'>) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState('1234567');

  useTypingLoop(inputRef);

  return (
    <div className="@container rounded-[20px] bg-white/[0.06] px-5 pt-3.5 pb-4 transition-shadow duration-150 has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-(--accent)">
      <label htmlFor={inputId} className="block font-[560] text-[13px] text-white/45">
        Amount
      </label>
      {/* 1.3em tall: room for the plugins that move a digit past its line. */}
      <div className="relative flex h-[1.3em] w-full cursor-text items-center overflow-hidden text-left font-[700] text-(--accent) text-[clamp(1.75rem,13cqw,3.5rem)] leading-none tracking-[-0.02em] tabular-nums">
        <TorphField
          id={inputId}
          ref={inputRef}
          plugins={plugins}
          value={value}
          onValueChange={({ value }) => setValue(value)}
          formatOn="change"
          decimalMaxLength={2}
          thousandSeparator=","
          className="caret-(--accent)"
        />
      </div>
    </div>
  );
}

/**
 * One Torph overlay field, with the plugin that draws it switchable live. `vanilla` shows
 * the snippet for the `TextMorph` class; the field itself is the React one on both pages,
 * since the plugins and their motion are the same.
 */
export function TorphPluginsDemo({ vanilla = false }: { vanilla?: boolean }) {
  const [active, setActive] = useState(EXAMPLES[0].name);
  const example = EXAMPLES.find((item) => item.name === active) ?? EXAMPLES[0];

  return (
    <div className="not-prose mx-auto my-8 flex w-full max-w-lg flex-col gap-3">
      <div
        className="flex flex-col gap-4 rounded-[28px] p-4 font-allo"
        style={{ backgroundColor: STAGE, '--accent': example.color } as CSSProperties}
      >
        <fieldset className="grid grid-cols-4 gap-1">
          <legend className="sr-only">Plugin</legend>
          {EXAMPLES.map(({ name, color }) => (
            <button
              key={name}
              type="button"
              aria-pressed={name === active}
              onClick={() => setActive(name)}
              style={{ '--pill': color, '--tw-ring-offset-color': STAGE } as CSSProperties}
              // Each pill wears its plugin's colour; the chosen one fills with it.
              className="h-10 cursor-pointer rounded-full px-2 font-[620] text-(--pill) text-[15px] outline-none transition-[background-color,color,scale] duration-150 ease-[cubic-bezier(0.2,0,0,1)] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 active:scale-[0.96] aria-pressed:bg-(--pill) aria-pressed:text-[#111] motion-reduce:transition-none [@media(hover:hover)]:not-aria-pressed:hover:bg-white/[0.08]"
            >
              {name}
            </button>
          ))}
        </fieldset>
        <PluginField key={example.name} plugins={example.plugins} />
      </div>
      <CodeBlock language={vanilla ? 'ts' : 'tsx'}>
        {vanilla
          ? `${example.importLine}

const morph = new TextMorph({
  element: display,
  plugins: ${example.source},
})`
          : `${example.importLine}

<TextMorph cursorIndex={caret} plugins={${example.source}}>
  {formatted || '0'}
</TextMorph>`}
      </CodeBlock>
    </div>
  );
}
