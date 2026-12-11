export type ThemeId = 'midnight-slate' | 'paper-light' | 'high-contrast';

export interface ThemeSpec {
  id: ThemeId;
  label: string;
  colorScheme: 'dark' | 'light';
  themeColor: string;
  tokens: Record<string, string>;
}

export const THEME_IDS: readonly ThemeId[] = [
  'midnight-slate',
  'paper-light',
  'high-contrast',
] as const;

export const THEMES: Record<ThemeId, ThemeSpec> = {
  'midnight-slate': {
    id: 'midnight-slate',
    label: 'Midnight Slate',
    colorScheme: 'dark',
    themeColor: '#0f172a',
    tokens: {
      '--cf-bg': '#0f172a',
      '--cf-surface': '#1e293b',
      '--cf-surface-elevated': '#253349',
      '--cf-surface-subtle': '#162033',
      '--cf-border': '#334155',
      '--cf-border-strong': '#475569',
      '--cf-ink': '#f8fafc',
      '--cf-ink-muted': '#cbd5e1',
      '--cf-ink-faint': '#94a3b8',
      '--cf-accent': '#fb923c',
      '--cf-accent-strong': '#ea580c',
      '--cf-accent-soft': 'rgba(251, 146, 60, 0.16)',
      '--cf-accent-contrast': '#0f172a',
      '--cf-surplus': '#10b981',
      '--cf-surplus-soft': 'rgba(16, 185, 129, 0.16)',
      '--cf-surplus-contrast': '#052e16',
      '--cf-warn': '#f59e0b',
      '--cf-warn-soft': 'rgba(245, 158, 11, 0.16)',
      '--cf-warn-contrast': '#1c1917',
      '--cf-danger': '#f43f5e',
      '--cf-danger-soft': 'rgba(244, 63, 94, 0.18)',
      '--cf-danger-contrast': '#ffffff',
      '--cf-flow-income': '#60a5fa',
      '--cf-flow-hub': '#cbd5e1',
      '--cf-flow-essentials': '#818cf8',
      '--cf-flow-living': '#2dd4bf',
      '--cf-flow-debt': '#c084fc',
      '--cf-flow-savings': '#10b981',
      '--cf-flow-fun': '#38bdf8',
      '--cf-flow-surplus': '#34d399',
      '--cf-flow-deficit': '#f43f5e',
      '--cf-chart-grid': 'rgba(148, 163, 184, 0.18)',
      '--cf-chart-baseline': '#94a3b8',
      '--cf-chart-scenario': '#fb923c',
      '--cf-chart-emergency': '#f59e0b',
      '--cf-focus-ring': '#fb923c',
      '--cf-backdrop': 'rgba(2, 6, 23, 0.72)',
      '--cf-shadow': '0 10px 30px rgba(2, 6, 23, 0.45)',
    },
  },
  'paper-light': {
    id: 'paper-light',
    label: 'Paper Light',
    colorScheme: 'light',
    themeColor: '#f8fafc',
    tokens: {
      '--cf-bg': '#f8fafc',
      '--cf-surface': '#ffffff',
      '--cf-surface-elevated': '#ffffff',
      '--cf-surface-subtle': '#f1f5f9',
      '--cf-border': '#cbd5e1',
      '--cf-border-strong': '#94a3b8',
      '--cf-ink': '#0f172a',
      '--cf-ink-muted': '#334155',
      '--cf-ink-faint': '#64748b',
      '--cf-accent': '#ea580c',
      '--cf-accent-strong': '#c2410c',
      '--cf-accent-soft': 'rgba(234, 88, 12, 0.12)',
      '--cf-accent-contrast': '#ffffff',
      '--cf-surplus': '#059669',
      '--cf-surplus-soft': 'rgba(5, 150, 105, 0.12)',
      '--cf-surplus-contrast': '#ffffff',
      '--cf-warn': '#d97706',
      '--cf-warn-soft': 'rgba(217, 119, 6, 0.14)',
      '--cf-warn-contrast': '#ffffff',
      '--cf-danger': '#e11d48',
      '--cf-danger-soft': 'rgba(225, 29, 72, 0.12)',
      '--cf-danger-contrast': '#ffffff',
      '--cf-flow-income': '#2563eb',
      '--cf-flow-hub': '#334155',
      '--cf-flow-essentials': '#4f46e5',
      '--cf-flow-living': '#0d9488',
      '--cf-flow-debt': '#9333ea',
      '--cf-flow-savings': '#059669',
      '--cf-flow-fun': '#0284c7',
      '--cf-flow-surplus': '#10b981',
      '--cf-flow-deficit': '#e11d48',
      '--cf-chart-grid': 'rgba(15, 23, 42, 0.10)',
      '--cf-chart-baseline': '#475569',
      '--cf-chart-scenario': '#ea580c',
      '--cf-chart-emergency': '#d97706',
      '--cf-focus-ring': '#ea580c',
      '--cf-backdrop': 'rgba(15, 23, 42, 0.48)',
      '--cf-shadow': '0 10px 30px rgba(15, 23, 42, 0.10)',
    },
  },
  'high-contrast': {
    id: 'high-contrast',
    label: 'High Contrast',
    colorScheme: 'dark',
    themeColor: '#000000',
    tokens: {
      '--cf-bg': '#000000',
      '--cf-surface': '#0a0a0a',
      '--cf-surface-elevated': '#141414',
      '--cf-surface-subtle': '#111111',
      '--cf-border': '#ffffff',
      '--cf-border-strong': '#ffffff',
      '--cf-ink': '#ffffff',
      '--cf-ink-muted': '#f1f5f9',
      '--cf-ink-faint': '#d4d4d8',
      '--cf-accent': '#ff9f1c',
      '--cf-accent-strong': '#ffb703',
      '--cf-accent-soft': 'rgba(255, 159, 28, 0.24)',
      '--cf-accent-contrast': '#000000',
      '--cf-surplus': '#22c55e',
      '--cf-surplus-soft': 'rgba(34, 197, 94, 0.24)',
      '--cf-surplus-contrast': '#000000',
      '--cf-warn': '#fde047',
      '--cf-warn-soft': 'rgba(253, 224, 71, 0.24)',
      '--cf-warn-contrast': '#000000',
      '--cf-danger': '#ff4d6d',
      '--cf-danger-soft': 'rgba(255, 77, 109, 0.26)',
      '--cf-danger-contrast': '#000000',
      '--cf-flow-income': '#60a5fa',
      '--cf-flow-hub': '#ffffff',
      '--cf-flow-essentials': '#a5b4fc',
      '--cf-flow-living': '#5eead4',
      '--cf-flow-debt': '#e879f9',
      '--cf-flow-savings': '#4ade80',
      '--cf-flow-fun': '#7dd3fc',
      '--cf-flow-surplus': '#4ade80',
      '--cf-flow-deficit': '#ff4d6d',
      '--cf-chart-grid': 'rgba(255, 255, 255, 0.28)',
      '--cf-chart-baseline': '#e2e8f0',
      '--cf-chart-scenario': '#ff9f1c',
      '--cf-chart-emergency': '#fde047',
      '--cf-focus-ring': '#fde047',
      '--cf-backdrop': 'rgba(0, 0, 0, 0.85)',
      '--cf-shadow': '0 0 0 2px #ffffff',
    },
  },
};

export function isThemeId(value: unknown): value is ThemeId {
  return value === 'midnight-slate' || value === 'paper-light' || value === 'high-contrast';
}

export function getThemeSpec(id: ThemeId): ThemeSpec {
  return THEMES[id];
}

export function buildThemeCssRules(): string {
  return THEME_IDS.map((id) => {
    const spec = THEMES[id];
    const vars = Object.entries(spec.tokens)
      .map(([k, v]) => `  ${k}: ${v};`)
      .join('\n');
    return `:root[data-theme="${id}"] {\n  color-scheme: ${spec.colorScheme};\n${vars}\n}`;
  }).join('\n\n');
}

export function applyThemeToDocument(id: ThemeId, doc: Document = document): void {
  const spec = THEMES[id];
  const root = doc.documentElement;
  root.setAttribute('data-theme', id);
  root.style.colorScheme = spec.colorScheme;
  for (const [key, val] of Object.entries(spec.tokens)) {
    root.style.setProperty(key, val);
  }
  const meta = doc.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', spec.themeColor);
  }
}
