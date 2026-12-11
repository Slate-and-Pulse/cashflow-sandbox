import { useMemo, useState } from 'preact/hooks';
import {
  type CsvColumnMapping,
  guessColumnMapping,
  parseCsvRaw,
  suggestionsToBuckets,
  summarizeCsvTransactions,
} from '../../core/csvParser';
import { type CurrencyCode, formatMoney } from '../../core/currencies';
import {
  BUCKET_GROUP_LABELS,
  BUCKET_GROUPS,
  type BucketGroup,
  type BucketItem,
  createId,
  type CsvRule,
  FREE_MAX_CSV_ROWS,
} from '../../core/schema';
import { ModalDialog } from '../components/ModalDialog';

export interface CsvImportDialogProps {
  open: boolean;
  currency: CurrencyCode;
  locale: string;
  isPro: boolean;
  savedRules: readonly CsvRule[];
  onApplyBuckets: (
    mode: 'merge' | 'replace',
    buckets: BucketItem[],
    estimatedMonthlyIncomeCents: number,
    rulesToSave?: CsvRule[]
  ) => void;
  onOpenLimit: () => void;
  onClose: () => void;
}

const SAMPLE_CSV = [
  'Date,Description,Amount',
  '2026-01-01,EMPLOYER PAYROLL,5600.00',
  '2026-01-02,CITY APARTMENTS RENT,-1950.00',
  '2026-01-05,TRADER JOES MARKET,-385.50',
  '2026-01-09,WHOLE FOODS,-245.00',
  '2026-01-12,UBER TRIP,-84.00',
  '2026-01-15,AUTO LOAN PAYMENT,-390.00',
  '2026-01-18,VANGUARD INDEX,-1200.00',
  '2026-01-21,NETFLIX SUBSCRIPTION,-18.99',
  '2026-02-01,EMPLOYER PAYROLL,5600.00',
  '2026-02-02,CITY APARTMENTS RENT,-1950.00',
  '2026-02-06,TRADER JOES MARKET,-410.00',
  '2026-02-14,UBER TRIP,-96.00',
  '2026-02-15,AUTO LOAN PAYMENT,-390.00',
  '2026-02-18,VANGUARD INDEX,-1200.00',
].join('\n');

