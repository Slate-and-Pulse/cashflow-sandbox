import { useState } from 'preact/hooks';
import {
  FREE_MAX_SCENARIOS,
  type Scenario,
} from '../../core/schema';

export interface ScenarioCompareBarProps {
  scenarios: readonly Scenario[];
  activeScenarioId: string;
  isPro: boolean;
  onSelectScenario: (id: string) => void;
  onDuplicateScenario: () => void;
  onRenameScenario: (id: string, name: string) => void;
  onDeleteScenario: (id: string) => void;
  onOpenLimit: () => void;
}

export function ScenarioCompareBar({
  scenarios,
  activeScenarioId,
  isPro,
  onSelectScenario,
  onDuplicateScenario,
  onRenameScenario,
  onDeleteScenario,
  onOpenLimit,
}: ScenarioCompareBarProps) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const atFreeCap = !isPro && scenarios.length >= FREE_MAX_SCENARIOS;

  const commitRename = () => {
    if (renamingId && draftName.trim()) {
      onRenameScenario(renamingId, draftName.trim());
    }
    setRenamingId(null);
  };

  return (
    <div class="cf-scenario-bar" data-testid="scenario-compare-bar">
      <div class="cf-scenario-pills" role="tablist" aria-label="What-If scenarios">
        {scenarios.map((scn) => {
          const isActive = scn.id === activeScenarioId;
          if (renamingId === scn.id) {
            return (
              <input
                key={scn.id}
                type="text"
                class="cf-input cf-input--inline-rename"
                aria-label="Rename scenario"
                value={draftName}
                autoFocus
                onBlur={commitRename}
                onKeyDown={(e) => {
                  if (e.isComposing || e.keyCode === 229) return;
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitRename();
                  } else if (e.key === 'Escape') {
                    setRenamingId(null);
                  }
                }}
                onInput={(e) => setDraftName((e.currentTarget as HTMLInputElement).value)}
              />
            );
          }

          return (
            <div key={scn.id} class="cf-scenario-pill-wrap">
              <button
                type="button"
                role="tab"
                aria-selected={isActive}
                class={`cf-scenario-pill${isActive ? ' cf-scenario-pill--active' : ''}`}
                data-testid={`scenario-tab-${scn.id}`}
                onClick={() => onSelectScenario(scn.id)}
                onDblClick={() => {
                  setRenamingId(scn.id);
                  setDraftName(scn.name);
                }}
              >
                {scn.name}
              </button>
              {isActive && (
                <button
                  type="button"
                  class="cf-icon-btn cf-icon-btn--sm"
                  aria-label={`Rename ${scn.name}`}
                  title="Rename scenario"
                  onClick={() => {
                    setRenamingId(scn.id);
                    setDraftName(scn.name);
                  }}
                >
                  ✎
                </button>
              )}
              {isActive && scenarios.length > 1 && (
                <button
                  type="button"
                  class="cf-icon-btn cf-icon-btn--sm cf-icon-btn--danger"
                  aria-label={`Delete ${scn.name}`}
                  title="Delete scenario"
                  onClick={() => onDeleteScenario(scn.id)}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          class="cf-btn cf-btn--secondary cf-btn--xs"
          data-testid="add-scenario-btn"
          onClick={() => {
            if (atFreeCap) {
              onOpenLimit();
            } else {
              onDuplicateScenario();
            }
          }}
        >
          + Compare Scenario
          {!isPro && (
            <span class="cf-cap-pill cf-num">
              {scenarios.length}/{FREE_MAX_SCENARIOS}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
