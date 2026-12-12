import { FREE_MAX_CSV_ROWS } from '../../core/schema';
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
    body: 'You have 2 Life Events on this timeline. You can edit or toggle an existing event anytime for free, or unlock unlimited Life Events with Pro.',
    tip: 'Tip: Edit or switch off an existing Life Event in the right panel to test another scenario for free.',
  },
  scenarios: {
    title: 'Compare Multiple Plans Side by Side',
    body: 'Free includes your Current Plan vs. 1 active What-If scenario. Pro lets you compare unlimited named scenarios together on the same runway chart.',
    tip: 'Tip: You can still rename your active scenario and adjust every slider freely.',
  },
  horizon: {
    title: 'Look Ahead Up to 10 Years',
    body: 'The Free plan projects up to 3 years (36 months). Pro unlocks 5-year and 10-year (120-month) timelines.',
    tip: 'Tip: Keep the timeline within 36 months on the Free plan.',
  },
  'lump-sum': {
    title: 'See Real Renewal-Month Bill Dips',
    body: 'Yearly and quarterly bills are smoothed monthly on Free. Pro models the actual renewal months so you can spot seasonal cash dips ahead of time.',
    tip: 'Tip: You can already set renewal months in Your Numbers so your plan is ready.',
  },
  csv: {
    title: 'Import Full-Year Bank Statements',
    body: `Free previews and applies the first ${FREE_MAX_CSV_ROWS} rows of any CSV file. Pro imports unlimited statements and saves your custom merchant rules.`,
    tip: `Tip: You can still apply the ${FREE_MAX_CSV_ROWS}-row preview right now.`,
  },
  vault: {
    title: 'Password-Locked Backup Vaults',
    body: 'Free includes standard portable .cashflow backups. Pro adds password-locked .cashflow.enc files you can safely store on a cloud drive or USB.',
    tip: 'Tip: Use Download .cashflow above for an immediate local backup.',
  },
  snapshot: {
    title: 'Clean & Percentages-Only Shareable Snapshots',
    body: 'Free lets you export an interactive preview snapshot. Pro removes the preview banner and unlocks Percentages-Only mode so you can share your ratios without real amounts.',
    tip: 'Tip: Try the Free Preview download in the Export dialog anytime.',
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
            See Pro ($19 Once)
          </button>
        </>
      }
    >
      <p class="cf-muted-note">{info.body}</p>
      <p class="cf-micro-note">{info.tip}</p>
    </ModalDialog>
  );
}
