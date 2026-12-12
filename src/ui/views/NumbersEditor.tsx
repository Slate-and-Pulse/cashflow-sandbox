import { useEffect, useRef } from 'preact/hooks';
import { formatMoney } from '../../core/currencies';
import { cadenceToMonthlyCents } from '../../core/moneyMath';
import {
  BUCKET_GROUP_LABELS,
  BUCKET_GROUPS,
  type BucketGroup,
  type BucketItem,
  CADENCE_LABELS,
  CADENCES,
  type Cadence,
  type CashflowDocument,
  createId,
  type IncomeItem,
} from '../../core/schema';
import { MoneyInput } from '../components/MoneyInput';

export interface NumbersEditorProps {
  doc: CashflowDocument;
  focusedItemId?: string | null;
  onUpdateDoc: (updater: (prev: CashflowDocument) => CashflowDocument, discrete?: boolean) => void;
  onOpenCsvImport: () => void;
  onClose?: () => void;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

function handleImeSafeEnter(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === 'Enter') {
    (e.currentTarget as HTMLElement).blur();
  }
}

export function NumbersEditor({
  doc,
  focusedItemId,
  onUpdateDoc,
  onOpenCsvImport,
  onClose,
}: NumbersEditorProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!focusedItemId || !containerRef.current) return;
    const el = containerRef.current.querySelector<HTMLElement>(
      `[data-item-id="${focusedItemId}"] input`
    );
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus();
    }
  }, [focusedItemId]);

  const updateIncome = (id: string, patch: Partial<IncomeItem>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      isSample: false,
      incomes: prev.incomes.map((inc) => {
        if (inc.id !== id) return inc;
        const nextCadence: Cadence = patch.cadence ?? inc.cadence ?? 'monthly';
        const nextRaw =
          patch.amountCents !== undefined
            ? patch.amountCents
            : patch.monthlyCents !== undefined && nextCadence === 'monthly'
              ? patch.monthlyCents
              : inc.cadence && inc.cadence !== 'monthly'
                ? (inc.amountCents ?? inc.monthlyCents)
                : inc.monthlyCents;
        const normalizedMonthly = cadenceToMonthlyCents(nextRaw, nextCadence);
        const merged: IncomeItem = {
          id: inc.id,
          label: patch.label ?? inc.label,
          monthlyCents: normalizedMonthly,
        };
        if (nextCadence !== 'monthly') {
          merged.cadence = nextCadence;
          merged.amountCents = nextRaw;
        }
        return merged;
      }),
    }));
  };

  const addIncome = () => {
    const newInc: IncomeItem = {
      id: createId('inc'),
      label: 'Additional Income',
      monthlyCents: 0,
    };
    onUpdateDoc(
      (prev) => ({
        ...prev,
        isSample: false,
        incomes: [...prev.incomes, newInc],
      }),
      true
    );
  };

  const deleteIncome = (id: string) => {
    onUpdateDoc(
      (prev) => ({
        ...prev,
        isSample: false,
        incomes: prev.incomes.filter((inc) => inc.id !== id),
      }),
      true
    );
  };

  const updateBucket = (id: string, patch: Partial<BucketItem>) => {
    onUpdateDoc((prev) => ({
      ...prev,
      isSample: false,
      buckets: prev.buckets.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  };

  const addBucket = () => {
    const newBkt: BucketItem = {
      id: createId('bkt'),
      label: 'New Bucket',
      group: 'living',
      cadence: 'monthly',
      amountCents: 0,
      liquid: false,
      renewalMonth: 1,
    };
    onUpdateDoc(
      (prev) => ({
        ...prev,
        isSample: false,
        buckets: [...prev.buckets, newBkt],
      }),
      true
    );
  };

  const deleteBucket = (id: string) => {
    onUpdateDoc(
      (prev) => ({
        ...prev,
        isSample: false,
        buckets: prev.buckets.filter((b) => b.id !== id),
      }),
      true
    );
  };

  return (
    <div ref={containerRef} class="cf-numbers-editor" data-testid="numbers-editor">
      <div class="cf-numbers-editor__top">
        <div>
          <h2 class="cf-card__title">Your Numbers</h2>
          <p class="cf-card__sub">
            Rough take-home numbers work great. Yearly and quarterly bills split into monthly amounts automatically.
          </p>
        </div>
        <div class="cf-numbers-editor__actions">
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            onClick={onOpenCsvImport}
            data-testid="numbers-import-csv-btn"
          >
            Import CSV
          </button>
          {onClose && (
            <button
              type="button"
              class="cf-icon-btn cf-desktop-only"
              aria-label="Close Your Numbers"
              title="Close Your Numbers (Esc)"
              data-testid="close-numbers-btn"
              onClick={onClose}
            >
              ×
            </button>
          )}
        </div>
      </div>

      {/* Cash Buffer & Emergency Target */}
      <section class="cf-editor-group">
        <h3 class="cf-subheading">Cash Buffer &amp; Safety Target</h3>
        <div class="cf-field-grid">
          <label class="cf-field">
            <span>Starting Liquid Cash ({doc.currency})</span>
            <MoneyInput
              valueCents={doc.startingCashCents}
              currency={doc.currency}
              testId="input-starting-cash"
              onChangeCents={(nextCents) =>
                onUpdateDoc((prev) => ({
                  ...prev,
                  isSample: false,
                  startingCashCents: nextCents,
                }))
              }
            />
          </label>
          <label class="cf-field">
            <span>Emergency Target (Months)</span>
            <input
              type="number"
              min={1}
              max={36}
              class="cf-input cf-num"
              data-testid="input-emergency-months"
              value={doc.emergencyTargetMonths}
              onKeyDown={handleImeSafeEnter}
              onInput={(e) => {
                const n = Number((e.currentTarget as HTMLInputElement).value);
                if (Number.isFinite(n) && n >= 1 && n <= 36) {
                  onUpdateDoc((prev) => ({
                    ...prev,
                    isSample: false,
                    emergencyTargetMonths: Math.round(n),
                  }));
                }
              }}
            />
          </label>
        </div>
      </section>

      {/* Income Streams */}
      <section class="cf-editor-group">
        <div class="cf-editor-group__head">
          <h3 class="cf-subheading">Take-Home Income</h3>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="add-income-btn"
            onClick={addIncome}
          >
            + Add Income
          </button>
        </div>

        <div class="cf-item-stack">
          {doc.incomes.map((inc) => {
            const incCadence: Cadence = inc.cadence ?? 'monthly';
            const rawAmountCents =
              incCadence !== 'monthly' ? (inc.amountCents ?? inc.monthlyCents) : inc.monthlyCents;
            return (
              <div
                key={inc.id}
                class="cf-bucket-card cf-bucket-card--income"
                data-item-id={inc.id}
                data-testid={`income-row-${inc.id}`}
              >
                <div class="cf-bucket-card__top">
                  <input
                    type="text"
                    class="cf-input cf-item-row__label"
                    aria-label="Income label"
                    value={inc.label}
                    onKeyDown={handleImeSafeEnter}
                    onInput={(e) =>
                      updateIncome(inc.id, { label: (e.currentTarget as HTMLInputElement).value })
                    }
                  />
                  <button
                    type="button"
                    class="cf-icon-btn cf-icon-btn--danger"
                    aria-label={`Remove ${inc.label}`}
                    onClick={() => deleteIncome(inc.id)}
                  >
                    ×
                  </button>
                </div>

                <div class="cf-income-card__controls">
                  <select
                    class="cf-select"
                    aria-label={`${inc.label} pay schedule`}
                    data-testid={`income-cadence-${inc.id}`}
                    value={incCadence}
                    onChange={(e) =>
                      updateIncome(inc.id, {
                        cadence: (e.currentTarget as HTMLSelectElement).value as Cadence,
                        amountCents: rawAmountCents,
                      })
                    }
                  >
                    {CADENCES.map((c) => (
                      <option key={c} value={c}>
                        {CADENCE_LABELS[c]}
                      </option>
                    ))}
                  </select>

                  <MoneyInput
                    valueCents={rawAmountCents}
                    currency={doc.currency}
                    className="cf-input cf-input--amount cf-num"
                    ariaLabel={`${inc.label} amount`}
                    testId={`income-amount-${inc.id}`}
                    onChangeCents={(nextCents) =>
                      updateIncome(inc.id, {
                        cadence: incCadence,
                        amountCents: nextCents,
                        monthlyCents: cadenceToMonthlyCents(nextCents, incCadence),
                      })
                    }
                  />
                </div>

                {incCadence !== 'monthly' && (
                  <div class="cf-bucket-card__meta">
                    <span class="cf-muted-tag cf-num">
                      = {formatMoney(inc.monthlyCents, doc.currency, doc.locale)}/mo
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Spending & Savings Buckets */}
      <section class="cf-editor-group">
        <div class="cf-editor-group__head">
          <h3 class="cf-subheading">Spending &amp; Savings Buckets</h3>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="add-bucket-btn"
            onClick={addBucket}
          >
            + Add Bucket
          </button>
        </div>

        <div class="cf-item-stack">
          {doc.buckets.map((bkt) => {
            const monthlyEq = cadenceToMonthlyCents(bkt.amountCents, bkt.cadence);
            const showRenewal = bkt.cadence === 'annual' || bkt.cadence === 'quarterly';
            return (
              <div
                key={bkt.id}
                class="cf-bucket-card"
                data-item-id={bkt.id}
                data-testid={`bucket-row-${bkt.id}`}
              >
                <div class="cf-bucket-card__top">
                  <input
                    type="text"
                    class="cf-input cf-item-row__label"
                    aria-label="Bucket label"
                    value={bkt.label}
                    onKeyDown={handleImeSafeEnter}
                    onInput={(e) =>
                      updateBucket(bkt.id, { label: (e.currentTarget as HTMLInputElement).value })
                    }
                  />
                  <button
                    type="button"
                    class="cf-icon-btn cf-icon-btn--danger"
                    aria-label={`Remove ${bkt.label}`}
                    onClick={() => deleteBucket(bkt.id)}
                  >
                    ×
                  </button>
                </div>

                <div class="cf-bucket-card__controls">
                  <select
                    class="cf-select"
                    aria-label={`${bkt.label} category`}
                    value={bkt.group}
                    onChange={(e) => {
                      const nextGroup = (e.currentTarget as HTMLSelectElement).value as BucketGroup;
                      updateBucket(bkt.id, {
                        group: nextGroup,
                        liquid: nextGroup === 'savings' ? true : false,
                      });
                    }}
                  >
                    {BUCKET_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {BUCKET_GROUP_LABELS[g]}
                      </option>
                    ))}
                  </select>

                  <select
                    class="cf-select"
                    aria-label={`${bkt.label} cadence`}
                    value={bkt.cadence}
                    onChange={(e) =>
                      updateBucket(bkt.id, {
                        cadence: (e.currentTarget as HTMLSelectElement).value as Cadence,
                      })
                    }
                  >
                    {CADENCES.map((c) => (
                      <option key={c} value={c}>
                        {CADENCE_LABELS[c]}
                      </option>
                    ))}
                  </select>

                  <MoneyInput
                    valueCents={bkt.amountCents}
                    currency={doc.currency}
                    className="cf-input cf-input--amount cf-num"
                    ariaLabel={`${bkt.label} amount`}
                    testId={`bucket-amount-${bkt.id}`}
                    onChangeCents={(nextCents) => updateBucket(bkt.id, { amountCents: nextCents })}
                  />
                </div>

                <div class="cf-bucket-card__meta">
                  {bkt.cadence !== 'monthly' && (
                    <span class="cf-muted-tag cf-num">
                      = {formatMoney(monthlyEq, doc.currency, doc.locale)}/mo
                    </span>
                  )}

                  {bkt.group === 'savings' && (
                    <label class="cf-inline-check">
                      <input
                        type="checkbox"
                        checked={bkt.liquid}
                        onChange={(e) =>
                          updateBucket(bkt.id, {
                            liquid: (e.currentTarget as HTMLInputElement).checked,
                          })
                        }
                      />
                      <span>Liquid cash (counts on runway)</span>
                    </label>
                  )}

                  {showRenewal && (
                    <label class="cf-inline-select">
                      <span>Renewal:</span>
                      <select
                        class="cf-select cf-select--compact"
                        value={bkt.renewalMonth}
                        onChange={(e) =>
                          updateBucket(bkt.id, {
                            renewalMonth: Number((e.currentTarget as HTMLSelectElement).value),
                          })
                        }
                      >
                        {MONTH_NAMES.map((mn, idx) => (
                          <option key={mn} value={idx + 1}>
                            {mn}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
