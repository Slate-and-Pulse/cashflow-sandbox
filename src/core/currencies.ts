export type CurrencyCode =
  | 'USD'
  | 'EUR'
  | 'GBP'
  | 'PLN'
  | 'CAD'
  | 'AUD'
  | 'CHF'
  | 'JPY';

export interface CurrencyMeta {
  code: CurrencyCode;
  symbol: string;
  label: string;
  defaultLocale: string;
  decimals: 0 | 2;
  minorFactor: 1 | 100;
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  USD: {
    code: 'USD',
    symbol: '$',
    label: 'USD ($)',
    defaultLocale: 'en-US',
    decimals: 2,
    minorFactor: 100,
  },
  EUR: {
    code: 'EUR',
    symbol: '€',
    label: 'EUR (€)',
    defaultLocale: 'de-DE',
    decimals: 2,
    minorFactor: 100,
  },
  GBP: {
    code: 'GBP',
    symbol: '£',
    label: 'GBP (£)',
    defaultLocale: 'en-GB',
    decimals: 2,
    minorFactor: 100,
  },
  PLN: {
    code: 'PLN',
    symbol: 'zł',
    label: 'PLN (zł)',
    defaultLocale: 'pl-PL',
    decimals: 2,
    minorFactor: 100,
  },
  CAD: {
    code: 'CAD',
    symbol: 'CA$',
    label: 'CAD (CA$)',
    defaultLocale: 'en-CA',
    decimals: 2,
    minorFactor: 100,
  },
  AUD: {
    code: 'AUD',
    symbol: 'A$',
    label: 'AUD (A$)',
    defaultLocale: 'en-AU',
    decimals: 2,
    minorFactor: 100,
  },
  CHF: {
    code: 'CHF',
    symbol: 'CHF',
    label: 'CHF',
    defaultLocale: 'de-CH',
    decimals: 2,
    minorFactor: 100,
  },
  JPY: {
    code: 'JPY',
    symbol: '¥',
    label: 'JPY (¥)',
    defaultLocale: 'ja-JP',
    decimals: 0,
    minorFactor: 1,
  },
};

export const CURRENCY_CODES: readonly CurrencyCode[] = [
  'USD',
  'EUR',
  'GBP',
  'PLN',
  'CAD',
  'AUD',
  'CHF',
  'JPY',
] as const;

export function isCurrencyCode(value: unknown): value is CurrencyCode {
  return typeof value === 'string' && value in CURRENCIES;
}

export function getCurrencyMeta(code: CurrencyCode): CurrencyMeta {
  return CURRENCIES[code];
}

const EURO_LANG_PREFIXES = new Set([
  'de',
  'fr',
  'es',
  'it',
  'nl',
  'pt',
  'fi',
  'el',
  'sk',
  'sl',
  'et',
  'lv',
  'lt',
  'ga',
  'mt',
  'hr',
]);

const EURO_REGIONS = new Set([
  'AT',
  'BE',
  'CY',
  'DE',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PT',
  'SI',
  'SK',
]);

export function detectInitialCurrency(navigatorLanguage?: string): CurrencyCode {
  const raw =
    navigatorLanguage ??
    (typeof navigator !== 'undefined' ? navigator.language : 'en-US');
  const norm = raw.trim().replace('_', '-');
  const parts = norm.split('-');
  const lang = (parts[0] ?? '').toLowerCase();
  const region = (parts[1] ?? '').toUpperCase();

  if (lang === 'pl' || region === 'PL') return 'PLN';
  if (region === 'GB' || region === 'UK') return 'GBP';
  if (region === 'CH') return 'CHF';
  if (region === 'CA') return 'CAD';
  if (region === 'AU') return 'AUD';
  if (lang === 'ja' || region === 'JP') return 'JPY';
  if (region === 'US') return 'USD';
  if (EURO_REGIONS.has(region) || EURO_LANG_PREFIXES.has(lang)) return 'EUR';
  return 'USD';
}

export interface FormatMoneyOptions {
  showDecimals?: boolean;
  showSign?: boolean;
}

const formatterCache = new Map<string, Intl.NumberFormat>();

