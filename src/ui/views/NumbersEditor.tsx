import { useEffect, useRef } from 'preact/hooks';
import {
  formatMoney,
  minorUnitsToInputString,
  parseMoneyInputToCents,
} from '../../core/currencies';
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

export interface NumbersEditorProps {
  doc: CashflowDocument;
  focusedItemId?: string | null;
  onUpdateDoc: (updater: (prev: CashflowDocument) => CashflowDocument, discrete?: boolean) => void;
  onOpenCsvImport: () => void;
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
      incomes: prev.incomes.map((inc) => (inc.id === id ? { ...inc, ...patch } : inc)),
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
          <p class="cf-card__sub">Ballpark net amounts. Annual &amp; quarterly bills auto-normalize.</p>
        </div>
        <button
          type="button"
          class="cf-btn cf-btn--secondary cf-btn--sm"
          onClick={onOpenCsvImport}
          data-testid="numbers-import-csv-btn"
        >
          Import CSV
        </button>
      </div>

      {/* Cash Buffer & Emergency Target */}
      <section class="cf-editor-group">
        <h3 class="cf-subheading">Cash Buffer &amp; Safety Target</h3>
        <div class="cf-field-grid">
          <label class="cf-field">
            <span>Starting Liquid Cash ({doc.currency})</span>
            <input
              type="text"
              inputMode="decimal"
              class="cf-input cf-num"
              data-testid="input-starting-cash"
              value={minorUnitsToInputString(doc.startingCashCents, doc.currency)}
              onKeyDown={handleImeSafeEnter}
              onInput={(e) => {
                const parsed = parseMoneyInputToCents(
                  (e.currentTarget as HTMLInputElement).value,
                  doc.currency
                );
                if (parsed !== null && parsed >= 0) {
                  onUpdateDoc((prev) => ({
                    ...prev,
                    isSample: false,
                    startingCashCents: parsed,
                  }));
                }
              }}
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
          <h3 class="cf-subheading">Monthly Net Income</h3>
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
          {doc.incomes.map((inc) => (
            <div key={inc.id} class="cf-item-row" data-item-id={inc.id}>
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
              <input
                type="text"
                inputMode="decimal"
                class="cf-input cf-input--amount cf-num"
                aria-label={`${inc.label} monthly amount`}
                value={minorUnitsToInputString(inc.monthlyCents, doc.currency)}
                onKeyDown={handleImeSafeEnter}
                onInput={(e) => {
                  const parsed = parseMoneyInputToCents(
                    (e.currentTarget as HTMLInputElement).value,
                    doc.currency
                  );
                  if (parsed !== null && parsed >= 0) {
                    updateIncome(inc.id, { monthlyCents: parsed });
                  }
                }}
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
          ))}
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

                  <input
                    type="text"
                    inputMode="decimal"
                    class="cf-input cf-input--amount cf-num"
                    aria-label={`${bkt.label} amount`}
                    value={minorUnitsToInputString(bkt.amountCents, doc.currency)}
                    onKeyDown={handleImeSafeEnter}
                    onInput={(e) => {
                      const parsed = parseMoneyInputToCents(
                        (e.currentTarget as HTMLInputElement).value,
                        doc.currency
                      );
                      if (parsed !== null && parsed >= 0) {
                        updateBucket(bkt.id, { amountCents: parsed });
                      }
                    }}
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
