import { type CurrencyCode, parseMoneyInputToCents } from './currencies';
import { type BucketGroup, type BucketItem, type CsvRule } from './schema';

export type CsvDelimiter = ',' | ';' | '\t';

export interface ParsedCsvRaw {
  delimiter: CsvDelimiter;
  headers: string[];
  rows: string[][];
  skippedPreambleRows: number;
}

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountMode: 'single' | 'split';
  amountCol: number;
  debitCol: number;
  creditCol: number;
}

export interface ParsedTransaction {
  rowIndex: number;
  dateRaw: string;
  monthKey: string | null;
  description: string;
  amountCents: number; // positive = income/credit, negative = expense/debit
  matchedBucketLabel: string;
  matchedGroup: BucketGroup | 'income' | 'ignored';
  excluded: boolean;
}

export interface CsvBucketSuggestion {
  label: string;
  group: BucketGroup;
  monthlyCents: number;
  txCount: number;
}

export interface CsvSummaryResult {
  totalRows: number;
  processedRows: number;
  truncated: boolean;
  monthsDetected: number;
  effectiveMonths: number;
  spanDays: number;
  ignoredCount: number;
  estimatedMonthlyIncomeCents: number;
  incomeTxCount: number;
  buckets: CsvBucketSuggestion[];
  transactions: ParsedTransaction[];
}

const HEADER_HINT_RE =
  /date|data|datum|posted|time|desc|merchant|payee|memo|title|tytu|opis|amount|kwota|betrag|montant|debit|credit|outflow|inflow|balance|saldo/i;

export function detectDelimiter(text: string): CsvDelimiter {
  const clean = text.replace(/^\uFEFF/, '');
  const sampleLines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 20);

  if (sampleLines.length === 0) return ',';

  const candidates: CsvDelimiter[] = [',', ';', '\t'];
  let best: CsvDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts: number[] = [];
    for (const line of sampleLines) {
      let inQuotes = false;
      let count = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (!inQuotes && ch === delim) {
          count++;
        }
      }
      if (count > 0) counts.push(count);
    }
    if (counts.length === 0) continue;
    // Measure modal frequency (robust even when preamble lines have fewer delimiters)
    const freq = new Map<number, number>();
    for (const c of counts) freq.set(c, (freq.get(c) ?? 0) + 1);
    let modeCount = 0;
    let modeVal = 0;
    for (const [val, f] of freq.entries()) {
      if (f > modeCount || (f === modeCount && val > modeVal)) {
        modeCount = f;
        modeVal = val;
      }
    }
    const score = modeVal * 2 + modeCount;
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }

  return best;
}

function findHeaderRowIndex(records: readonly string[][]): number {
  if (records.length <= 1) return 0;
  const maxScan = Math.min(records.length - 1, 15);

  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i++) {
    const row = records[i]!;
    const nextRow = records[i + 1];
    const nonEmpty = row.filter((c) => c.trim().length > 0);
    if (nonEmpty.length < 2) continue;

    let score = 0;
    // Header keywords
    for (const cell of nonEmpty) {
      if (HEADER_HINT_RE.test(cell)) score += 3;
    }
    // Same column count as following row
    if (nextRow && nextRow.length === row.length && row.length >= 3) {
      score += 2;
    }
    // Penalize rows that already look like numeric data
    const hasNumericCell = nonEmpty.some((c) => /^-?[\d.,\s]+$/.test(c.trim()));
    if (hasNumericCell) score -= 4;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestScore > 0 ? bestIdx : 0;
}

/**
 * 100% local RFC-4180 CSV parser supporting BOM, quoted commas/newlines,
 * escaped double quotes (""), auto-detected delimiters, and bank metadata preambles.
 */
export function parseCsvRaw(input: string, forcedDelimiter?: CsvDelimiter): ParsedCsvRaw {
  const text = input.replace(/^\uFEFF/, '');
  const delimiter = forcedDelimiter ?? detectDelimiter(text);

  const records: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i++;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) records.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) records.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) records.push(row);
  }

  if (records.length === 0) {
    return { delimiter, headers: [], rows: [], skippedPreambleRows: 0 };
  }

  const headerIdx = findHeaderRowIndex(records);
  const headers = records[headerIdx]!;
  const rows = records.slice(headerIdx + 1).filter((r) => r.length >= 2);
  return { delimiter, headers, rows, skippedPreambleRows: headerIdx };
}

