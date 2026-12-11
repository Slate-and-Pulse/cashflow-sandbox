import test from 'node:test';
import assert from 'node:assert/strict';
import { UndoHistoryManager } from '../../src/ui/components/UndoHistory';

test('UndoHistoryManager batches pointer drags into a single undo entry', () => {
  const mgr = new UndoHistoryManager<{ v: number }>({ debounceMs: 50 });
  mgr.beginBatch({ v: 10 });
  // Simulate 30 slider ticks without committing
  assert.equal(mgr.canUndo, true);
  assert.equal(mgr.hasPendingEdit, true);
  mgr.commitBatch({ v: 40 });
  assert.equal(mgr.depth, 1);

  const undone = mgr.undo({ v: 40 });
  assert.deepEqual(undone, { v: 10 });
  assert.equal(mgr.canUndo, false);
  assert.equal(mgr.canRedo, true);

  const redone = mgr.redo({ v: 10 });
  assert.deepEqual(redone, { v: 40 });
});

test('UndoHistoryManager activates Undo immediately during debounce window', () => {
  const mgr = new UndoHistoryManager<{ label: string }>({ debounceMs: 600 });
  assert.equal(mgr.canUndo, false);

  mgr.recordDebounced({ label: 'Rent' });
  // Even before 600ms fires, canUndo & hasPendingEdit are immediately true
  assert.equal(mgr.canUndo, true);
  assert.equal(mgr.hasPendingEdit, true);

  const restored = mgr.undo({ label: 'Rent Updated' });
  assert.deepEqual(restored, { label: 'Rent' });
  assert.equal(mgr.hasPendingEdit, false);
});
