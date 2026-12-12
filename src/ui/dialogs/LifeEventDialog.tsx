import { useEffect, useState } from 'preact/hooks';
import { type CurrencyCode } from '../../core/currencies';
import { formatProjectionMonth } from '../../core/runwayEngine';
import {
  createId,
  type LifeEvent,
  PRO_MAX_HORIZON_MONTHS,
} from '../../core/schema';
import { ModalDialog } from '../components/ModalDialog';
import { MoneyInput } from '../components/MoneyInput';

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
  ongoing?: boolean;
  pauseLockedSavings?: boolean;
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
      ongoing: false,
      pauseLockedSavings: true,
      monthlyIncomeDeltaCents: -s(500000),
      monthlySpendDeltaCents: -s(40000),
      oneTimeDeltaCents: 0,
    },
    {
      name: 'Car Down Payment',
      label: 'Car Down Payment',
      startMonth: 5,
      durationMonths: 1,
      ongoing: false,
      monthlyIncomeDeltaCents: 0,
      monthlySpendDeltaCents: 0,
      oneTimeDeltaCents: -s(800000),
    },
    {
      name: 'Loan Paid Off',
      label: 'Loan Paid Off',
      startMonth: 14,
      durationMonths: 1,
      ongoing: true,
      monthlyIncomeDeltaCents: 0,
      monthlySpendDeltaCents: -s(39000),
      oneTimeDeltaCents: 0,
    },
    {
      name: 'Parental Leave',
      label: 'Parental Leave',
      startMonth: 7,
      durationMonths: 6,
      ongoing: false,
      pauseLockedSavings: true,
      monthlyIncomeDeltaCents: -s(220000),
      monthlySpendDeltaCents: s(35000),
      oneTimeDeltaCents: -s(250000),
    },
    {
      name: 'Rent Increase',
      label: 'Rent Increase',
      startMonth: 12,
      durationMonths: 1,
      ongoing: true,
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
  const [ongoing, setOngoing] = useState(false);
  const [pauseLockedSavings, setPauseLockedSavings] = useState(false);

  const [oneTimeDir, setOneTimeDir] = useState<'cost' | 'windfall'>('cost');
  const [oneTimeAbsCents, setOneTimeAbsCents] = useState(0);

  const [incDir, setIncDir] = useState<'drop' | 'rise'>('drop');
  const [incAbsCents, setIncAbsCents] = useState(0);

  const [spendDir, setSpendDir] = useState<'up' | 'down'>('up');
  const [spendAbsCents, setSpendAbsCents] = useState(0);

  const [error, setError] = useState<string | null>(null);

  const hydrateFromValues = (vals: {
    label: string;
    startMonth: number;
    durationMonths: number;
    ongoing?: boolean;
    pauseLockedSavings?: boolean;
    oneTimeDeltaCents: number;
    monthlyIncomeDeltaCents: number;
    monthlySpendDeltaCents: number;
  }) => {
    setLabel(vals.label);
    setStartMonth(vals.startMonth);
    setDurationMonths(vals.durationMonths);
    setOngoing(Boolean(vals.ongoing));
    setPauseLockedSavings(Boolean(vals.pauseLockedSavings));

    setOneTimeDir(vals.oneTimeDeltaCents > 0 ? 'windfall' : 'cost');
    setOneTimeAbsCents(Math.abs(vals.oneTimeDeltaCents));

    setIncDir(vals.monthlyIncomeDeltaCents > 0 ? 'rise' : 'drop');
    setIncAbsCents(Math.abs(vals.monthlyIncomeDeltaCents));

    setSpendDir(vals.monthlySpendDeltaCents < 0 ? 'down' : 'up');
    setSpendAbsCents(Math.abs(vals.monthlySpendDeltaCents));
    setError(null);
  };

  useEffect(() => {
    if (!open) return;
    if (initialEvent) {
      hydrateFromValues(initialEvent);
    } else {
      const defaultCost = currency === 'JPY' ? 800000 : 600000;
      hydrateFromValues({
        label: 'Car Down Payment',
        startMonth: Math.min(6, horizonMonths),
        durationMonths: 1,
        ongoing: false,
        pauseLockedSavings: false,
        oneTimeDeltaCents: -defaultCost,
        monthlyIncomeDeltaCents: 0,
        monthlySpendDeltaCents: 0,
      });
    }
  }, [open, initialEvent, currency, horizonMonths]);

  const applyPreset = (p: EventPreset) => {
    hydrateFromValues({
      ...p,
      startMonth: Math.min(p.startMonth, horizonMonths),
    });
  };

  const handleSave = () => {
    const cleanLabel = label.trim();
    if (!cleanLabel) {
      setError('Enter a short label for this life event.');
      return;
    }
    const oneTime = oneTimeDir === 'cost' ? -oneTimeAbsCents : oneTimeAbsCents;
    const incDelta = incDir === 'drop' ? -incAbsCents : incAbsCents;
    const spendDelta = spendDir === 'down' ? -spendAbsCents : spendAbsCents;

    if (oneTime === 0 && incDelta === 0 && spendDelta === 0) {
      setError('Set at least one cash, income, or spending change.');
      return;
    }

    const evt: LifeEvent = {
      id: initialEvent?.id ?? createId('evt'),
      label: cleanLabel,
      enabled: initialEvent?.enabled ?? true,
      startMonth: Math.max(1, Math.min(PRO_MAX_HORIZON_MONTHS, Math.round(startMonth || 1))),
      durationMonths: ongoing
        ? 1
        : Math.max(1, Math.min(PRO_MAX_HORIZON_MONTHS, Math.round(durationMonths || 1))),
      monthlyIncomeDeltaCents: incDelta,
      monthlySpendDeltaCents: spendDelta,
      oneTimeDeltaCents: oneTime,
    };
    if (ongoing) evt.ongoing = true;
    if (pauseLockedSavings && incDelta < 0) evt.pauseLockedSavings = true;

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

  const safeStart = Math.max(1, Math.round(startMonth || 1));
  const safeDur = Math.max(1, Math.round(durationMonths || 1));
  const timingSummary = ongoing
    ? `Starts ${formatProjectionMonth(safeStart)} and continues through the rest of your timeline`
    : safeDur === 1
      ? `Occurs in ${formatProjectionMonth(safeStart)} (Month ${safeStart})`
      : `${formatProjectionMonth(safeStart)} to ${formatProjectionMonth(safeStart + safeDur - 1)} (${safeDur} months)`;

  const presets = getPresets(currency);

  return (
    <ModalDialog
      open={open}
      title={initialEvent ? 'Edit Life Event' : 'Add Life Event'}
      subtitle="Model a big purchase, career break, raise, or paid-off loan on your timeline."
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
        <span>Event Name</span>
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
          <span>Starts In (Months From Now)</span>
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
        {!ongoing && (
          <label class="cf-field">
            <span>Lasts For (Months)</span>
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
        )}
      </div>

      <p class="cf-micro-note" data-testid="event-timing-preview">
        {timingSummary}
      </p>

      <label class="cf-inline-check" style={{ fontSize: '0.84rem' }}>
        <input
          type="checkbox"
          checked={ongoing}
          data-testid="event-ongoing-checkbox"
          onChange={(e) => setOngoing((e.currentTarget as HTMLInputElement).checked)}
        />
        <span>Ongoing change (continues for the rest of the timeline)</span>
      </label>

      {/* One-Time Cash Impact with explicit direction */}
      <div class="cf-event-impact-box">
        <div class="cf-event-impact-box__head">
          <span class="cf-popover__label">One-Time Cash ({currency})</span>
          <div class="cf-seg-group" role="group" aria-label="One-time cash direction">
            <button
              type="button"
              class={`cf-seg-btn${oneTimeDir === 'cost' ? ' cf-seg-btn--active' : ''}`}
              onClick={() => setOneTimeDir('cost')}
            >
              Cost (-)
            </button>
            <button
              type="button"
              class={`cf-seg-btn${oneTimeDir === 'windfall' ? ' cf-seg-btn--active' : ''}`}
              onClick={() => setOneTimeDir('windfall')}
            >
              Windfall (+)
            </button>
          </div>
        </div>
        <MoneyInput
          valueCents={oneTimeAbsCents}
          currency={currency}
          testId="event-onetime-input"
          ariaLabel="One-time cash amount"
          onChangeCents={setOneTimeAbsCents}
          onEnterCommit={handleSave}
        />
      </div>

      <div class="cf-field-grid">
        {/* Monthly Income Impact */}
        <div class="cf-event-impact-box">
          <div class="cf-event-impact-box__head">
            <span class="cf-popover__label">Monthly Income ({currency})</span>
            <div class="cf-seg-group" role="group" aria-label="Monthly income direction">
              <button
                type="button"
                class={`cf-seg-btn${incDir === 'drop' ? ' cf-seg-btn--active' : ''}`}
                onClick={() => setIncDir('drop')}
              >
                Drops
              </button>
              <button
                type="button"
                class={`cf-seg-btn${incDir === 'rise' ? ' cf-seg-btn--active' : ''}`}
                onClick={() => setIncDir('rise')}
              >
                Rises
              </button>
            </div>
          </div>
          <MoneyInput
            valueCents={incAbsCents}
            currency={currency}
            testId="event-income-input"
            ariaLabel="Monthly income change"
            onChangeCents={setIncAbsCents}
            onEnterCommit={handleSave}
          />
        </div>

        {/* Monthly Spending Impact */}
        <div class="cf-event-impact-box">
          <div class="cf-event-impact-box__head">
            <span class="cf-popover__label">Monthly Spending ({currency})</span>
            <div class="cf-seg-group" role="group" aria-label="Monthly spending direction">
              <button
                type="button"
                class={`cf-seg-btn${spendDir === 'up' ? ' cf-seg-btn--active' : ''}`}
                onClick={() => setSpendDir('up')}
              >
                Goes Up
              </button>
              <button
                type="button"
                class={`cf-seg-btn${spendDir === 'down' ? ' cf-seg-btn--active' : ''}`}
                onClick={() => setSpendDir('down')}
              >
                Goes Down
              </button>
            </div>
          </div>
          <MoneyInput
            valueCents={spendAbsCents}
            currency={currency}
            testId="event-spend-input"
            ariaLabel="Monthly spending change"
            onChangeCents={setSpendAbsCents}
            onEnterCommit={handleSave}
          />
        </div>
      </div>

      {incDir === 'drop' && incAbsCents > 0 && (
        <label class="cf-inline-check" style={{ fontSize: '0.84rem' }}>
          <input
            type="checkbox"
            checked={pauseLockedSavings}
            data-testid="event-pause-locked-checkbox"
            onChange={(e) => setPauseLockedSavings((e.currentTarget as HTMLInputElement).checked)}
          />
          <span>Pause locked retirement contributions while income is reduced</span>
        </label>
      )}
    </ModalDialog>
  );
}
