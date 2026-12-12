import { useMemo, useState } from 'preact/hooks';
import { type CurrencyCode, formatMoney } from '../core/currencies';
import {
  type SankeyLayout,
  type SankeyNode,
} from '../core/moneyMath';

export interface SankeyChartProps {
  layout: SankeyLayout;
  currency: CurrencyCode;
  locale: string;
  redacted?: boolean;
  onSelectBucket?: (bucketId: string) => void;
  onSelectIncome?: (incomeId: string) => void;
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, Math.max(1, maxChars - 1)).trimEnd()}...`;
}

export function SankeyChart({
  layout,
  currency,
  locale,
  redacted = false,
  onSelectBucket,
  onSelectIncome,
}: SankeyChartProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [mobileMode, setMobileMode] = useState<'list' | 'diagram'>('list');

  const activeNode: SankeyNode | null = useMemo(() => {
    if (!hoveredId) return null;
    return layout.nodes.find((n) => n.id === hoveredId) ?? null;
  }, [hoveredId, layout.nodes]);

  const leftNodes = useMemo(
    () => layout.nodes.filter((n) => n.column === 0),
    [layout.nodes]
  );
  const rightNodes = useMemo(
    () => layout.nodes.filter((n) => n.column === 2),
    [layout.nodes]
  );

  // Deterministic vertical collision-avoidance for 2-line SVG labels
  const labelYById = useMemo(() => {
    const map = new Map<string, number>();
    const minSpacing = 28;
    for (const col of [0, 2] as const) {
      const colNodes = layout.nodes
        .filter((n) => n.column === col)
        .sort((a, b) => a.y - b.y);
      let prevY = -Infinity;
      for (const n of colNodes) {
        const ideal = n.y + n.height / 2;
        const placed = Math.max(ideal, prevY + minSpacing);
        map.set(n.id, placed);
        prevY = placed;
      }
    }
    return map;
  }, [layout.nodes]);

  if (layout.isEmpty) {
    return (
      <div class="cf-chart-empty" data-testid="sankey-empty">
        <p class="cf-chart-empty__title">Add an income stream or spending bucket to see your cashflow</p>
        <p class="cf-chart-empty__hint">
          Open Your Numbers or pick a starter preset from the menu to explore live flows.
        </p>
      </div>
    );
  }

  const formatVal = (cents: number, sharePct: number): string => {
    if (redacted) return `${sharePct.toFixed(1)}%`;
    return formatMoney(cents, currency, locale);
  };

  const formatAnnual = (cents: number, sharePct: number): string => {
    if (redacted) return `${sharePct.toFixed(1)}% of monthly inflow`;
    return `${formatMoney(cents * 12, currency, locale)} / yr`;
  };

  const isHighlightedLink = (sourceId: string, targetId: string): boolean => {
    if (!hoveredId) return true;
    return hoveredId === sourceId || hoveredId === targetId || hoveredId === 'hub_net';
  };

  const handleNodeClick = (node: SankeyNode) => {
    if (node.bucketId && onSelectBucket) {
      onSelectBucket(node.bucketId);
    } else if (node.incomeId && onSelectIncome) {
      onSelectIncome(node.incomeId);
    }
  };

  const ariaLabel = redacted
    ? `Monthly cashflow flow diagram in percentages-only mode with ${layout.nodes.length} items.`
    : `Monthly cashflow flow diagram showing ${formatMoney(layout.summary.totalIncomeCents, currency, locale)} net inflow and ${
        layout.summary.deficitCents > 0
          ? `${formatMoney(layout.summary.deficitCents, currency, locale)} deficit`
          : `${formatMoney(layout.summary.unallocatedSurplusCents, currency, locale)} leftover`
      }.`;

  return (
    <div class="cf-sankey-wrap" data-testid="sankey-chart">
      {/* Mobile-only compact mode switcher so phone users get crisp readable bars by default */}
      <div class="cf-mobile-flow-switch">
        <div class="cf-seg-group" role="group" aria-label="Mobile flow display">
          <button
            type="button"
            class={`cf-seg-btn${mobileMode === 'list' ? ' cf-seg-btn--active' : ''}`}
            onClick={() => setMobileMode('list')}
          >
            Breakdown
          </button>
          <button
            type="button"
            class={`cf-seg-btn${mobileMode === 'diagram' ? ' cf-seg-btn--active' : ''}`}
            onClick={() => setMobileMode('diagram')}
          >
            Diagram
          </button>
        </div>
      </div>

      {/* Mobile crisp readable breakdown (<640px when in 'list' mode) */}
      <div
        class={`cf-mobile-sankey${mobileMode === 'diagram' ? ' cf-mobile-sankey--hidden' : ''}`}
        data-testid="mobile-flow-breakdown"
      >
        <div class="cf-mobile-flow-group">
          <span class="cf-popover__label">Money Coming In</span>
          {leftNodes.map((node) => {
            const widthPct = Math.max(4, Math.min(100, (node.valueCents / Math.max(1, layout.totalFlowCents)) * 100));
            const selected = hoveredId === node.id;
            const editable = Boolean(node.incomeId && onSelectIncome);
            return (
              <div
                key={node.id}
                class={`cf-mobile-flow-row${selected ? ' cf-mobile-flow-row--active' : ''}`}
                onClick={() => setHoveredId(selected ? null : node.id)}
              >
                <div class="cf-mobile-flow-row__top">
                  <span class="cf-mobile-flow-row__name">
                    <span class="cf-chart-readout__dot" style={{ background: node.colorVar }} />
                    {node.label}
                  </span>
                  <span class="cf-mobile-flow-row__val cf-num">
                    {formatVal(node.valueCents, node.shareOfIncomePct)}
                    {!redacted && <small> ({node.shareOfIncomePct.toFixed(0)}%)</small>}
                  </span>
                </div>
                <div class="cf-mobile-flow-bar">
                  <div
                    class="cf-mobile-flow-bar__fill"
                    style={{ width: `${widthPct.toFixed(1)}%`, background: node.colorVar }}
                  />
                </div>
                {selected && (
                  <div class="cf-mobile-flow-row__detail">
                    <span class="cf-num">{formatAnnual(node.valueCents, node.shareOfIncomePct)}</span>
                    {editable && (
                      <button
                        type="button"
                        class="cf-btn cf-btn--secondary cf-btn--xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNodeClick(node);
                        }}
                      >
                        Edit
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div class="cf-mobile-flow-group">
          <span class="cf-popover__label">Where It Goes</span>
          {rightNodes.map((node) => {
            const widthPct = Math.max(4, Math.min(100, (node.valueCents / Math.max(1, layout.totalFlowCents)) * 100));
            const selected = hoveredId === node.id;
            const editable = Boolean(node.bucketId && onSelectBucket);
            return (
              <div
                key={node.id}
                class={`cf-mobile-flow-row${selected ? ' cf-mobile-flow-row--active' : ''}`}
                onClick={() => setHoveredId(selected ? null : node.id)}
              >
                <div class="cf-mobile-flow-row__top">
                  <span class="cf-mobile-flow-row__name">
                    <span class="cf-chart-readout__dot" style={{ background: node.colorVar }} />
                    {node.label}
                  </span>
                  <span class="cf-mobile-flow-row__val cf-num">
                    {formatVal(node.valueCents, node.shareOfIncomePct)}
                    {!redacted && <small> ({node.shareOfIncomePct.toFixed(0)}%)</small>}
                  </span>
                </div>
                <div class="cf-mobile-flow-bar">
                  <div
                    class="cf-mobile-flow-bar__fill"
                    style={{ width: `${widthPct.toFixed(1)}%`, background: node.colorVar }}
                  />
                </div>
                {selected && (
                  <div class="cf-mobile-flow-row__detail">
                    <span class="cf-num">{formatAnnual(node.valueCents, node.shareOfIncomePct)}</span>
                    {editable && (
                      <button
                        type="button"
                        class="cf-btn cf-btn--secondary cf-btn--xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNodeClick(node);
                        }}
                      >
                        Edit
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Desktop / Tablet SVG Sankey (also toggleable on mobile) */}
      <div class={`cf-sankey-svg-shell${mobileMode === 'list' ? ' cf-sankey-svg-shell--mobile-hidden' : ''}`}>
        <svg
          class="cf-sankey-svg"
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label={ariaLabel}
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Ribbons */}
          <g>
            {layout.links.map((link) => {
              const active = isHighlightedLink(link.sourceId, link.targetId);
              const focusNodeId = link.sourceId === 'hub_net' ? link.targetId : link.sourceId;
              return (
                <path
                  key={link.id}
                  d={link.pathD}
                  fill={link.colorVar}
                  fill-opacity={hoveredId ? (active ? 0.68 : 0.14) : 0.42}
                  class="cf-sankey-link"
                  onMouseEnter={() => setHoveredId(focusNodeId)}
                  onMouseLeave={() => setHoveredId(null)}
                />
              );
            })}
          </g>

          {/* Nodes & Labels */}
          <g>
            {layout.nodes.map((node) => {
              const isActive =
                !hoveredId || hoveredId === node.id || hoveredId === 'hub_net';
              const clickable = Boolean(
                (node.bucketId && onSelectBucket) || (node.incomeId && onSelectIncome)
              );
              const midY = labelYById.get(node.id) ?? node.y + node.height / 2;

              const valueText = redacted
                ? `${node.shareOfIncomePct.toFixed(1)}%`
                : `${formatMoney(node.valueCents, currency, locale)} (${node.shareOfIncomePct.toFixed(0)}%)`;

              return (
                <g
                  key={node.id}
                  class={`cf-sankey-node${clickable ? ' cf-sankey-node--clickable' : ''}`}
                  opacity={isActive ? 1 : 0.35}
                  onMouseEnter={() => setHoveredId(node.id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => handleNodeClick(node)}
                >
                  <rect
                    x={node.x}
                    y={node.y}
                    width={node.width}
                    height={node.height}
                    rx="4"
                    fill={node.colorVar}
                  />

                  {node.column === 0 && (
                    <g>
                      <text
                        x={node.x - 10}
                        y={midY - 2}
                        text-anchor="end"
                        class="cf-svg-label"
                      >
                        {truncateLabel(node.label, 24)}
                      </text>
                      <text
                        x={node.x - 10}
                        y={midY + 12}
                        text-anchor="end"
                        class="cf-svg-value cf-num"
                      >
                        {valueText}
                      </text>
                    </g>
                  )}

                  {node.column === 1 && (
                    <g>
                      <text
                        x={node.x + node.width / 2}
                        y={Math.max(14, node.y - 10)}
                        text-anchor="middle"
                        class="cf-svg-hub-label"
                      >
                        {node.label}: {formatVal(node.valueCents, node.shareOfIncomePct)}
                      </text>
                    </g>
                  )}

                  {node.column === 2 && (
                    <g>
                      <text
                        x={node.x + node.width + 10}
                        y={midY - 2}
                        text-anchor="start"
                        class="cf-svg-label"
                      >
                        {truncateLabel(node.label, 27)}
                      </text>
                      <text
                        x={node.x + node.width + 10}
                        y={midY + 12}
                        text-anchor="start"
                        class="cf-svg-value cf-num"
                      >
                        {valueText}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        </svg>

        {/* Calm status / hover readout footer */}
        <div class="cf-chart-readout" aria-live="polite">
          {activeNode ? (
            <>
              <span class="cf-chart-readout__dot" style={{ background: activeNode.colorVar }} />
              <strong>{activeNode.label}</strong>
              <span class="cf-num">{formatVal(activeNode.valueCents, activeNode.shareOfIncomePct)}/mo</span>
              <span class="cf-chart-readout__sep">·</span>
              <span class="cf-num">{formatAnnual(activeNode.valueCents, activeNode.shareOfIncomePct)}</span>
              {!redacted && (
                <>
                  <span class="cf-chart-readout__sep">·</span>
                  <span class="cf-num">{activeNode.shareOfIncomePct.toFixed(1)}% of inflow</span>
                </>
              )}
            </>
          ) : (
            <span class="cf-chart-readout__hint">
              Hover any stream to inspect monthly, yearly, and share.
              {onSelectBucket ? ' Click any bucket to edit.' : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
