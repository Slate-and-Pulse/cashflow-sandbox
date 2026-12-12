import { useEffect, useState } from 'preact/hooks';
import {
  type CurrencyCode,
  minorUnitsToInputString,
  parseMoneyInputToCents,
} from '../../core/currencies';

export interface MoneyInputProps {
  valueCents: number;
  currency: CurrencyCode;
  allowNegative?: boolean;
  onChangeCents: (nextCents: number) => void;
  onEnterCommit?: () => void;
  id?: string;
  className?: string;
  ariaLabel?: string;
  testId?: string;
  placeholder?: string;
  enterKeyHint?: 'done' | 'next' | 'go' | 'send' | 'enter';
}

/**
 * Human-friendly monetary input that preserves the user's live typing draft
 * while focused (allowing empty fields, trailing decimal points like "12.",
 * EU commas, and US separators) without snapping or losing the caret.
 */
export function MoneyInput({
  valueCents,
  currency,
  allowNegative = false,
  onChangeCents,
  onEnterCommit,
  id,
  className = 'cf-input cf-num',
  ariaLabel,
  testId,
  placeholder,
  enterKeyHint = 'done',
}: MoneyInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => minorUnitsToInputString(valueCents, currency));

  // Keep formatted display synced when external state changes (Undo/Redo, preset load, currency swap)
  useEffect(() => {
    if (!focused) {
      setDraft(minorUnitsToInputString(valueCents, currency));
    }
  }, [valueCents, currency, focused]);

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '-' || trimmed === '+' || trimmed === '.' || trimmed === ',') {
      if (valueCents !== 0) onChangeCents(0);
      setDraft(minorUnitsToInputString(0, currency));
      return;
    }
    const parsed = parseMoneyInputToCents(trimmed, currency);
    if (parsed !== null) {
      const clamped = allowNegative ? parsed : Math.max(0, parsed);
      if (clamped !== valueCents) onChangeCents(clamped);
      setDraft(minorUnitsToInputString(clamped, currency));
    } else {
      setDraft(minorUnitsToInputString(valueCents, currency));
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={allowNegative ? 'text' : 'decimal'}
      enterKeyHint={enterKeyHint}
      autoComplete="off"
      spellcheck={false}
      class={className}
      aria-label={ariaLabel}
      data-testid={testId}
      placeholder={placeholder}
      value={focused ? draft : minorUnitsToInputString(valueCents, currency)}
      onFocus={(e) => {
        setFocused(true);
        setDraft(minorUnitsToInputString(valueCents, currency));
        // If current value is 0, select all so typing replaces 0 immediately
        if (valueCents === 0) {
          const inp = e.currentTarget as HTMLInputElement;
          requestAnimationFrame(() => {
            try {
              inp.select();
            } catch {
              // ignore
            }
          });
        }
      }}
      onInput={(e) => {
        const raw = (e.currentTarget as HTMLInputElement).value;
        setDraft(raw);
        const trimmed = raw.trim();
        if (trimmed === '') {
          if (valueCents !== 0) onChangeCents(0);
          return;
        }
        // Let the user finish typing a bare minus sign or trailing decimal point without snapping
        if (trimmed === '-' || trimmed === '+') return;
        const parsed = parseMoneyInputToCents(trimmed, currency);
        if (parsed !== null) {
          const clamped = allowNegative ? parsed : Math.max(0, parsed);
          if (clamped !== valueCents) {
            onChangeCents(clamped);
          }
        }
      }}
      onBlur={(e) => {
        setFocused(false);
        commitDraft((e.currentTarget as HTMLInputElement).value);
      }}
      onKeyDown={(e) => {
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') {
          commitDraft((e.currentTarget as HTMLInputElement).value);
          if (onEnterCommit) {
            e.preventDefault();
            onEnterCommit();
          } else {
            (e.currentTarget as HTMLInputElement).blur();
          }
        } else if (e.key === 'Escape') {
          setDraft(minorUnitsToInputString(valueCents, currency));
          setFocused(false);
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
    />
  );
}