function getFormatter(
  currency: CurrencyCode,
  locale: string,
  decimals: number,
  compact: boolean
): Intl.NumberFormat {
  const key = `${currency}|${locale}|${decimals}|${compact ? 'c' : 's'}`;
  const cached = formatterCache.get(key);
  if (cached) return cached;
  const fmt = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    notation: compact ? 'compact' : 'standard',
    minimumFractionDigits: compact ? 0 : decimals,
    maximumFractionDigits: compact ? 1 : decimals,
  });
  formatterCache.set(key, fmt);
  return fmt;
}

export function formatMoney(
  minorUnits: number,
  currency: CurrencyCode,
  locale?: string,
  options: FormatMoneyOptions = {}
): string {
  const meta = CURRENCIES[currency];
  const loc = locale || meta.defaultLocale;
  const safeMinor = Number.isFinite(minorUnits) ? Math.round(minorUnits) : 0;
  const major = safeMinor / meta.minorFactor;
  const hasFractional = meta.decimals > 0 && Math.abs(safeMinor) % meta.minorFactor !== 0;
  const decimals =
    options.showDecimals === true
      ? meta.decimals
      : options.showDecimals === false
        ? 0
        : hasFractional
          ? meta.decimals
          : 0;
  const fmt = getFormatter(currency, loc, decimals, false);
  const absFormatted = fmt.format(Math.abs(major));
  if (safeMinor < 0) return `-${absFormatted}`;
  if (options.showSign && safeMinor > 0) return `+${absFormatted}`;
  return absFormatted;
}

export function formatCompactMoney(
  minorUnits: number,
  currency: CurrencyCode,
  locale?: string
): string {
  const meta = CURRENCIES[currency];
  const loc = locale || meta.defaultLocale;
  const safeMinor = Number.isFinite(minorUnits) ? Math.round(minorUnits) : 0;
  const major = safeMinor / meta.minorFactor;
  const fmt = getFormatter(currency, loc, 0, true);
  return fmt.format(major);
}

/**
 * Parse a user-entered monetary string (US or EU format, optional currency symbols/spaces)
 * into exact integer minor units.
 */
export function parseMoneyInputToCents(
  raw: string,
  currency: CurrencyCode
): number | null {
  const meta = CURRENCIES[currency];
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Detect accounting parentheses e.g. (120.50)
  let negative = false;
  let cleaned = trimmed;
  if (cleaned.startsWith('(') && cleaned.endsWith(')')) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  // Keep digits, dots, commas
  cleaned = cleaned.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;

  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');

  let normalized: string;
  if (lastComma !== -1 && lastDot !== -1) {
    if (lastComma > lastDot) {
      // EU: 1.234,56 -> 1234.56
      normalized = cleaned.replaceAll('.', '').replace(',', '.');
    } else {
      // US: 1,234.56 -> 1234.56
      normalized = cleaned.replaceAll(',', '');
    }
  } else if (lastComma !== -1) {
    const after = cleaned.slice(lastComma + 1);
    const commaCount = (cleaned.match(/,/g) || []).length;
    if (commaCount === 1 && after.length <= 2 && meta.decimals > 0) {
      normalized = cleaned.replace(',', '.');
    } else {
      normalized = cleaned.replaceAll(',', '');
    }
  } else if (lastDot !== -1) {
    const after = cleaned.slice(lastDot + 1);
    const dotCount = (cleaned.match(/\./g) || []).length;
    if (dotCount === 1 && after.length <= 2 && meta.decimals > 0) {
      normalized = cleaned;
    } else if (dotCount > 1 || (after.length === 3 && cleaned.length > 4)) {
      normalized = cleaned.replaceAll('.', '');
    } else {
      normalized = cleaned;
    }
  } else {
    normalized = cleaned;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) return null;
  const minor = Math.round(parsed * meta.minorFactor);
  return negative ? -minor : minor;
}

export function minorUnitsToInputString(
  minorUnits: number,
  currency: CurrencyCode
): string {
  const meta = CURRENCIES[currency];
  const safe = Number.isFinite(minorUnits) ? Math.round(minorUnits) : 0;
  if (meta.decimals === 0) return String(safe);
  const major = safe / meta.minorFactor;
  return safe % meta.minorFactor === 0 ? String(major) : major.toFixed(meta.decimals);
}
