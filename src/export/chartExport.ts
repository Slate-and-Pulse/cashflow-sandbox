import { formatCompactMoney, formatMoney } from '../core/currencies';
import { computeSankeyLayout } from '../core/moneyMath';
import { simulateRunway } from '../core/runwayEngine';
import { type CashflowDocument, getActiveScenario } from '../core/schema';
import { THEMES, type ThemeId } from '../core/themes';

export function escapeXml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function resolveColor(colorVar: string, tokens: Record<string, string>): string {
  const m = colorVar.match(/^var\((--cf-[a-z0-9-]+)\)$/);
  if (m && m[1] && tokens[m[1]]) return tokens[m[1]]!;
  return colorVar;
}

function truncate(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).trimEnd()}...`;
}

export function buildStandaloneSankeySvg(
  doc: CashflowDocument,
  themeId: ThemeId,
  options: { redacted?: boolean } = {}
): string {
  const redacted = Boolean(options.redacted);
  const tokens = THEMES[themeId].tokens;
  const scenario = getActiveScenario(doc);
  const layout = computeSankeyLayout(doc, scenario, 840, 380);
  const bg = tokens['--cf-bg'] ?? '#0f172a';
  const surface = tokens['--cf-surface'] ?? '#1e293b';
  const border = tokens['--cf-border'] ?? '#334155';
  const ink = tokens['--cf-ink'] ?? '#f8fafc';
  const muted = tokens['--cf-ink-muted'] ?? '#cbd5e1';

  const headerH = 56;
  const totalH = layout.height + headerH + 24;
  const width = layout.width;

  // Deterministic vertical label collision-avoidance matching SankeyChart.tsx
  const labelYById = new Map<string, number>();
  for (const col of [0, 2] as const) {
    const colNodes = layout.nodes
      .filter((n) => n.column === col)
      .sort((a, b) => a.y - b.y);
    let prevY = -Infinity;
    for (const n of colNodes) {
      const placed = Math.max(n.y + n.height / 2, prevY + 28);
      labelYById.set(n.id, placed);
      prevY = placed;
    }
  }

  const linksMarkup = layout.links
    .map((l) => {
      const fill = resolveColor(l.colorVar, tokens);
      return `<path d="${l.pathD}" fill="${escapeXml(fill)}" fill-opacity="0.44"/>`;
    })
    .join('\n    ');

  const nodesMarkup = layout.nodes
    .map((n) => {
      const fill = resolveColor(n.colorVar, tokens);
      const midY = labelYById.get(n.id) ?? n.y + n.height / 2;
      const valText = redacted
        ? `${n.shareOfIncomePct.toFixed(1)}%`
        : `${formatMoney(n.valueCents, doc.currency, doc.locale)} (${n.shareOfIncomePct.toFixed(0)}%)`;

      let labelXml = '';
      if (n.column === 0) {
        labelXml = `<text x="${(n.x - 10).toFixed(1)}" y="${(midY - 2).toFixed(1)}" text-anchor="end" fill="${ink}" font-size="12" font-weight="600">${escapeXml(truncate(n.label, 22))}</text>
      <text x="${(n.x - 10).toFixed(1)}" y="${(midY + 12).toFixed(1)}" text-anchor="end" fill="${muted}" font-size="11">${escapeXml(valText)}</text>`;
      } else if (n.column === 1) {
        const hubVal = redacted
          ? `${n.shareOfIncomePct.toFixed(0)}%`
          : formatMoney(n.valueCents, doc.currency, doc.locale);
        labelXml = `<text x="${(n.x + n.width / 2).toFixed(1)}" y="${Math.max(14, n.y - 10).toFixed(1)}" text-anchor="middle" fill="${ink}" font-size="12.5" font-weight="700">${escapeXml(n.label)}: ${escapeXml(hubVal)}</text>`;
      } else {
        labelXml = `<text x="${(n.x + n.width + 10).toFixed(1)}" y="${(midY - 2).toFixed(1)}" text-anchor="start" fill="${ink}" font-size="12" font-weight="600">${escapeXml(truncate(n.label, 22))}</text>
      <text x="${(n.x + n.width + 10).toFixed(1)}" y="${(midY + 12).toFixed(1)}" text-anchor="start" fill="${muted}" font-size="11">${escapeXml(valText)}</text>`;
      }

      return `<g>
      <rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${n.width}" height="${n.height.toFixed(1)}" rx="4" fill="${escapeXml(fill)}"/>
      ${labelXml}
    </g>`;
    })
    .join('\n    ');

  const subtitle = redacted
    ? `${scenario.name} - Percentages-Only Privacy View`
    : `${scenario.name} - Monthly Net ${formatMoney(layout.summary.totalIncomeCents, doc.currency, doc.locale)}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${totalH}" viewBox="0 0 ${width} ${totalH}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
  <rect width="${width}" height="${totalH}" fill="${bg}"/>
  <rect x="12" y="12" width="${width - 24}" height="${totalH - 24}" rx="14" fill="${surface}" stroke="${border}"/>
  <text x="28" y="38" fill="${ink}" font-size="16" font-weight="700">${escapeXml(doc.name)} - Monthly Cashflow</text>
  <text x="28" y="56" fill="${muted}" font-size="11.5">${escapeXml(subtitle)}</text>
  <g transform="translate(0, ${headerH})">
    ${linksMarkup}
    ${nodesMarkup}
  </g>
