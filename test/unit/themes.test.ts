import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildThemeCssRules,
  isThemeId,
  THEME_IDS,
  THEMES,
} from '../../src/core/themes';

test('All 3 themes share 100% identical CSS custom property keys including contrast tokens', () => {
  assert.deepEqual([...THEME_IDS], ['midnight-slate', 'paper-light', 'high-contrast']);
  const baseKeys = Object.keys(THEMES['midnight-slate'].tokens).sort();

  for (const id of THEME_IDS) {
    assert.equal(isThemeId(id), true);
    const keys = Object.keys(THEMES[id].tokens).sort();
    assert.deepEqual(keys, baseKeys);
    assert.ok(THEMES[id].tokens['--cf-accent-contrast']);
    assert.ok(THEMES[id].tokens['--cf-surplus-contrast']);
    assert.ok(THEMES[id].tokens['--cf-warn-contrast']);
    assert.ok(THEMES[id].tokens['--cf-danger-contrast']);
  }

  assert.equal(isThemeId('unknown-theme'), false);
  const css = buildThemeCssRules();
  assert.ok(css.includes(':root[data-theme="midnight-slate"]'));
  assert.ok(css.includes(':root[data-theme="paper-light"]'));
  assert.ok(css.includes(':root[data-theme="high-contrast"]'));
});
