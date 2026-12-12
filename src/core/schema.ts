import {
  type CurrencyCode,
  CURRENCIES,
  isCurrencyCode,
} from './currencies';

export type BucketGroup = 'essentials' | 'living' | 'debt' | 'savings' | 'fun';

export type Cadence = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annual';

export interface IncomeItem {
  id: string;
  label: string;
  /** Monthly-equivalent net income in integer minor units (always normalized for math & v1 compatibility). */
  monthlyCents: number;
  /** Optional pay cadence (defaults to 'monthly' when omitted). */
  cadence?: Cadence;
  /** Raw net amount per cadence when cadence !== 'monthly'. */
  amountCents?: number;
}

export interface BucketItem {
  id: string;
  label: string;
  group: BucketGroup;
  cadence: Cadence;
  amountCents: number;
  /** For savings buckets: true means counts toward projected liquid cash runway; false = locked retirement. */
  liquid: boolean;
  /** 1..12 calendar month for quarterly/annual lump-sum simulation. */
  renewalMonth: number;
}

export interface LifeEvent {
  id: string;
  label: string;
  enabled: boolean;
  startMonth: number;
  durationMonths: number;
  /** When true, monthly income/spend changes persist from startMonth through the end of the timeline. */
  ongoing?: boolean;
  /** When true, locked savings contributions pause proportionally during income drops. */
  pauseLockedSavings?: boolean;
  monthlyIncomeDeltaCents: number;
  monthlySpendDeltaCents: number;
  oneTimeDeltaCents: number;
}

export interface Scenario {
  id: string;
  name: string;
  horizonMonths: number;
  incomeDeltaPct: number;
  spendDeltaPct: number;
  housingDeltaCents: number;
  annualInflationPct: number;
  /** Optional annual interest/yield percentage on positive liquid cash (0..15, default 0). */
  annualCashYieldPct?: number;
  lumpSumBills: boolean;
  events: LifeEvent[];
}

export interface CsvRule {
  id: string;
  pattern: string;
  bucketLabel: string;
  group: BucketGroup;
  /** 'ignore' skips transfers, card autopays, and internal moves so they never double-count. */
  action?: 'bucket' | 'ignore';
}

export interface CashflowDocument {
  schemaVersion: 1;
  id: string;
  name: string;
  updatedAt: number;
  currency: CurrencyCode;
  locale: string;
  startingCashCents: number;
  emergencyTargetMonths: number;
  isSample: boolean;
  incomes: IncomeItem[];
  buckets: BucketItem[];
  scenarios: Scenario[];
  activeScenarioId: string;
  csvRules: CsvRule[];
}

export const FREE_MAX_SCENARIOS = 1;
export const FREE_MAX_HORIZON_MONTHS = 36;
export const PRO_MAX_HORIZON_MONTHS = 120;
export const FREE_MAX_LIFE_EVENTS = 2;
export const FREE_MAX_CSV_ROWS = 60;

export const BUCKET_GROUPS: readonly BucketGroup[] = [
  'essentials',
  'living',
  'debt',
  'savings',
  'fun',
] as const;

export const BUCKET_GROUP_LABELS: Record<BucketGroup, string> = {
  essentials: 'Essentials',
  living: 'Living',
  debt: 'Debt Payoff',
  savings: 'Savings & Investing',
  fun: 'Guilt-Free Fun',
};

export const CADENCES: readonly Cadence[] = [
  'weekly',
  'biweekly',
  'monthly',
  'quarterly',
  'annual',
] as const;

export const CADENCE_LABELS: Record<Cadence, string> = {
  weekly: 'Weekly',
  biweekly: 'Every 2 wks',
  monthly: 'Monthly',
  quarterly: 'Quarterly',
  annual: 'Annual',
};

