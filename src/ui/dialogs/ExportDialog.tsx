import { useState } from 'preact/hooks';
import { type CashflowDocument } from '../../core/schema';
import { type ThemeId } from '../../core/themes';
import {
  buildStandaloneRunwaySvg,
  buildStandaloneSankeySvg,
  svgStringToPngBlob,
} from '../../export/chartExport';
import {
  buildSingleFileHtmlSnapshot,
  loadSameOriginSnapshotAssets,
} from '../../export/htmlSnapshot';
import { ModalDialog } from '../components/ModalDialog';

export interface ExportDialogProps {
  open: boolean;
  doc: CashflowDocument;
  theme: ThemeId;
  isPro: boolean;
  onOpenLimit: () => void;
  onClose: () => void;
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 36) || 'cashflow'
  );
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ExportDialog({
  open,
  doc,
  theme,
  isPro,
  onOpenLimit,
  onClose,
}: ExportDialogProps) {
  const [redacted, setRedacted] = useState(false);
  const [chartTarget, setChartTarget] = useState<'sankey' | 'runway'>('sankey');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const handleToggleRedacted = (checked: boolean) => {
    if (!isPro && checked) {
      onOpenLimit();
      return;
    }
    setRedacted(checked);
  };

  const handleExportHtmlSnapshot = async () => {
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const assets = await loadSameOriginSnapshotAssets();
      const useRedacted = isPro && redacted;
      const html = buildSingleFileHtmlSnapshot(doc, {
        theme,
        redacted: useRedacted,
        watermark: !isPro,
        snapshotScript: assets.script,
        snapshotCss: assets.css,
      });
      const suffix = useRedacted ? '-percentages' : isPro ? '-snapshot' : '-preview';
      downloadBlob(
        new Blob([html], { type: 'text/html;charset=utf-8' }),
        `${slugify(doc.name)}${suffix}.html`
      );
      setStatus(
        useRedacted
          ? 'Downloaded Percentages-Only Interactive HTML Snapshot (zero raw dollar amounts inside).'
          : isPro
            ? 'Downloaded clean Single-File Interactive HTML Snapshot.'
            : 'Downloaded Free Watermarked Preview HTML Snapshot.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build HTML snapshot.');
    } finally {
      setBusy(false);
    }
  };

  const buildSelectedSvg = () => {
    const useRedacted = isPro && redacted;
    return chartTarget === 'sankey'
      ? buildStandaloneSankeySvg(doc, theme, { redacted: useRedacted })
      : buildStandaloneRunwaySvg(doc, theme, { redacted: useRedacted });
  };

  const handleExportSvg = () => {
    setError(null);
    const svg = buildSelectedSvg();
    downloadBlob(
      new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
      `${slugify(doc.name)}-${chartTarget}.svg`
    );
    setStatus(`Downloaded standalone ${chartTarget.toUpperCase()} SVG.`);
  };

  const handleExportPng = async () => {
    setError(null);
    setBusy(true);
    try {
      const svg = buildSelectedSvg();
      const pngBlob = await svgStringToPngBlob(svg, 2);
      downloadBlob(pngBlob, `${slugify(doc.name)}-${chartTarget}-2x.png`);
      setStatus(`Downloaded high-DPI (2x) ${chartTarget.toUpperCase()} PNG.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      title="Export Snapshot & Charts"
      subtitle="100% offline exports with zero external requests or tracking."
      onClose={onClose}
      error={error}
      testId="export-dialog"
      footer={
        <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
          Close
        </button>
      }
    >
      {/* Privacy Redaction Toggle */}
      <label class="cf-toggle-row" data-testid="export-redacted-toggle">
        <input
          type="checkbox"
          checked={isPro && redacted}
          onChange={(e) => handleToggleRedacted((e.currentTarget as HTMLInputElement).checked)}
        />
        <span>
          <strong>Percentages-Only Privacy Mode</strong> (strips all raw dollar amounts before export)
          {!isPro && <span class="cf-cap-pill">Pro</span>}
        </span>
      </label>

      {/* Flagship Single-File Interactive HTML Money Snapshot */}
      <section class="cf-vault-box">
        <div class="cf-card__header" style={{ marginBottom: '4px' }}>
          <div>
            <h3 class="cf-subheading">Single-File Interactive HTML Money Snapshot</h3>
            <p class="cf-card__sub">
              One self-contained .html file with live Sankey, Runway, and What-If sliders. Share via
              AirDrop, Signal, or USB - opens in any browser with zero network access.
            </p>
          </div>
        </div>
        <div class="cf-chip-row">
          <button
            type="button"
            class="cf-btn cf-btn--primary"
            disabled={busy}
            data-testid="export-html-snapshot-btn"
            onClick={() => void handleExportHtmlSnapshot()}
          >
            {busy
              ? 'Building Snapshot...'
              : isPro
                ? redacted
                  ? 'Download Percentages-Only .html'
                  : 'Download Interactive .html Snapshot'
                : 'Download Free Preview .html (Watermarked)'}
          </button>
          {!isPro && (
            <button
              type="button"
              class="cf-btn cf-btn--ghost cf-btn--sm"
              onClick={onOpenLimit}
            >
              Remove Watermark (Pro)
            </button>
          )}
        </div>
      </section>

      {/* Standalone Chart Image Exports */}
      <section class="cf-vault-box">
        <h3 class="cf-subheading">Standalone Chart Image (PNG &amp; SVG)</h3>
        <div class="cf-seg-group" role="group" aria-label="Chart to export">
          <button
            type="button"
            class={`cf-seg-btn${chartTarget === 'sankey' ? ' cf-seg-btn--active' : ''}`}
            onClick={() => setChartTarget('sankey')}
          >
            Sankey Cashflow
          </button>
          <button
            type="button"
            class={`cf-seg-btn${chartTarget === 'runway' ? ' cf-seg-btn--active' : ''}`}
            onClick={() => setChartTarget('runway')}
          >
            Cash Runway
          </button>
        </div>

        <div class="cf-chip-row">
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            disabled={busy}
            data-testid="export-png-btn"
            onClick={() => void handleExportPng()}
          >
            Download PNG (2x)
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--secondary cf-btn--sm"
            data-testid="export-svg-btn"
            onClick={handleExportSvg}
          >
            Download SVG
          </button>
        </div>
      </section>

      {status && (
        <p class="cf-status-ok" data-testid="export-status-msg">
          {status}
        </p>
      )}
    </ModalDialog>
  );
}
