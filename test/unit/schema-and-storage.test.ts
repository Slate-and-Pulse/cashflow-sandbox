import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createPresetDocument,
  FREE_MAX_LIFE_EVENTS,
  serializeCanonical,
  validateAndFix,
} from '../../src/core/schema';
import {
  deleteWorkspaceDocument,
  reconcileDocumentLists,
  saveWorkspaceDocument,
  type StorageBackend,
} from '../../src/core/storage';

function makeMemoryStorage(): StorageBackend {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test('Sample Household starter preset leaves at least 1 Free Life Event slot open', () => {
  const doc = createPresetDocument('household', 'USD');
  assert.equal(doc.schemaVersion, 1);
  assert.equal(doc.isSample, true);
  assert.ok(doc.scenarios[0]!.events.length < FREE_MAX_LIFE_EVENTS);
});

test('validateAndFix strips transient fields, clamps bad values, and guarantees schemaVersion 1', () => {
  const dirty = {
    schemaVersion: 99,
    id: 'doc_test',
    name: '  Test Plan\n',
    currency: 'INVALID',
    startingCashCents: -999,
    emergencyTargetMonths: 100,
    transientHoveredNode: 'bkt_1',
    incomes: [{ id: 'i1', label: '', monthlyCents: 1234.6 }],
    buckets: [{ id: 'b1', label: 'Rent', group: 'bogus', cadence: 'hourly', amountCents: 50000.4 }],
    scenarios: [],
    activeScenarioId: 'missing',
  };

  const fixed = validateAndFix(dirty, 'EUR');
  assert.equal(fixed.schemaVersion, 1);
  assert.equal(fixed.currency, 'EUR');
  assert.equal(fixed.startingCashCents, 0);
  assert.equal(fixed.emergencyTargetMonths, 36);
  assert.equal(fixed.incomes[0]!.monthlyCents, 1235);
  assert.equal(fixed.buckets[0]!.group, 'living');
  assert.equal(fixed.buckets[0]!.cadence, 'monthly');
  assert.ok(fixed.scenarios.length >= 1);
  assert.equal(fixed.activeScenarioId, fixed.scenarios[0]!.id);
  assert.equal('transientHoveredNode' in (fixed as unknown as Record<string, unknown>), false);

  const json = serializeCanonical(fixed);
  assert.deepEqual(JSON.parse(json), fixed);
});

test('reconcileDocumentLists prefers newer updatedAt across localStorage and IndexedDB', () => {
  const older = createPresetDocument('household', 'USD');
  older.id = 'doc_shared';
  older.name = 'Old Name';
  older.updatedAt = 1000;

  const newer = { ...older, name: 'New Name', updatedAt: 2000 };

  const res1 = reconcileDocumentLists([newer], [older]);
  assert.equal(res1.length, 1);
  assert.equal(res1[0]!.name, 'New Name');

  const res2 = reconcileDocumentLists([older], [newer]);
  assert.equal(res2.length, 1);
  assert.equal(res2[0]!.name, 'New Name');
});

test('deleteWorkspaceDocument removes active doc cleanly without resurrecting it', async () => {
  const mem = makeMemoryStorage();
  const doc1 = createPresetDocument('household', 'USD');
  const doc2 = createPresetDocument('single', 'USD');
  let list = await saveWorkspaceDocument(doc1, [], mem);
  list = await saveWorkspaceDocument(doc2, list, mem);
  assert.equal(list.length, 2);

  const afterDelete = await deleteWorkspaceDocument(doc2.id, list, mem);
  assert.equal(afterDelete.documents.length, 1);
  assert.equal(afterDelete.activeDoc.id, doc1.id);
  assert.ok(!afterDelete.documents.some((d) => d.id === doc2.id));
});
