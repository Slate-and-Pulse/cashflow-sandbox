import { useEffect, useState } from 'preact/hooks';
import {
  type CurrencyCode,
  minorUnitsToInputString,
  parseMoneyInputToCents,
} from '../../core/currencies';
import {
  createId,
  type LifeEvent,
  PRO_MAX_HORIZON_MONTHS,
} from '../../core/schema';
import { ModalDialog } from '../components/ModalDialog';

export interface LifeEventDialogProps {
  open: boolean;
  initialEvent: LifeEvent | null;
  horizonMonths: number;
  currency: CurrencyCode;
  onSave: (event: LifeEvent) => void;
  onDelete?: (eventId: string) => void;
  onClose: () => void;
}

interface EventPreset {
  name: string;
  label: string;
  startMonth: number;
  durationMonths: number;
  monthlyIncomeDeltaCents: number;
  monthlySpendDeltaCents: number;
  oneTimeDeltaCents: number;
}

function getPresets(currency: CurrencyCode): EventPreset[] {
  const s = (usdCents: number) =>
    currency === 'JPY' ? Math.round(usdCents * 1.5) : currency === 'PLN' ? Math.round(usdCents * 3.8) : usdCents;
  return [
    {
      name: '4-Month Sabbatical',
      label: '4-Month Sabbatical',
      startMonth: 9,
      durationMonths: 4,
      monthlyIncomeDeltaCents: -s(500000),
      monthlySpendDeltaCents: -s(40000),
      oneTimeDeltaCents: 0,
    },
    {
      name: 'Car Down Payment',
      label: 'Car Down Payment',
      startMonth: 5,
      durationMonths: 1,
      monthlyIncomeDeltaCents: 0,
      monthlySpendDeltaCents: 0,
      oneTimeDeltaCents: -s(800000),
    },
    {
      name: 'Loan Paid Off',
      label: 'Loan Paid Off',
      startMonth: 14,
      durationMonths: 36,
      monthlyIncomeDeltaCents: 0,
      monthlySpendDeltaCents: -s(39000),
      oneTimeDeltaCents: 0,
    },
    {
      name: 'Parental Leave',
      label: 'Parental Leave',
      startMonth: 7,
      durationMonths: 6,
      monthlyIncomeDeltaCents: -s(220000),
      monthlySpendDeltaCents: s(35000),
      oneTimeDeltaCents: -s(250000),
    },
    {
      name: 'Rent Increase',
      label: 'Rent Increase',
      startMonth: 12,
      durationMonths: 48,
      monthlyIncomeDeltaCents: 0,
      monthlySpendDeltaCents: s(25000),
      oneTimeDeltaCents: 0,
    },
  ];
}

