import { type LimitReason } from '../AppShell';
import { ModalDialog } from '../components/ModalDialog';

export interface LimitDialogProps {
  open: boolean;
  reason: LimitReason;
  onUnlockPro: () => void;
  onClose: () => void;
}

const COPY: Record<LimitReason, { title: string; body: string; tip: string }> = {
  events: {
    title: 'Free Plan Includes 2 Life Events',
    body: 'You have 2 Life Events on this timeline. You can edit or replace an existing event anytime on the Free plan, or unlock unlimited Life Events with Pro.',
    tip: 'Tip: Toggle or edit an existing Life Event chip in the right panel to test another shock for free.',
  },
  scenarios: {
    title: 'Compare Multiple Scenarios Side-by-Side',
    body: 'Free includes Baseline vs. 1 active What-If scenario. Pro unlocks unlimited named scenarios overlaid together on the Runway chart.',
    tip: 'Tip: You can still adjust sliders and rename your active scenario anytime.',
  },
  horizon: {
    title: 'Extend Runway Up to 10 Years',
    body: 'The Free plan models up to a 3-year (36-month) runway. Pro unlocks 5-year and 10-year (120-month) projections.',
    tip: 'Tip: Keep the horizon within 36 months on the Free plan.',
  },
  'lump-sum': {
    title: 'Simulate Lump-Sum Bill Hits',
    body: 'Quarterly and annual bills are smoothly averaged monthly on Free. Pro adds renewal-month lump-sum simulation to uncover seasonal cash dips.',
    tip: 'Tip: Set renewal months in the Numbers editor so your workspace is ready.',
  },
  csv: {
    title: 'Import Unlimited Bank CSV Rows',
    body: 'Free previews and applies the first 25 rows of any local CSV file. Pro parses unlimited statements and saves your custom keyword rules.',
    tip: 'Tip: You can still merge or replace buckets using the 25-row Free preview.',
  },
  vault: {
    title: 'Password-Encrypted .cashflow.enc Vaults',
    body: 'Free supports plain .cashflow JSON backup & restore. Pro adds client-side AES-256-GCM password encryption for cloud-drive or USB archival.',
    tip: 'Tip: Use Download .cashflow above for an immediate plain JSON backup.',
  },
  snapshot: {
    title: 'Clean & Redacted Interactive HTML Snapshots',
    body: 'Free lets you export a watermarked Interactive HTML Snapshot preview. Pro removes the watermark and unlocks Percentages-Only redacted exports.',
    tip: 'Tip: Try the Free Watermarked Preview in the Export dialog first.',
  },
};

export function LimitDialog({ open, reason, onUnlockPro, onClose }: LimitDialogProps) {
  const info = COPY[reason];
  return (
    <ModalDialog
      open={open}
      size="sm"
      title={info.title}
      onClose={onClose}
      testId="limit-dialog"
      footer={
        <>
          <button type="button" class="cf-btn cf-btn--secondary" onClick={onClose}>
            Keep Using Free
          </button>
          <button
            type="button"
            class="cf-btn cf-btn--primary"
            data-testid="limit-unlock-pro-btn"
            onClick={() => {
              onClose();
              onUnlockPro();
            }}
          >
            Unlock Pro ($29 Once)
          </button>
        </>
      }
    >
      <p class="cf-muted-note">{info.body}</p>
      <p class="cf-micro-note">{info.tip}</p>
    </ModalDialog>
  );
}