export function guessColumnMapping(headers: readonly string[]): CsvColumnMapping {
  const lower = headers.map((h) => h.toLowerCase().trim());

  const findCol = (patterns: RegExp[]): number => {
    for (const re of patterns) {
      const idx = lower.findIndex((h) => re.test(h));
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const dateCol = findCol([/date/, /data/, /datum/, /posted/, /time/]);
  const descriptionCol = findCol([
    /desc/,
    /merchant/,
    /payee/,
    /memo/,
    /name/,
    /title/,
    /tytu/,
    /opis/,
    /details/,
    /narrative/,
  ]);
  const amountCol = findCol([/amount/, /kwota/, /betrag/, /montant/, /value/, /sum/]);
  const debitCol = findCol([/debit/, /outflow/, /withdrawal/, /charge/, /expense/, /obci/]);
  const creditCol = findCol([/credit/, /inflow/, /deposit/, /uzna/]);

  const useSplit = amountCol === -1 && debitCol !== -1 && creditCol !== -1;

  return {
    dateCol: dateCol !== -1 ? dateCol : 0,
    descriptionCol:
      descriptionCol !== -1 ? descriptionCol : Math.min(1, Math.max(0, headers.length - 1)),
    amountMode: useSplit ? 'split' : 'single',
    amountCol:
      amountCol !== -1 ? amountCol : Math.min(2, Math.max(0, headers.length - 1)),
    debitCol: debitCol !== -1 ? debitCol : Math.min(2, Math.max(0, headers.length - 1)),
    creditCol: creditCol !== -1 ? creditCol : Math.min(3, Math.max(0, headers.length - 1)),
  };
}

function parseDateParts(
  dateRaw: string,
  preferDmy: boolean
): { year: number; month: number; day: number } | null {
  const s = dateRaw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD.MM.YYYY or DD/MM/YYYY or MM/DD/YYYY
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmy) {
    const p1 = Number(dmy[1]);
    const p2 = Number(dmy[2]);
    let year = Number(dmy[3]);
    if (year < 100) year += 2000;
    let month: number;
    let day: number;
    if (p1 > 12 && p2 <= 12) {
      day = p1;
      month = p2;
    } else if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    } else if (s.includes('.') || preferDmy) {
      day = p1;
      month = p2;
    } else {
      month = p1;
      day = p2;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  return null;
}

export function extractMonthKey(dateRaw: string, preferDmy = false): string | null {
  const parts = parseDateParts(dateRaw, preferDmy);
  if (!parts) return null;
  return `${parts.year}-${String(parts.month).padStart(2, '0')}`;
}

export function matchCsvRule(
  description: string,
  rules: readonly CsvRule[]
): { label: string; group: BucketGroup; ignore: boolean } {
  const upper = description.toUpperCase();
  for (const rule of rules) {
    const pat = rule.pattern.trim().toUpperCase();
    if (pat && upper.includes(pat)) {
      return {
        label: rule.bucketLabel,
        group: rule.group,
        ignore: rule.action === 'ignore',
      };
    }
  }
  return { label: 'Uncategorized Living', group: 'living', ignore: false };
}

export interface SummarizeCsvOptions {
  currency: CurrencyCode;
  signFlip: boolean;
  maxRows?: number;
  overrideMonths?: number;
  excludedRowIndices?: ReadonlySet<number>;
}

export function summarizeCsvTransactions(
  rows: readonly string[][],
  mapping: CsvColumnMapping,
  rules: readonly CsvRule[],
  options: SummarizeCsvOptions
): CsvSummaryResult {
  const totalRows = rows.length;
  const limit =
    typeof options.maxRows === 'number' && options.maxRows > 0
      ? Math.min(totalRows, options.maxRows)
      : totalRows;
  const truncated = totalRows > limit;

  // Detect whether slash dates in this file lean DMY (if any row has first number > 12)
  let preferDmy = false;
  for (let i = 0; i < limit; i++) {
    const raw = (rows[i]?.[mapping.dateCol] ?? '').trim();
    const m = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m && Number(m[1]) > 12) {
      preferDmy = true;
      break;
    }
  }

  const transactions: ParsedTransaction[] = [];
  let minDateMs = Infinity;
  let maxDateMs = -Infinity;
  const monthSet = new Set<string>();

  for (let i = 0; i < limit; i++) {
    const row = rows[i]!;
    const dateRaw = row[mapping.dateCol] ?? '';
    const description = (row[mapping.descriptionCol] ?? '').trim() || `Row ${i + 1}`;

    let amountCents: number | null = null;
    if (mapping.amountMode === 'split') {
      const debRaw = row[mapping.debitCol] ?? '';
      const credRaw = row[mapping.creditCol] ?? '';
      const deb = parseMoneyInputToCents(debRaw, options.currency);
      const cred = parseMoneyInputToCents(credRaw, options.currency);
      if (deb !== null && deb !== 0) {
        amountCents = -Math.abs(deb);
      } else if (cred !== null && cred !== 0) {
        amountCents = Math.abs(cred);
      }
    } else {
      const rawAmt = row[mapping.amountCol] ?? '';
      amountCents = parseMoneyInputToCents(rawAmt, options.currency);
    }

    if (amountCents === null || amountCents === 0) continue;

    if (options.signFlip) {
      amountCents = -amountCents;
    }

    const parts = parseDateParts(dateRaw, preferDmy);
    const monthKey = parts ? `${parts.year}-${String(parts.month).padStart(2, '0')}` : null;
    if (parts) {
      const ms = Date.UTC(parts.year, parts.month - 1, parts.day);
      if (ms < minDateMs) minDateMs = ms;
      if (ms > maxDateMs) maxDateMs = ms;
    }
    if (monthKey) monthSet.add(monthKey);

    const matchedRule = matchCsvRule(description, rules);
    const manuallyExcluded = Boolean(options.excludedRowIndices?.has(i));

    if (matchedRule.ignore) {
      transactions.push({
        rowIndex: i,
        dateRaw,
        monthKey,
        description,
        amountCents,
        matchedBucketLabel: matchedRule.label || 'Transfer (Ignored)',
        matchedGroup: 'ignored',
        excluded: true,
      });
    } else if (amountCents > 0) {
      transactions.push({
        rowIndex: i,
        dateRaw,
        monthKey,
        description,
        amountCents,
        matchedBucketLabel: 'Imported Income',
        matchedGroup: 'income',
        excluded: manuallyExcluded,
      });
    } else {
      transactions.push({
        rowIndex: i,
        dateRaw,
        monthKey,
        description,
        amountCents,
        matchedBucketLabel: matchedRule.label,
        matchedGroup: matchedRule.group,
        excluded: manuallyExcluded,
      });
    }
  }

  let spanDays = 0;
  let monthsDetected = 1;
  if (Number.isFinite(minDateMs) && Number.isFinite(maxDateMs) && maxDateMs >= minDateMs) {
    spanDays = Math.round((maxDateMs - minDateMs) / 86_400_000) + 1;
    // Elapsed calendar days prevent a 30-day export crossing a month boundary (e.g. Jan 15 - Feb 14)
    // from falsely dividing monthly averages in half.
    monthsDetected = Math.max(1, Math.round(spanDays / 30.4375));
  } else {
    monthsDetected = Math.max(1, monthSet.size);
  }

  const effectiveMonths =
    typeof options.overrideMonths === 'number' && options.overrideMonths >= 1
      ? Math.round(options.overrideMonths)
      : monthsDetected;

  let totalIncomeCents = 0;
  let incomeTxCount = 0;
  let ignoredCount = 0;
  const bucketMap = new Map<
    string,
    { label: string; group: BucketGroup; totalCents: number; txCount: number }
  >();

  for (const tx of transactions) {
    if (tx.excluded || tx.matchedGroup === 'ignored') {
      ignoredCount++;
      continue;
    }
    if (tx.matchedGroup === 'income') {
      totalIncomeCents += tx.amountCents;
      incomeTxCount++;
    } else {
      const key = `${tx.matchedGroup}|${tx.matchedBucketLabel.toLowerCase()}`;
      const existing = bucketMap.get(key);
      const absCents = Math.abs(tx.amountCents);
      if (existing) {
        existing.totalCents += absCents;
        existing.txCount += 1;
      } else {
        bucketMap.set(key, {
          label: tx.matchedBucketLabel,
          group: tx.matchedGroup,
          totalCents: absCents,
          txCount: 1,
        });
      }
    }
  }

  const buckets: CsvBucketSuggestion[] = [...bucketMap.values()]
    .map((b) => ({
      label: b.label,
      group: b.group,
      monthlyCents: Math.round(b.totalCents / effectiveMonths),
      txCount: b.txCount,
    }))
    .sort((a, b) => b.monthlyCents - a.monthlyCents);

  return {
    totalRows,
    processedRows: limit,
    truncated,
    monthsDetected,
    effectiveMonths,
    spanDays,
    ignoredCount,
    estimatedMonthlyIncomeCents: Math.round(totalIncomeCents / effectiveMonths),
    incomeTxCount,
    buckets,
    transactions,
  };
}

export function suggestionsToBuckets(
  suggestions: readonly CsvBucketSuggestion[]
): BucketItem[] {
  return suggestions.map((s, idx) => ({
    id: `bkt_csv_${idx + 1}_${s.label.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
    label: s.label,
    group: s.group,
    cadence: 'monthly',
    amountCents: s.monthlyCents,
    liquid: s.group === 'savings',
    renewalMonth: 1,
  }));
}