export const DEFAULT_CSV_RULES: CsvRule[] = [
  { id: 'rule_ign_cc', pattern: 'CREDIT CARD PAYMENT', bucketLabel: 'Transfer (Ignored)', group: 'living', action: 'ignore' },
  { id: 'rule_ign_autopay', pattern: 'AUTOPAY', bucketLabel: 'Transfer (Ignored)', group: 'living', action: 'ignore' },
  { id: 'rule_ign_xfer', pattern: 'INTERNAL TRANSFER', bucketLabel: 'Transfer (Ignored)', group: 'living', action: 'ignore' },
  { id: 'rule_ign_pl', pattern: 'PRZELEW WLASNY', bucketLabel: 'Transfer (Ignored)', group: 'living', action: 'ignore' },
  { id: 'rule_rent', pattern: 'RENT', bucketLabel: 'Housing & Utilities', group: 'essentials' },
  { id: 'rule_mort', pattern: 'MORTGAGE', bucketLabel: 'Housing & Utilities', group: 'essentials' },
  { id: 'rule_util', pattern: 'ELECTRIC', bucketLabel: 'Housing & Utilities', group: 'essentials' },
  { id: 'rule_ins', pattern: 'INSURANCE', bucketLabel: 'Insurance & Annual Bills', group: 'essentials' },
  { id: 'rule_tj', pattern: 'TRADER JOE', bucketLabel: 'Groceries & Dining', group: 'living' },
  { id: 'rule_wf', pattern: 'WHOLE FOODS', bucketLabel: 'Groceries & Dining', group: 'living' },
  { id: 'rule_lidl', pattern: 'LIDL', bucketLabel: 'Groceries & Dining', group: 'living' },
  { id: 'rule_bied', pattern: 'BIEDRONKA', bucketLabel: 'Groceries & Dining', group: 'living' },
  { id: 'rule_uber', pattern: 'UBER', bucketLabel: 'Transport & Commute', group: 'living' },
  { id: 'rule_loan', pattern: 'LOAN', bucketLabel: 'Loan & Debt', group: 'debt' },
  { id: 'rule_vang', pattern: 'VANGUARD', bucketLabel: 'Index Savings', group: 'savings' },
  { id: 'rule_netf', pattern: 'NETFLIX', bucketLabel: 'Subscriptions & Fun', group: 'fun' },
  { id: 'rule_spot', pattern: 'SPOTIFY', bucketLabel: 'Subscriptions & Fun', group: 'fun' },
];

export type PresetId = 'household' | 'single' | 'freelancer' | 'blank';