export function LifeEventDialog({
  open,
  initialEvent,
  horizonMonths,
  currency,
  onSave,
  onDelete,
  onClose,
}: LifeEventDialogProps) {
  const [label, setLabel] = useState('');
  const [startMonth, setStartMonth] = useState(6);
  const [durationMonths, setDurationMonths] = useState(1);
  const [oneTimeStr, setOneTimeStr] = useState('0');
  const [incDeltaStr, setIncDeltaStr] = useState('0');
  const [spendDeltaStr, setSpendDeltaStr] = useState('0');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initialEvent) {
      setLabel(initialEvent.label);
      setStartMonth(initialEvent.startMonth);
      setDurationMonths(initialEvent.durationMonths);
      setOneTimeStr(minorUnitsToInputString(initialEvent.oneTimeDeltaCents, currency));
      setIncDeltaStr(minorUnitsToInputString(initialEvent.monthlyIncomeDeltaCents, currency));
      setSpendDeltaStr(minorUnitsToInputString(initialEvent.monthlySpendDeltaCents, currency));
    } else {
      setLabel('Car Down Payment');
      setStartMonth(Math.min(6, horizonMonths));
      setDurationMonths(1);
      setOneTimeStr(currency === 'JPY' ? '-800000' : '-6000');
      setIncDeltaStr('0');
      setSpendDeltaStr('0');
    }
  }, [open, initialEvent, currency, horizonMonths]);

  const applyPreset = (p: EventPreset) => {
    setLabel(p.label);
    setStartMonth(Math.min(p.startMonth, horizonMonths));
    setDurationMonths(p.durationMonths);
    setOneTimeStr(minorUnitsToInputString(p.oneTimeDeltaCents, currency));
    setIncDeltaStr(minorUnitsToInputString(p.monthlyIncomeDeltaCents, currency));
    setSpendDeltaStr(minorUnitsToInputString(p.monthlySpendDeltaCents, currency));
    setError(null);
  };

  const handleSave = () => {
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError('Enter a short label for this life event.');
      return;
    }
    const oneTime = parseMoneyInputToCents(oneTimeStr, currency) ?? 0;
    const incDelta = parseMoneyInputToCents(incDeltaStr, currency) ?? 0;
    const spendDelta = parseMoneyInputToCents(spendDeltaStr, currency) ?? 0;
    if (oneTime === 0 && incDelta === 0 && spendDelta === 0) {
      setError('Set at least one cash, income, or spending change.');
      return;
    }
    const evt: LifeEvent = {
      id: initialEvent?.id ?? createId('evt'),
      label: cleanLabel,
      enabled: initialEvent?.enabled ?? true,
      startMonth: Math.max(1, Math.min(PRO_MAX_HORIZON_MONTHS, Math.round(startMonth))),
      durationMonths: Math.max(1, Math.min(PRO_MAX_HORIZON_MONTHS, Math.round(durationMonths))),
      monthlyIncomeDeltaCents: incDelta,
      monthlySpendDeltaCents: spendDelta,
      oneTimeDeltaCents: oneTime,
    };
    onSave(evt);
    onClose();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  };

  const presets = getPresets(currency);

  return (
    <ModalDialog
      open={open}
      title={initialEvent ? 'Edit Life Event' : 'Add Life Event'}
      subtitle="Drop one-time shocks or temporary monthly shifts onto the runway timeline."
      onClose={onClose}
      error={error}
      testId="life-event-dialog"
      footer={
        <>
          {initialEvent && onDelete && (
            <button
              type="button"
              class="cf-btn cf-btn--ghost cf-btn--sm"
              onClick={() => {
                onDelete(initialEvent.id);
                onClose();
              }}
            >
              Delete
            </button>
          )}
          <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--primary"
            data-testid="save-life-event-btn"
            onClick={handleSave}
          >
            Save Event
          </button>
        </>
      }
    >
      <div>
        <span class="cf-popover__label">Quick Presets</span>
        <div class="cf-chip-row" style={{ marginTop: '6px' }}>
          {presets.map((p) => (
            <button
              key={p.name}
              type="button"
              class="cf-btn cf-btn--secondary cf-btn--xs"
              onClick={() => applyPreset(p)}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      <label class="cf-field">
        <span>Event Label</span>
        <input
          type="text"
          class="cf-input"
          data-testid="event-label-input"
          value={label}
          onKeyDown={handleKeyDown}
          onInput={(e) => setLabel((e.currentTarget as HTMLInputElement).value)}
        />
      </label>

      <div class="cf-field-grid">
        <label class="cf-field">
          <span>Start Month (1 to {horizonMonths})</span>
          <input
            type="number"
            min={1}
            max={PRO_MAX_HORIZON_MONTHS}
            class="cf-input cf-num"
            data-testid="event-start-input"
            value={startMonth}
            onInput={(e) => setStartMonth(Number((e.currentTarget as HTMLInputElement).value))}
          />
        </label>
        <label class="cf-field">
          <span>Duration (Months)</span>
          <input
            type="number"
            min={1}
            max={PRO_MAX_HORIZON_MONTHS}
            class="cf-input cf-num"
            data-testid="event-duration-input"
            value={durationMonths}
            onInput={(e) => setDurationMonths(Number((e.currentTarget as HTMLInputElement).value))}
          />
        </label>
      </div>

      <label class="cf-field">
        <span>One-Time Cash Impact ({currency}, negative = cost, positive = bonus)</span>
        <input
          type="text"
          inputMode="decimal"
          class="cf-input cf-num"
          data-testid="event-onetime-input"
          value={oneTimeStr}
          onKeyDown={handleKeyDown}
          onInput={(e) => setOneTimeStr((e.currentTarget as HTMLInputElement).value)}
        />
      </label>

      <div class="cf-field-grid">
        <label class="cf-field">
          <span>Monthly Income Delta ({currency})</span>
          <input
            type="text"
            inputMode="decimal"
            class="cf-input cf-num"
            value={incDeltaStr}
            onKeyDown={handleKeyDown}
            onInput={(e) => setIncDeltaStr((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
        <label class="cf-field">
          <span>Monthly Spend Delta ({currency})</span>
          <input
            type="text"
            inputMode="decimal"
            class="cf-input cf-num"
            value={spendDeltaStr}
            onKeyDown={handleKeyDown}
            onInput={(e) => setSpendDeltaStr((e.currentTarget as HTMLInputElement).value)}
          />
        </label>
      </div>
    </ModalDialog>
  );
}