export function CsvImportDialog({
  open,
  currency,
  locale,
  isPro,
  savedRules,
  onApplyBuckets,
  onOpenLimit,
  onClose,
}: CsvImportDialogProps) {
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping | null>(null);
  const [signFlip, setSignFlip] = useState(false);
  const [rules, setRules] = useState<CsvRule[]>(() => savedRules.map((r) => ({ ...r })));
  const [newPattern, setNewPattern] = useState('');
  const [newBucket, setNewBucket] = useState('');
  const [newGroup, setNewGroup] = useState<BucketGroup>('living');
  const [error, setError] = useState<string | null>(null);

  const parsed = useMemo(() => {
    if (!rawText.trim()) return null;
    return parseCsvRaw(rawText);
  }, [rawText]);

  const effectiveMapping = useMemo(() => {
    if (!parsed) return null;
    return mapping ?? guessColumnMapping(parsed.headers);
  }, [parsed, mapping]);

  const summary = useMemo(() => {
    if (!parsed || !effectiveMapping || parsed.rows.length === 0) return null;
    return summarizeCsvTransactions(parsed.rows, effectiveMapping, rules, {
      currency,
      signFlip,
      maxRows: isPro ? undefined : FREE_MAX_CSV_ROWS,
    });
  }, [parsed, effectiveMapping, rules, currency, signFlip, isPro]);

  const loadCsvContent = (text: string, name: string) => {
    setError(null);
    const result = parseCsvRaw(text);
    if (result.headers.length < 2 || result.rows.length === 0) {
      setError('Could not detect CSV columns and rows. Ensure the file has a header row.');
      return;
    }
    setRawText(text);
    setFileName(name);
    setMapping(guessColumnMapping(result.headers));
  };

  const handleFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      loadCsvContent(text, file.name);
    } catch {
      setError('Failed to read the selected CSV file.');
    }
  };

  const addRule = () => {
    const pat = newPattern.trim();
    const bkt = newBucket.trim();
    if (!pat || !bkt) return;
    setRules((prev) => [
      { id: createId('rule'), pattern: pat, bucketLabel: bkt, group: newGroup },
      ...prev,
    ]);
    setNewPattern('');
    setNewBucket('');
  };

  const handleApply = (mode: 'merge' | 'replace') => {
    if (!summary || summary.buckets.length === 0) {
      setError('No categorized expense rows detected. Check column mapping or flip amount signs.');
      return;
    }
    const nextBuckets = suggestionsToBuckets(summary.buckets);
    onApplyBuckets(
      mode,
      nextBuckets,
      summary.estimatedMonthlyIncomeCents,
      isPro ? rules : undefined
    );
    onClose();
  };

  return (
    <ModalDialog
      open={open}
      size="lg"
      title="Local Bank / Card CSV Importer"
      subtitle="Parsed 100% inside your browser. Zero upload, zero bank credentials."
      onClose={onClose}
      error={error}
      testId="csv-import-dialog"
      footer={
        <>
          <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
            Cancel
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--secondary"
            disabled={!summary || summary.buckets.length === 0}
            data-testid="csv-merge-btn"
            onClick={() => handleApply('merge')}
          >
            Merge Buckets
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--primary"
            disabled={!summary || summary.buckets.length === 0}
            data-testid="csv-replace-btn"
            onClick={() => handleApply('replace')}
          >
            Replace Buckets
          </button>
        </>
      }
    >
      {/* File dropzone */}
      <div
        class="cf-dropzone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFile(e.dataTransfer?.files?.[0] ?? null);
        }}
      >
        <p class="cf-muted-note">
          {fileName
            ? `Loaded: ${fileName} (${parsed?.rows.length ?? 0} rows, delimiter "${parsed?.delimiter === '\t' ? 'TAB' : parsed?.delimiter}")`
            : 'Drop any bank or credit card .csv file here, or choose a file from disk.'}
        </p>
        <div class="cf-chip-row">
          <label class="cf-btn cf-btn--secondary cf-btn--sm">
            Choose CSV File
            <input
              type="file"
              accept=".csv,text/csv,text/plain"
              class="cf-sr-only"
              data-testid="csv-file-input"
              onChange={(e) =>
                void handleFile((e.currentTarget as HTMLInputElement).files?.[0] ?? null)
              }
            />
          </label>
          <button
            type="button"
            class="cf-btn cf-btn--ghost cf-btn--sm"
            data-testid="csv-load-sample-btn"
            onClick={() => loadCsvContent(SAMPLE_CSV, 'sample-statement.csv')}
          >
            Try Sample Statement
          </button>
        </div>
      </div>

      {/* Column Mapping */}
      {parsed && effectiveMapping && (
        <>
          <div class="cf-csv-map-grid">
            <label class="cf-field">
              <span>Date Column</span>
              <select
                class="cf-select"
                value={effectiveMapping.dateCol}
                onChange={(e) =>
                  setMapping({
                    ...effectiveMapping,
                    dateCol: Number((e.currentTarget as HTMLSelectElement).value),
                  })
                }
              >
                {parsed.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>

            <label class="cf-field">
              <span>Description Column</span>
              <select
                class="cf-select"
                value={effectiveMapping.descriptionCol}
                onChange={(e) =>
                  setMapping({
                    ...effectiveMapping,
                    descriptionCol: Number((e.currentTarget as HTMLSelectElement).value),
                  })
                }
              >
                {parsed.headers.map((h, i) => (
                  <option key={i} value={i}>
                    {h || `Column ${i + 1}`}
                  </option>
                ))}
              </select>
            </label>

            <label class="cf-field">
              <span>Amount Columns</span>
              <select
                class="cf-select"
                value={effectiveMapping.amountMode}
                onChange={(e) =>
                  setMapping({
                    ...effectiveMapping,
                    amountMode: (e.currentTarget as HTMLSelectElement).value as 'single' | 'split',
                  })
                }
              >
                <option value="single">Single signed Amount</option>
                <option value="split">Separate Debit / Credit</option>
              </select>
            </label>

            {effectiveMapping.amountMode === 'single' ? (
              <label class="cf-field">
                <span>Amount Column</span>
                <select
                  class="cf-select"
                  value={effectiveMapping.amountCol}
                  onChange={(e) =>
                    setMapping({
                      ...effectiveMapping,
                      amountCol: Number((e.currentTarget as HTMLSelectElement).value),
                    })
                  }
                >
                  {parsed.headers.map((h, i) => (
                    <option key={i} value={i}>
                      {h || `Column ${i + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label class="cf-field">
                  <span>Debit Column</span>
                  <select
                    class="cf-select"
                    value={effectiveMapping.debitCol}
                    onChange={(e) =>
                      setMapping({
                        ...effectiveMapping,
                        debitCol: Number((e.currentTarget as HTMLSelectElement).value),
                      })
                    }
                  >
                    {parsed.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Column ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
                <label class="cf-field">
                  <span>Credit Column</span>
                  <select
                    class="cf-select"
                    value={effectiveMapping.creditCol}
                    onChange={(e) =>
                      setMapping({
                        ...effectiveMapping,
                        creditCol: Number((e.currentTarget as HTMLSelectElement).value),
                      })
                    }
                  >
                    {parsed.headers.map((h, i) => (
                      <option key={i} value={i}>
                        {h || `Column ${i + 1}`}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>

          <label class="cf-inline-check" style={{ fontSize: '0.84rem' }}>
            <input
              type="checkbox"
              checked={signFlip}
              onChange={(e) => setSignFlip((e.currentTarget as HTMLInputElement).checked)}
            />
            <span>Flip signs (check if card charges appear as positive numbers)</span>
          </label>

          {/* Quick local keyword rule adder */}
          <div class="cf-rule-adder">
            <input
              type="text"
              class="cf-input"
              placeholder="Keyword (e.g. COSTCO)"
              value={newPattern}
              onKeyDown={(e) => {
                if (e.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addRule();
                }
              }}
              onInput={(e) => setNewPattern((e.currentTarget as HTMLInputElement).value)}
            />
            <input
              type="text"
              class="cf-input"
              placeholder="Bucket name"
              value={newBucket}
              onKeyDown={(e) => {
                if (e.isComposing || e.keyCode === 229) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addRule();
                }
              }}
              onInput={(e) => setNewBucket((e.currentTarget as HTMLInputElement).value)}
            />
            <select
              class="cf-select"
              value={newGroup}
              onChange={(e) =>
                setNewGroup((e.currentTarget as HTMLSelectElement).value as BucketGroup)
              }
            >
              {BUCKET_GROUPS.map((g) => (
                <option key={g} value={g}>
                  {BUCKET_GROUP_LABELS[g]}
                </option>
              ))}
            </select>
            <button type="button" class="cf-btn cf-btn--secondary cf-btn--sm" onClick={addRule}>
              + Rule
            </button>
          </div>
        </>
      )}

      {/* Monthly Summary Preview */}
      {summary && (
        <div>
          <div class="cf-card__header" style={{ marginBottom: '8px' }}>
            <span class="cf-popover__label">
              Suggested Monthly Averages ({summary.monthsDetected} mo span · {summary.processedRows}/{summary.totalRows} rows)
            </span>
            {summary.truncated && (
              <button
                type="button"
                class="cf-btn cf-btn--ghost cf-btn--xs"
                onClick={onOpenLimit}
              >
                Free preview ({FREE_MAX_CSV_ROWS} rows) · Unlock Unlimited
              </button>
            )}
          </div>

          <div class="cf-table-wrap">
            <table class="cf-table" data-testid="csv-summary-table">
              <thead>
                <tr>
                  <th>Bucket</th>
                  <th>Category</th>
                  <th>Txns</th>
                  <th style={{ textAlign: 'right' }}>Monthly Avg</th>
                </tr>
              </thead>
              <tbody>
                {summary.estimatedMonthlyIncomeCents > 0 && (
                  <tr>
                    <td><strong>Detected Monthly Income</strong></td>
                    <td>Inflow</td>
                    <td class="cf-num">{summary.incomeTxCount}</td>
                    <td class="cf-num" style={{ textAlign: 'right', color: 'var(--cf-surplus)' }}>
                      {formatMoney(summary.estimatedMonthlyIncomeCents, currency, locale)}
                    </td>
                  </tr>
                )}
                {summary.buckets.map((b) => (
                  <tr key={`${b.group}-${b.label}`}>
                    <td>{b.label}</td>
                    <td>{BUCKET_GROUP_LABELS[b.group]}</td>
                    <td class="cf-num">{b.txCount}</td>
                    <td class="cf-num" style={{ textAlign: 'right' }}>
                      {formatMoney(b.monthlyCents, currency, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
