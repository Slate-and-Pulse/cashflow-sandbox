import { type CurrencyCode, parseMoneyInputToCents } from './currencies';
import { type BucketGroup, type BucketItem, type CsvRule } from './schema';

export type CsvDelimiter = ',' | ';' | '\t';

export interface ParsedCsvRaw {
  delimiter: CsvDelimiter;
  headers: string[];
  rows: string[][];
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
  matchedGroup: BucketGroup | 'income';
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
  estimatedMonthlyIncomeCents: number;
  incomeTxCount: number;
  buckets: CsvBucketSuggestion[];
  transactions: ParsedTransaction[];
}

export function detectDelimiter(text: string): CsvDelimiter {
  const clean = text.replace(/^\uFEFF/, '');
  const sampleLines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 6);

  if (sampleLines.length === 0) return ',';

  const candidates: CsvDelimiter[] = [',', ';', '\t'];
  let best: CsvDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    let counts: number[] = [];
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
      counts.push(count);
    }
    const nonZero = counts.filter((c) => c > 0);
    if (nonZero.length === 0) continue;
    const avg = nonZero.reduce((a, b) => a + b, 0) / nonZero.length;
    const consistent = counts.every((c) => c === counts[0]);
    const score = avg + (consistent ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }

  return best;
}

/**
 * 100% local RFC-4180 CSV parser supporting BOM, quoted commas/newlines,
 * escaped double quotes (""), and auto-detected delimiters.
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
    return { delimiter, headers: [], rows: [] };
  }

  const headers = records[0]!;
  const rows = records.slice(1);
  return { delimiter, headers, rows };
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

export function extractMonthKey(dateRaw: string): string | null {
  const s = dateRaw.trim();
  if (!s) return null;

  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  const iso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (iso) {
    const yr = iso[1]!;
    const mo = iso[2]!.padStart(2, '0');
    return `${yr}-${mo}`;
  }

  // DD.MM.YYYY or DD/MM/YYYY or MM/DD/YYYY
  const dmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (dmy) {
    const p1 = Number(dmy[1]);
    const p2 = Number(dmy[2]);
    let yr = Number(dmy[3]);
    if (yr < 100) yr += 2000;
    let month: number;
    if (p1 > 12 && p2 <= 12) {
      month = p2;
    } else if (p2 > 12 && p1 <= 12) {
      month = p1;
    } else {
      // Ambiguous: dot separator is typically EU (DD.MM.YYYY), slash US (MM/DD/YYYY)
      month = s.includes('.') ? p2 : p1;
    }
    if (month >= 1 && month <= 12) {
      return `${yr}-${String(month).padStart(2, '0')}`;
    }
  }

  return null;
}

export function matchCsvRule(
  description: string,
  rules: readonly CsvRule[]
): { label: string; group: BucketGroup } {
  const upper = description.toUpperCase();
  for (const rule of rules) {
    const pat = rule.pattern.trim().toUpperCase();
    if (pat && upper.includes(pat)) {
      return { label: rule.bucketLabel, group: rule.group };
    }
  }
  return { label: 'Uncategorized Living', group: 'living' };
}

export interface SummarizeCsvOptions {
  currency: CurrencyCode;
  signFlip: boolean;
  maxRows?: number;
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

  const transactions: ParsedTransaction[] = [];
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

    const monthKey = extractMonthKey(dateRaw);
    if (monthKey) monthSet.add(monthKey);

    if (amountCents > 0) {
      transactions.push({
        rowIndex: i,
        dateRaw,
        monthKey,
        description,
        amountCents,
        matchedBucketLabel: 'Imported Income',
        matchedGroup: 'income',
      });
    } else {
      const matched = matchCsvRule(description, rules);
      transactions.push({
        rowIndex: i,
        dateRaw,
        monthKey,
        description,
        amountCents,
        matchedBucketLabel: matched.label,
        matchedGroup: matched.group,
      });
    }
  }

  const monthsDetected = Math.max(1, monthSet.size);

  let totalIncomeCents = 0;
  let incomeTxCount = 0;
  const bucketMap = new Map<
    string,
    { label: string; group: BucketGroup; totalCents: number; txCount: number }
  >();

  for (const tx of transactions) {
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
      monthlyCents: Math.round(b.totalCents / monthsDetected),
      txCount: b.txCount,
    }))
    .sort((a, b) => b.monthlyCents - a.monthlyCents);

  return {
    totalRows,
    processedRows: limit,
    truncated,
    monthsDetected,
    estimatedMonthlyIncomeCents: Math.round(totalIncomeCents / monthsDetected),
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