function scaleForCurrency(usdCents: number, currency: CurrencyCode): number {
  // Keep realistic ballpark numbers per currency while staying strictly integer minor units
  if (currency === 'JPY') return Math.round(usdCents * 1.5); // JPY has minorFactor=1 (~150 JPY per USD)
  if (currency === 'PLN') return Math.round(usdCents * 3.8);
  return usdCents;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createDefaultScenario(currency: CurrencyCode = 'USD'): Scenario {
  return {
    id: 'scn_main',
    name: '4-Month Sabbatical',
    horizonMonths: 36,
    incomeDeltaPct: 0,
    spendDeltaPct: 0,
    housingDeltaCents: 0,
    annualInflationPct: 3,
    lumpSumBills: false,
    events: [
      {
        id: 'evt_sabbatical',
        label: 'Career Break',
        enabled: true,
        startMonth: 10,
        durationMonths: 4,
        pauseLockedSavings: true,
        monthlyIncomeDeltaCents: -scaleForCurrency(560000, currency),
        monthlySpendDeltaCents: -scaleForCurrency(45000, currency),
        oneTimeDeltaCents: 0,
      },
    ],
  };
}

export function createPresetDocument(
  preset: PresetId,
  currency: CurrencyCode = 'USD'
): CashflowDocument {
  const locale = CURRENCIES[currency].defaultLocale;
  const now = Date.now();
  const s = (cents: number) => scaleForCurrency(cents, currency);

  if (preset === 'single') {
    return {
      schemaVersion: 1,
      id: 'doc_single',
      name: 'Single Earner',
      updatedAt: now,
      currency,
      locale,
      startingCashCents: s(1250000),
      emergencyTargetMonths: 6,
      isSample: true,
      incomes: [
        { id: 'inc_salary', label: 'Net Salary', monthlyCents: s(480000) },
      ],
      buckets: [
        { id: 'bkt_rent', label: 'Rent & Utilities', group: 'essentials', cadence: 'monthly', amountCents: s(165000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_food', label: 'Groceries & Dining', group: 'living', cadence: 'monthly', amountCents: s(62000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_transit', label: 'Transit & Health', group: 'living', cadence: 'monthly', amountCents: s(28000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_ins', label: 'Annual Insurance & Travel', group: 'essentials', cadence: 'annual', amountCents: s(180000), liquid: false, renewalMonth: 6 },
        { id: 'bkt_loan', label: 'Student Loan', group: 'debt', cadence: 'monthly', amountCents: s(32000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_save', label: 'Index Savings', group: 'savings', cadence: 'monthly', amountCents: s(95000), liquid: true, renewalMonth: 1 },
        { id: 'bkt_fun', label: 'Guilt-Free Fun', group: 'fun', cadence: 'monthly', amountCents: s(40000), liquid: false, renewalMonth: 1 },
      ],
      scenarios: [
        {
          id: 'scn_car',
          name: 'Car Down Payment',
          horizonMonths: 36,
          incomeDeltaPct: 0,
          spendDeltaPct: 0,
          housingDeltaCents: 0,
          annualInflationPct: 3,
          lumpSumBills: false,
          events: [
            {
              id: 'evt_car',
              label: 'Car Down Payment',
              enabled: true,
              startMonth: 6,
              durationMonths: 1,
              monthlyIncomeDeltaCents: 0,
              monthlySpendDeltaCents: 0,
              oneTimeDeltaCents: -s(700000),
            },
          ],
        },
      ],
      activeScenarioId: 'scn_car',
      csvRules: DEFAULT_CSV_RULES.map((r) => ({ ...r })),
    };
  }

  if (preset === 'freelancer') {
    return {
      schemaVersion: 1,
      id: 'doc_freelancer',
      name: 'Independent Freelancer',
      updatedAt: now,
      currency,
      locale,
      startingCashCents: s(2800000),
      emergencyTargetMonths: 8,
      isSample: true,
      incomes: [
        { id: 'inc_retainer', label: 'Core Retainer', monthlyCents: s(420000) },
        { id: 'inc_projects', label: 'Project Work Avg', monthlyCents: s(240000) },
      ],
      buckets: [
        { id: 'bkt_home', label: 'Housing & Studio', group: 'essentials', cadence: 'monthly', amountCents: s(185000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_health', label: 'Health & Liability Ins.', group: 'essentials', cadence: 'quarterly', amountCents: s(135000), liquid: false, renewalMonth: 3 },
        { id: 'bkt_living', label: 'Groceries & Daily Living', group: 'living', cadence: 'monthly', amountCents: s(78000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_tools', label: 'Software & Gear Reserve', group: 'living', cadence: 'annual', amountCents: s(240000), liquid: false, renewalMonth: 9 },
        { id: 'bkt_tax', label: 'Tax & Safety Reserve', group: 'savings', cadence: 'monthly', amountCents: s(110000), liquid: true, renewalMonth: 1 },
        { id: 'bkt_retire', label: 'Retirement Account', group: 'savings', cadence: 'monthly', amountCents: s(80000), liquid: false, renewalMonth: 1 },
        { id: 'bkt_fun', label: 'Travel & Fun', group: 'fun', cadence: 'monthly', amountCents: s(48000), liquid: false, renewalMonth: 1 },
      ],
      scenarios: [
        {
          id: 'scn_slow_q',
          name: 'Slow Quarter Dip',
          horizonMonths: 36,
          incomeDeltaPct: 0,
          spendDeltaPct: -5,
          housingDeltaCents: 0,
          annualInflationPct: 3,
          lumpSumBills: false,
          events: [
            {
              id: 'evt_slow_q',
              label: 'Slow Client Quarter',
              enabled: true,
              startMonth: 8,
              durationMonths: 3,
              monthlyIncomeDeltaCents: -s(240000),
              monthlySpendDeltaCents: 0,
              oneTimeDeltaCents: 0,
            },
          ],
        },
      ],
      activeScenarioId: 'scn_slow_q',
      csvRules: DEFAULT_CSV_RULES.map((r) => ({ ...r })),
    };
  }

  if (preset === 'blank') {
    return {
      schemaVersion: 1,
      id: createId('doc'),
      name: 'My Cashflow',
      updatedAt: now,
      currency,
      locale,
      startingCashCents: 0,
      emergencyTargetMonths: 6,
      isSample: false,
      incomes: [
        { id: 'inc_1', label: 'Primary Net Income', monthlyCents: 0 },
      ],
      buckets: [
        { id: 'bkt_1', label: 'Housing & Utilities', group: 'essentials', cadence: 'monthly', amountCents: 0, liquid: false, renewalMonth: 1 },
        { id: 'bkt_2', label: 'Groceries & Living', group: 'living', cadence: 'monthly', amountCents: 0, liquid: false, renewalMonth: 1 },
        { id: 'bkt_3', label: 'Savings', group: 'savings', cadence: 'monthly', amountCents: 0, liquid: true, renewalMonth: 1 },
      ],
      scenarios: [
        {
          id: 'scn_1',
          name: 'What-If Plan',
          horizonMonths: 36,
          incomeDeltaPct: 0,
          spendDeltaPct: 0,
          housingDeltaCents: 0,
          annualInflationPct: 3,
          lumpSumBills: false,
          events: [],
        },
      ],
      activeScenarioId: 'scn_1',
      csvRules: DEFAULT_CSV_RULES.map((r) => ({ ...r })),
    };
  }

  // Default: Sample Household (leaves 1 Free Life Event slot open since Free cap is 2)
  return {
    schemaVersion: 1,
    id: 'doc_sample_household',
    name: 'Sample Household',
    updatedAt: now,
    currency,
    locale,
    startingCashCents: s(1850000),
    emergencyTargetMonths: 6,
    isSample: true,
    incomes: [
      { id: 'inc_primary', label: 'Primary Net Pay', monthlyCents: s(560000) },
      { id: 'inc_partner', label: 'Side / Partner Income', monthlyCents: s(140000) },
    ],
    buckets: [
      { id: 'bkt_housing', label: 'Housing & Utilities', group: 'essentials', cadence: 'monthly', amountCents: s(205000), liquid: false, renewalMonth: 1 },
      { id: 'bkt_groceries', label: 'Groceries & Dining', group: 'living', cadence: 'monthly', amountCents: s(82000), liquid: false, renewalMonth: 1 },
      { id: 'bkt_transport', label: 'Transport & Health', group: 'living', cadence: 'monthly', amountCents: s(38000), liquid: false, renewalMonth: 1 },
      { id: 'bkt_insurance', label: 'Annual Insurance & Taxes', group: 'essentials', cadence: 'annual', amountCents: s(192000), liquid: false, renewalMonth: 5 },
      { id: 'bkt_car_loan', label: 'Car Loan', group: 'debt', cadence: 'monthly', amountCents: s(39000), liquid: false, renewalMonth: 1 },
      { id: 'bkt_savings', label: 'Index Savings', group: 'savings', cadence: 'monthly', amountCents: s(125000), liquid: true, renewalMonth: 1 },
      { id: 'bkt_retire', label: 'Retirement (Locked)', group: 'savings', cadence: 'monthly', amountCents: s(45000), liquid: false, renewalMonth: 1 },
      { id: 'bkt_fun', label: 'Guilt-Free Fun & Travel', group: 'fun', cadence: 'monthly', amountCents: s(52000), liquid: false, renewalMonth: 1 },
    ],
    scenarios: [createDefaultScenario(currency)],
    activeScenarioId: 'scn_main',
    csvRules: DEFAULT_CSV_RULES.map((r) => ({ ...r })),
  };
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value);
  return rounded < min ? min : rounded > max ? max : rounded;
}

function cleanLabel(value: unknown, fallback: string, maxLen = 64): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  return trimmed || fallback;
}

function cleanId(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().slice(0, 64);
  return cleaned || fallback;
}

function isBucketGroup(value: unknown): value is BucketGroup {
  return (
    value === 'essentials' ||
    value === 'living' ||
    value === 'debt' ||
    value === 'savings' ||
    value === 'fun'
  );
}

function isCadence(value: unknown): value is Cadence {
  return (
    value === 'weekly' ||
    value === 'biweekly' ||
    value === 'monthly' ||
    value === 'quarterly' ||
    value === 'annual'
  );
}

const MAX_MINOR = 900_000_000_000; // $9B in cents, well inside safe integer range

function normalizeCadenceToMonthly(amountCents: number, cadence: Cadence): number {
  const safe = Number.isFinite(amountCents) ? Math.max(0, Math.round(amountCents)) : 0;
  switch (cadence) {
    case 'weekly':
      return Math.round((safe * 52) / 12);
    case 'biweekly':
      return Math.round((safe * 26) / 12);
    case 'monthly':
      return safe;
    case 'quarterly':
      return Math.round(safe / 3);
    case 'annual':
      return Math.round(safe / 12);
  }
}

export function validateAndFix(
  raw: unknown,
  fallbackCurrency: CurrencyCode = 'USD'
): CashflowDocument {
  if (!raw || typeof raw !== 'object') {
    return createPresetDocument('household', fallbackCurrency);
  }
  const obj = raw as Record<string, unknown>;
  const currency: CurrencyCode = isCurrencyCode(obj.currency)
    ? obj.currency
    : fallbackCurrency;
  const locale =
    typeof obj.locale === 'string' && obj.locale.trim().length > 0
      ? obj.locale.trim().slice(0, 24)
      : CURRENCIES[currency].defaultLocale;

  const id = cleanId(obj.id, createId('doc'));
  const name = cleanLabel(obj.name, 'My Cashflow', 64);
  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? Math.round(obj.updatedAt)
      : Date.now();
  const startingCashCents = clampInt(obj.startingCashCents, 0, 0, MAX_MINOR);
  const emergencyTargetMonths = clampInt(obj.emergencyTargetMonths, 6, 1, 36);
  const isSample = Boolean(obj.isSample);

  const rawIncomes = Array.isArray(obj.incomes) ? obj.incomes : [];
  const seenIncIds = new Set<string>();
  const incomes: IncomeItem[] = [];
  for (let i = 0; i < rawIncomes.length; i++) {
    const item = rawIncomes[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    let itemId = cleanId(rec.id, `inc_${i + 1}`);
    while (seenIncIds.has(itemId)) itemId = `${itemId}_${i}`;
    seenIncIds.add(itemId);
    const cadence: Cadence = isCadence(rec.cadence) ? rec.cadence : 'monthly';
    const rawMonthly = clampInt(rec.monthlyCents, 0, 0, MAX_MINOR);
    if (cadence !== 'monthly') {
      const amountCents =
        typeof rec.amountCents === 'number' && Number.isFinite(rec.amountCents)
          ? clampInt(rec.amountCents, rawMonthly, 0, MAX_MINOR)
          : rawMonthly;
      incomes.push({
        id: itemId,
        label: cleanLabel(rec.label, `Income ${i + 1}`),
        cadence,
        amountCents,
        monthlyCents: normalizeCadenceToMonthly(amountCents, cadence),
      });
    } else {
      incomes.push({
        id: itemId,
        label: cleanLabel(rec.label, `Income ${i + 1}`),
        monthlyCents: rawMonthly,
      });
    }
  }

  const rawBuckets = Array.isArray(obj.buckets) ? obj.buckets : [];
  const seenBktIds = new Set<string>();
  const buckets: BucketItem[] = [];
  for (let i = 0; i < rawBuckets.length; i++) {
    const item = rawBuckets[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    let itemId = cleanId(rec.id, `bkt_${i + 1}`);
    while (seenBktIds.has(itemId)) itemId = `${itemId}_${i}`;
    seenBktIds.add(itemId);
    const group: BucketGroup = isBucketGroup(rec.group) ? rec.group : 'living';
    const cadence: Cadence = isCadence(rec.cadence) ? rec.cadence : 'monthly';
    buckets.push({
      id: itemId,
      label: cleanLabel(rec.label, `Bucket ${i + 1}`),
      group,
      cadence,
      amountCents: clampInt(rec.amountCents, 0, 0, MAX_MINOR),
      liquid: typeof rec.liquid === 'boolean' ? rec.liquid : group === 'savings',
      renewalMonth: clampInt(rec.renewalMonth, 1, 1, 12),
    });
  }

  const rawScenarios = Array.isArray(obj.scenarios) ? obj.scenarios : [];
  const seenScnIds = new Set<string>();
  const scenarios: Scenario[] = [];
  for (let i = 0; i < rawScenarios.length; i++) {
    const item = rawScenarios[i];
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    let scnId = cleanId(rec.id, `scn_${i + 1}`);
    while (seenScnIds.has(scnId)) scnId = `${scnId}_${i}`;
    seenScnIds.add(scnId);

    const rawEvents = Array.isArray(rec.events) ? rec.events : [];
    const seenEvtIds = new Set<string>();
    const events: LifeEvent[] = [];
    for (let j = 0; j < rawEvents.length; j++) {
      const ev = rawEvents[j];
      if (!ev || typeof ev !== 'object') continue;
      const evRec = ev as Record<string, unknown>;
      let evId = cleanId(evRec.id, `evt_${j + 1}`);
      while (seenEvtIds.has(evId)) evId = `${evId}_${j}`;
      seenEvtIds.add(evId);
      const evtObj: LifeEvent = {
        id: evId,
        label: cleanLabel(evRec.label, `Event ${j + 1}`),
        enabled: typeof evRec.enabled === 'boolean' ? evRec.enabled : true,
        startMonth: clampInt(evRec.startMonth, 1, 1, PRO_MAX_HORIZON_MONTHS),
        durationMonths: clampInt(evRec.durationMonths, 1, 1, PRO_MAX_HORIZON_MONTHS),
        monthlyIncomeDeltaCents: clampInt(evRec.monthlyIncomeDeltaCents, 0, -MAX_MINOR, MAX_MINOR),
        monthlySpendDeltaCents: clampInt(evRec.monthlySpendDeltaCents, 0, -MAX_MINOR, MAX_MINOR),
        oneTimeDeltaCents: clampInt(evRec.oneTimeDeltaCents, 0, -MAX_MINOR, MAX_MINOR),
      };
      if (evRec.ongoing === true) evtObj.ongoing = true;
      if (evRec.pauseLockedSavings === true) evtObj.pauseLockedSavings = true;
      events.push(evtObj);
    }

    const yieldPct =
      typeof rec.annualCashYieldPct === 'number' && Number.isFinite(rec.annualCashYieldPct)
        ? Math.max(0, Math.min(15, Math.round(rec.annualCashYieldPct * 10) / 10))
        : 0;

    const scnObj: Scenario = {
      id: scnId,
      name: cleanLabel(rec.name, `Scenario ${i + 1}`),
      horizonMonths: clampInt(rec.horizonMonths, 36, 12, PRO_MAX_HORIZON_MONTHS),
      incomeDeltaPct: clampInt(rec.incomeDeltaPct, 0, -90, 200),
      spendDeltaPct: clampInt(rec.spendDeltaPct, 0, -80, 150),
      housingDeltaCents: clampInt(rec.housingDeltaCents, 0, -MAX_MINOR, MAX_MINOR),
      annualInflationPct: clampInt(rec.annualInflationPct, 3, 0, 20),
      lumpSumBills: Boolean(rec.lumpSumBills),
      events,
    };
    if (yieldPct > 0) scnObj.annualCashYieldPct = yieldPct;
    scenarios.push(scnObj);
  }

  if (scenarios.length === 0) {
    scenarios.push(createDefaultScenario(currency));
  }

  const rawActiveId = typeof obj.activeScenarioId === 'string' ? obj.activeScenarioId : '';
  const activeScenarioId = scenarios.some((s) => s.id === rawActiveId)
    ? rawActiveId
    : scenarios[0]!.id;

  const rawRules = Array.isArray(obj.csvRules) ? obj.csvRules : DEFAULT_CSV_RULES;
  const csvRules: CsvRule[] = [];
  const seenRuleIds = new Set<string>();
  for (let i = 0; i < rawRules.length; i++) {
    const r = rawRules[i];
    if (!r || typeof r !== 'object') continue;
    const rec = r as Record<string, unknown>;
    const pattern = cleanLabel(rec.pattern, '', 48);
    if (!pattern) continue;
    let rId = cleanId(rec.id, `rule_${i + 1}`);
    while (seenRuleIds.has(rId)) rId = `${rId}_${i}`;
    seenRuleIds.add(rId);
    const ruleObj: CsvRule = {
      id: rId,
      pattern,
      bucketLabel: cleanLabel(rec.bucketLabel, 'General Living'),
      group: isBucketGroup(rec.group) ? rec.group : 'living',
    };
    if (rec.action === 'ignore') ruleObj.action = 'ignore';
    csvRules.push(ruleObj);
  }

  return {
    schemaVersion: 1,
    id,
    name,
    updatedAt,
    currency,
    locale,
    startingCashCents,
    emergencyTargetMonths,
    isSample,
    incomes,
    buckets,
    scenarios,
    activeScenarioId,
    csvRules,
  };
}

export function getActiveScenario(doc: CashflowDocument): Scenario {
  return doc.scenarios.find((s) => s.id === doc.activeScenarioId) ?? doc.scenarios[0]!;
}

/**
 * Deterministic canonical JSON serializer: omits any transient UI fields
 * and preserves exact schemaVersion: 1 field ordering.
 */
export function serializeCanonical(doc: CashflowDocument): string {
  const clean = validateAndFix(doc, doc.currency);
  return JSON.stringify(clean, null, 2);
}
