import {
  type BucketGroup,
  type BucketItem,
  type Cadence,
  type CashflowDocument,
  type Scenario,
  BUCKET_GROUPS,
} from './schema';

export function cadenceToMonthlyCents(amountCents: number, cadence: Cadence): number {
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

export interface AdjustedIncomeFlow {
  id: string;
  label: string;
  monthlyCents: number;
}

export interface AdjustedBucketFlow {
  id: string;
  label: string;
  group: BucketGroup;
  cadence: Cadence;
  liquid: boolean;
  renewalMonth: number;
  baseMonthlyCents: number;
  adjustedMonthlyCents: number;
}

export interface MonthlyCashflowSummary {
  incomes: AdjustedIncomeFlow[];
  buckets: AdjustedBucketFlow[];
  totalIncomeCents: number;
  totalExpensesCents: number;
  totalSavingsCents: number;
  liquidSavingsCents: number;
  lockedSavingsCents: number;
  totalAllocatedCents: number;
  unallocatedSurplusCents: number;
  deficitCents: number;
  /** Net change to liquid cash each month (income - expenses - lockedSavings). */
  netLiquidMonthlyDeltaCents: number;
  /** Total monthly wealth retained (savings + unallocatedSurplus - deficit). */
  netRetainedMonthlyCents: number;
  /** Retained wealth as a % of net monthly income, 1 decimal precision. */
  savingsRatePct: number;
  /** Starting cash divided by monthly expenses (excludes savings, which pause if income stops). */
  emergencyRunwayMonths: number;
  emergencyTargetCents: number;
  groupTotals: Record<BucketGroup, number>;
}

export function findPrimaryHousingBucketIndex(buckets: readonly BucketItem[]): number {
  const housingRe = /hous|rent|mortg/i;
  const exact = buckets.findIndex((b) => b.group === 'essentials' && housingRe.test(b.label));
  if (exact !== -1) return exact;
  return buckets.findIndex((b) => b.group === 'essentials');
}

export function findPrimaryHousingBucketLabel(buckets: readonly BucketItem[]): string {
  const idx = findPrimaryHousingBucketIndex(buckets);
  return idx !== -1 ? buckets[idx]!.label : 'Housing Adjustment';
}

export function computeMonthlySummary(
  doc: CashflowDocument,
  scenario?: Pick<Scenario, 'incomeDeltaPct' | 'spendDeltaPct' | 'housingDeltaCents'>
): MonthlyCashflowSummary {
  const incomePct = scenario ? scenario.incomeDeltaPct : 0;
  const spendPct = scenario ? scenario.spendDeltaPct : 0;
  const housingDelta = scenario ? scenario.housingDeltaCents : 0;

  const incomes: AdjustedIncomeFlow[] = doc.incomes.map((inc) => {
    const adjusted = Math.max(0, Math.round(inc.monthlyCents * (1 + incomePct / 100)));
    return {
      id: inc.id,
      label: inc.label,
      monthlyCents: adjusted,
    };
  });

  const housingIdx = findPrimaryHousingBucketIndex(doc.buckets);

  const buckets: AdjustedBucketFlow[] = doc.buckets.map((b, idx) => {
    const baseMonthly = cadenceToMonthlyCents(b.amountCents, b.cadence);
    let adjusted = baseMonthly;
    if (b.group !== 'savings') {
      adjusted = Math.round(baseMonthly * (1 + spendPct / 100));
    }
    if (idx === housingIdx && housingDelta !== 0) {
      adjusted = Math.max(0, adjusted + housingDelta);
    } else {
      adjusted = Math.max(0, adjusted);
    }
    return {
      id: b.id,
      label: b.label,
      group: b.group,
      cadence: b.cadence,
      liquid: b.liquid,
      renewalMonth: b.renewalMonth,
      baseMonthlyCents: baseMonthly,
      adjustedMonthlyCents: adjusted,
    };
  });

  // If user added housing delta when no essentials bucket exists, reflect it cleanly
  if (housingIdx === -1 && housingDelta > 0) {
    buckets.unshift({
      id: 'bkt_housing_delta',
      label: 'Housing Adjustment',
      group: 'essentials',
      cadence: 'monthly',
      liquid: false,
      renewalMonth: 1,
      baseMonthlyCents: 0,
      adjustedMonthlyCents: housingDelta,
    });
  }

  let totalIncomeCents = 0;
  for (const inc of incomes) totalIncomeCents += inc.monthlyCents;

  const groupTotals: Record<BucketGroup, number> = {
    essentials: 0,
    living: 0,
    debt: 0,
    savings: 0,
    fun: 0,
  };

  let totalExpensesCents = 0;
  let totalSavingsCents = 0;
  let liquidSavingsCents = 0;
  let lockedSavingsCents = 0;

  for (const b of buckets) {
    groupTotals[b.group] += b.adjustedMonthlyCents;
    if (b.group === 'savings') {
      totalSavingsCents += b.adjustedMonthlyCents;
      if (b.liquid) {
        liquidSavingsCents += b.adjustedMonthlyCents;
      } else {
        lockedSavingsCents += b.adjustedMonthlyCents;
      }
    } else {
      totalExpensesCents += b.adjustedMonthlyCents;
    }
  }

  const totalAllocatedCents = totalExpensesCents + totalSavingsCents;
  const unallocatedSurplusCents = Math.max(0, totalIncomeCents - totalAllocatedCents);
  const deficitCents = Math.max(0, totalAllocatedCents - totalIncomeCents);

  // Conservation identity:
  // totalIncomeCents + deficitCents === totalAllocatedCents + unallocatedSurplusCents
  const netLiquidMonthlyDeltaCents =
    totalIncomeCents - totalExpensesCents - lockedSavingsCents;
  const netRetainedMonthlyCents =
    totalSavingsCents + unallocatedSurplusCents - deficitCents;

  const savingsRatePct =
    totalIncomeCents > 0
      ? Math.round((netRetainedMonthlyCents / totalIncomeCents) * 1000) / 10
      : 0;

  const emergencyRunwayMonths =
    totalExpensesCents > 0
      ? Math.round((doc.startingCashCents / totalExpensesCents) * 10) / 10
      : doc.startingCashCents > 0
        ? Infinity
        : 0;

  const emergencyTargetCents = totalExpensesCents * doc.emergencyTargetMonths;

  return {
    incomes,
    buckets,
    totalIncomeCents,
    totalExpensesCents,
    totalSavingsCents,
    liquidSavingsCents,
    lockedSavingsCents,
    totalAllocatedCents,
    unallocatedSurplusCents,
    deficitCents,
    netLiquidMonthlyDeltaCents,
    netRetainedMonthlyCents,
    savingsRatePct,
    emergencyRunwayMonths,
    emergencyTargetCents,
    groupTotals,
  };
}

export type SankeyNodeKind =
  | 'income'
  | 'deficit'
  | 'hub'
  | BucketGroup
  | 'surplus';

export interface SankeyNode {
  id: string;
  label: string;
  column: 0 | 1 | 2;
  kind: SankeyNodeKind;
  valueCents: number;
  shareOfIncomePct: number;
  bucketId?: string;
  incomeId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  colorVar: string;
}

export interface SankeyLink {
  id: string;
  sourceId: string;
  targetId: string;
  valueCents: number;
  shareOfIncomePct: number;
  colorVar: string;
  pathD: string;
  thickness: number;
}

export interface SankeyLayout {
  width: number;
  height: number;
  totalFlowCents: number;
  leftSumCents: number;
  rightSumCents: number;
  isEmpty: boolean;
  nodes: SankeyNode[];
  links: SankeyLink[];
  summary: MonthlyCashflowSummary;
}

function colorVarForKind(kind: SankeyNodeKind): string {
  switch (kind) {
    case 'income':
      return 'var(--cf-flow-income)';
    case 'deficit':
      return 'var(--cf-flow-deficit)';
    case 'hub':
      return 'var(--cf-flow-hub)';
    case 'essentials':
      return 'var(--cf-flow-essentials)';
    case 'living':
      return 'var(--cf-flow-living)';
    case 'debt':
      return 'var(--cf-flow-debt)';
    case 'savings':
      return 'var(--cf-flow-savings)';
    case 'fun':
      return 'var(--cf-flow-fun)';
    case 'surplus':
      return 'var(--cf-flow-surplus)';
  }
}

function makeRibbonPath(
  x0: number,
  y0Top: number,
  y0Bot: number,
  x1: number,
  y1Top: number,
  y1Bot: number
): string {
  const cx = (x0 + x1) / 2;
  return [
    `M ${x0.toFixed(1)} ${y0Top.toFixed(1)}`,
    `C ${cx.toFixed(1)} ${y0Top.toFixed(1)}, ${cx.toFixed(1)} ${y1Top.toFixed(1)}, ${x1.toFixed(1)} ${y1Top.toFixed(1)}`,
    `L ${x1.toFixed(1)} ${y1Bot.toFixed(1)}`,
    `C ${cx.toFixed(1)} ${y1Bot.toFixed(1)}, ${cx.toFixed(1)} ${y0Bot.toFixed(1)}, ${x0.toFixed(1)} ${y0Bot.toFixed(1)}`,
    'Z',
  ].join(' ');
}

export function computeSankeyLayout(
  doc: CashflowDocument,
  scenario?: Pick<Scenario, 'incomeDeltaPct' | 'spendDeltaPct' | 'housingDeltaCents'>,
  width = 800,
  height = 360
): SankeyLayout {
  const summary = computeMonthlySummary(doc, scenario);
  const totalFlowCents = Math.max(summary.totalIncomeCents, summary.totalAllocatedCents);

  if (totalFlowCents <= 0) {
    return {
      width,
      height,
      totalFlowCents: 0,
      leftSumCents: 0,
      rightSumCents: 0,
      isEmpty: true,
      nodes: [],
      links: [],
      summary,
    };
  }

  const shareBase = summary.totalIncomeCents > 0 ? summary.totalIncomeCents : totalFlowCents;
  const pct = (val: number) => Math.round((val / shareBase) * 1000) / 10;

  interface RawItem {
    id: string;
    label: string;
    kind: SankeyNodeKind;
    valueCents: number;
    bucketId?: string;
    incomeId?: string;
  }

  const leftRaw: RawItem[] = summary.incomes
    .filter((i) => i.monthlyCents > 0)
    .map((i) => ({
      id: `in_${i.id}`,
      label: i.label,
      kind: 'income' as const,
      valueCents: i.monthlyCents,
      incomeId: i.id,
    }));

  if (summary.deficitCents > 0) {
    leftRaw.push({
      id: 'in_deficit',
      label: 'Cash Drawdown (Deficit)',
      kind: 'deficit',
      valueCents: summary.deficitCents,
    });
  }

  // Order right column cleanly by semantic group order, then descending value within group
  const groupRank = new Map<BucketGroup, number>(
    BUCKET_GROUPS.map((g, idx) => [g, idx])
  );
  const rightRaw: RawItem[] = summary.buckets
    .filter((b) => b.adjustedMonthlyCents > 0)
    .sort((a, b) => {
      const ra = groupRank.get(a.group) ?? 99;
      const rb = groupRank.get(b.group) ?? 99;
      if (ra !== rb) return ra - rb;
      return b.adjustedMonthlyCents - a.adjustedMonthlyCents;
    })
    .map((b) => ({
      id: `out_${b.id}`,
      label: b.label,
      kind: b.group,
      valueCents: b.adjustedMonthlyCents,
      bucketId: b.id,
    }));

  if (summary.unallocatedSurplusCents > 0) {
    rightRaw.push({
      id: 'out_surplus',
      label: 'Monthly Surplus',
      kind: 'surplus',
      valueCents: summary.unallocatedSurplusCents,
    });
  }

  const leftSumCents = leftRaw.reduce((acc, n) => acc + n.valueCents, 0);
  const rightSumCents = rightRaw.reduce((acc, n) => acc + n.valueCents, 0);

  // Dynamically expand SVG height when many buckets exist so 2-line labels never collide
  const maxColCount = Math.max(leftRaw.length, rightRaw.length);
  const effectiveHeight = Math.max(height, maxColCount * 36 + 64);

  const nodeW = 14;
  const padTop = 30;
  const padBot = 26;
  const leftMargin = 182;
  const rightMargin = 216;
  const xLeft = leftMargin;
  const xRight = Math.max(xLeft + 220, width - rightMargin - nodeW);
  const xMid = Math.round((xLeft + xRight) / 2);

  const usableH = Math.max(120, effectiveHeight - padTop - padBot);

  function layoutColumn(
    items: RawItem[],
    column: 0 | 2,
    x: number
  ): SankeyNode[] {
    if (items.length === 0) return [];
    const gap = items.length > 7 ? 12 : 14;
    const totalGap = gap * Math.max(0, items.length - 1);
    const availH = Math.max(40, usableH - totalGap);
    const minNodeH = 16;

    // Proportional heights with a comfortable floor so every 2-line label sits cleanly beside its node
    const rawHeights = items.map((it) => Math.max(minNodeH, (it.valueCents / totalFlowCents) * availH));
    const sumRawH = rawHeights.reduce((a, b) => a + b, 0);
    const scale = sumRawH > availH ? availH / sumRawH : 1;
    const heights = rawHeights.map((h) => h * scale);
    const totalColH = heights.reduce((a, b) => a + b, 0) + totalGap;

    let yCursor = padTop + (usableH - totalColH) / 2;
    return items.map((it, idx) => {
      const h = heights[idx]!;
      const node: SankeyNode = {
        id: it.id,
        label: it.label,
        column,
        kind: it.kind,
        valueCents: it.valueCents,
        shareOfIncomePct: pct(it.valueCents),
        bucketId: it.bucketId,
        incomeId: it.incomeId,
        x,
        y: yCursor,
        width: nodeW,
        height: h,
        colorVar: colorVarForKind(it.kind),
      };
      yCursor += h + gap;
      return node;
    });
  }

  const leftNodes = layoutColumn(leftRaw, 0, xLeft);
  const rightNodes = layoutColumn(rightRaw, 2, xRight);

  const hubHeight = Math.max(
    64,
    Math.min(
      usableH * 0.82,
      Math.max(
        leftNodes.reduce((a, n) => a + n.height, 0),
        rightNodes.reduce((a, n) => a + n.height, 0)
      )
    )
  );
  const hubNode: SankeyNode = {
    id: 'hub_net',
    label: summary.deficitCents > 0 ? 'Monthly Outflow' : 'Net Monthly Flow',
    column: 1,
    kind: 'hub',
    valueCents: totalFlowCents,
    shareOfIncomePct: pct(totalFlowCents),
    x: xMid,
    y: padTop + (usableH - hubHeight) / 2,
    width: nodeW,
    height: hubHeight,
    colorVar: colorVarForKind('hub'),
  };

  const links: SankeyLink[] = [];

  // Left -> Hub ribbons
  let hubLeftY = hubNode.y;
  for (const src of leftNodes) {
    const segH = (src.valueCents / totalFlowCents) * hubNode.height;
    links.push({
      id: `lnk_${src.id}_hub`,
      sourceId: src.id,
      targetId: hubNode.id,
      valueCents: src.valueCents,
      shareOfIncomePct: src.shareOfIncomePct,
      colorVar: src.colorVar,
      thickness: segH,
      pathD: makeRibbonPath(
        src.x + src.width,
        src.y,
        src.y + src.height,
        hubNode.x,
        hubLeftY,
        hubLeftY + segH
      ),
    });
    hubLeftY += segH;
  }

  // Hub -> Right ribbons
  let hubRightY = hubNode.y;
  for (const dst of rightNodes) {
    const segH = (dst.valueCents / totalFlowCents) * hubNode.height;
    links.push({
      id: `lnk_hub_${dst.id}`,
      sourceId: hubNode.id,
      targetId: dst.id,
      valueCents: dst.valueCents,
      shareOfIncomePct: dst.shareOfIncomePct,
      colorVar: dst.colorVar,
      thickness: segH,
      pathD: makeRibbonPath(
        hubNode.x + hubNode.width,
        hubRightY,
        hubRightY + segH,
        dst.x,
        dst.y,
        dst.y + dst.height
      ),
    });
    hubRightY += segH;
  }

  return {
    width,
    height: effectiveHeight,
    totalFlowCents,
    leftSumCents,
    rightSumCents,
    isEmpty: false,
    nodes: [...leftNodes, hubNode, ...rightNodes],
    links,
    summary,
  };
}
