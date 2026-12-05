import { formatValue } from 'numora';
import { NumoraInput, type NumoraInputProps } from 'numora-react';
import { type Ref, useRef, useState } from 'react';
import { TextMorph, type TextMorphProps } from 'torph/react';
import { cn } from '@/lib/utils';
import { demoOverlayInput } from './DemoFrame';

const EASE = { stiffness: 400, damping: 30 };

type TorphFieldProps = NumoraInputProps & {
  ref?: Ref<HTMLInputElement>;
  /**
   * Pass Torph the caret only while the field has real focus. For a field the app rewrites
   * with a different number while the user is elsewhere: a caret left over from the last
   * edit would match the wrong digits.
   */
  focusedCaretOnly?: boolean;
  /**
   * Draw a caret after the text while a typing loop's simulated focus is on the field
   * (see `.demo-caret`). Pass `'hold'` for a Blur-mode field, where the caret waits for
   * the focus strip to settle.
   */
  demoCaret?: boolean | 'hold';
  /** Torph plugins for the display layer. Left out, Torph runs its default `classic()`. */
  plugins?: TextMorphProps['plugins'];
};

/**
 * A Numora field drawn by Torph. The real input sits on top with transparent text and keeps
 * the caret, selection and keyboard; the layer under it shows the same text and morphs it.
 * Renders the two layers only: the parent is the positioned box and sets the typography,
 * which the input inherits.
 */
export function TorphField({
  ref,
  focusedCaretOnly,
  demoCaret,
  plugins,
  className,
  onFormattedValueChange,
  ...props
}: TorphFieldProps) {
  const innerRef = useRef<HTMLInputElement | null>(null);
  // The first text: onFormattedValueChange does not fire on mount.
  const [text, setText] = useState(() =>
    formatValue(props.value ?? props.defaultValue ?? '', props)
  );
  const [caret, setCaret] = useState<number>();
  // Numora also takes `locale: true` (the browser's); Torph takes a tag only.
  const morphLocale = typeof props.locale === 'string' ? { locale: props.locale } : undefined;

  return (
    <>
      <span
        aria-hidden="true"
        className={cn('pointer-events-none whitespace-pre', demoCaret && 'flex items-center')}
      >
        {/* The caret tells Torph where the edit was, so digits move instead of renumbering. */}
        <TextMorph cursorIndex={caret} ease={EASE} plugins={plugins} {...morphLocale}>
          {text || '0'}
        </TextMorph>
        {demoCaret && (
          <span className="demo-caret" data-hold={demoCaret === 'hold' ? '' : undefined} />
        )}
      </span>
      <NumoraInput
        {...props}
        ref={(el) => {
          innerRef.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        // Every rewrite of the field: typing, the focus strip, the blur regroup, a new value.
        onFormattedValueChange={(next) => {
          const el = innerRef.current;
          const hasCaret = el && (!focusedCaretOnly || document.activeElement === el);
          setCaret(hasCaret ? (el.selectionStart ?? undefined) : undefined);
          setText(next);
          onFormattedValueChange?.(next);
        }}
        className={cn(demoOverlayInput, className)}
      />
    </>
  );
}