</svg>`;
}

export function buildStandaloneRunwaySvg(
  doc: CashflowDocument,
  themeId: ThemeId,
  options: { redacted?: boolean } = {}
): string {
  const redacted = Boolean(options.redacted);
  const tokens = THEMES[themeId].tokens;
  const scenario = getActiveScenario(doc);
  const sim = simulateRunway(doc, scenario);

  const width = 840;
  const height = 380;
  const padLeft = 78;
  const padRight = 32;
  const padTop = 76;
  const padBottom = 50;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const bg = tokens['--cf-bg'] ?? '#0f172a';
  const surface = tokens['--cf-surface'] ?? '#1e293b';
  const border = tokens['--cf-border'] ?? '#334155';
  const ink = tokens['--cf-ink'] ?? '#f8fafc';
  const muted = tokens['--cf-ink-muted'] ?? '#cbd5e1';
  const grid = tokens['--cf-chart-grid'] ?? 'rgba(148,163,184,0.2)';
  const baseStroke = tokens['--cf-chart-baseline'] ?? '#94a3b8';
  const scnStroke = tokens['--cf-chart-scenario'] ?? '#fb923c';
  const emStroke = tokens['--cf-chart-emergency'] ?? '#f59e0b';

  const burnDiv = Math.max(1, sim.baselineMonthlyExpensesCents);
  const toUnit = (c: number) => (redacted ? c / burnDiv : c);

  let minV = 0;
  let maxV = Math.max(toUnit(sim.emergencyTargetCents) * 1.15, toUnit(sim.startingCashCents) * 1.15, redacted ? 6 : 100_000);
  for (const p of [...sim.baseline.points, ...sim.active.points]) {
    const v = toUnit(p.balanceCents);
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  const span = Math.max(redacted ? 2 : 10_000, maxV - minV);
  const yMin = minV < 0 ? minV - span * 0.08 : 0;
  const yMax = maxV + span * 0.1;

  const xForM = (m: number) => padLeft + (m / Math.max(1, sim.horizonMonths)) * plotW;
  const yForV = (v: number) => padTop + plotH - ((v - yMin) / Math.max(1e-6, yMax - yMin)) * plotH;

  const pathFor = (pts: readonly { month: number; balanceCents: number }[]) =>
    pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${xForM(p.month).toFixed(1)} ${yForV(toUnit(p.balanceCents)).toFixed(1)}`).join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1]
    .map((t) => {
      const v = yMin + (yMax - yMin) * t;
      const y = yForV(v);
      const lbl = redacted ? `${v.toFixed(1)} mo` : formatCompactMoney(Math.round(v), doc.currency, doc.locale);
      return `<line x1="${padLeft}" y1="${y.toFixed(1)}" x2="${width - padRight}" y2="${y.toFixed(1)}" stroke="${grid}"/>
  <text x="${padLeft - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="${muted}" font-size="11">${escapeXml(lbl)}</text>`;
    })
    .join('\n  ');

  const emY = yForV(toUnit(sim.emergencyTargetCents));
  const emXml =
    sim.emergencyTargetCents > 0 && emY >= padTop && emY <= padTop + plotH
      ? `<line x1="${padLeft}" y1="${emY.toFixed(1)}" x2="${width - padRight}" y2="${emY.toFixed(1)}" stroke="${emStroke}" stroke-width="1.5" stroke-dasharray="6 4"/>
  <text x="${width - padRight - 4}" y="${Math.max(padTop + 12, emY - 5).toFixed(1)}" text-anchor="end" fill="${emStroke}" font-size="11" font-weight="600">Emergency Target</text>`
      : '';

  const subtitle = redacted
    ? `${scenario.name} (${sim.horizonMonths} mo) - Months of Baseline Burn`
    : `${scenario.name} (${sim.horizonMonths} mo) - End: ${formatMoney(sim.active.endBalanceCents, doc.currency, doc.locale)}`;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif">
  <rect width="${width}" height="${height}" fill="${bg}"/>
  <rect x="12" y="12" width="${width - 24}" height="${height - 24}" rx="14" fill="${surface}" stroke="${border}"/>
  <text x="28" y="38" fill="${ink}" font-size="16" font-weight="700">${escapeXml(doc.name)} - What-If Cash Runway</text>
  <text x="28" y="56" fill="${muted}" font-size="11.5">${escapeXml(subtitle)}</text>
  ${yTicks}
  ${emXml}
  <path d="${pathFor(sim.baseline.points)}" fill="none" stroke="${baseStroke}" stroke-width="2" stroke-dasharray="5 5"/>
  <path d="${pathFor(sim.active.points)}" fill="none" stroke="${scnStroke}" stroke-width="2.75" stroke-linecap="round"/>
  <text x="${padLeft}" y="${height - 20}" fill="${muted}" font-size="11">Now</text>
  <text x="${width - padRight}" y="${height - 20}" text-anchor="end" fill="${muted}" font-size="11">Month ${sim.horizonMonths}</text>
</svg>`;
}

export async function svgStringToPngBlob(svgString: string, scale = 2): Promise<Blob> {
  const widthMatch = svgString.match(/width="(\d+)"/);
  const heightMatch = svgString.match(/height="(\d+)"/);
  const w = widthMatch ? Number(widthMatch[1]) : 840;
  const h = heightMatch ? Number(heightMatch[1]) : 460;

  const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Failed to render SVG image for PNG export.'));
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, w, h);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) throw new Error('Failed to encode PNG.');
    return pngBlob;
  } finally {
    URL.revokeObjectURL(url);
  }
}
