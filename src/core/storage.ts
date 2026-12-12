import { detectInitialCurrency } from './currencies';
import {
  type CashflowDocument,
  createPresetDocument,
  validateAndFix,
} from './schema';
import { type ThemeId, isThemeId } from './themes';

const LS_DOCS_KEY = 'cf_sandbox_docs_v1';
const LS_ACTIVE_ID_KEY = 'cf_sandbox_active_id_v1';
const LS_THEME_KEY = 'cf_sandbox_theme_v1';
const LS_SAMPLE_BANNER_KEY = 'cf_sandbox_sample_banner_dismissed_v1';

const IDB_NAME = 'cashflow-sandbox-db';
const IDB_VERSION = 1;
const IDB_STORE = 'documents';

export interface StorageBackend {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getLocalStorage(): StorageBackend | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    // Private browsing or blocked storage
  }
  return null;
}

function openIdb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof globalThis.indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = globalThis.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll(): Promise<CashflowDocument[]> {
  const db = await openIdb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const raw = Array.isArray(req.result) ? req.result : [];
        const docs = raw.map((r) => validateAndFix(r));
        db.close();
        resolve(docs);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

async function idbPut(doc: CashflowDocument): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(doc);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

async function idbDelete(docId: string): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(docId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export function readDocsFromLocalStorage(
  storage: StorageBackend | null = getLocalStorage()
): CashflowDocument[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(LS_DOCS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => validateAndFix(item));
  } catch {
    return [];
  }
}

export function writeDocsToLocalStorage(
  docs: readonly CashflowDocument[],
  storage: StorageBackend | null = getLocalStorage()
): void {
  if (!storage) return;
  try {
    storage.setItem(LS_DOCS_KEY, JSON.stringify(docs));
  } catch {
    // Quota or private-mode ignore
  }
}

/**
 * Reconcile documents from localStorage and IndexedDB by keeping the newer updatedAt per id.
 */
export function reconcileDocumentLists(
  lsDocs: readonly CashflowDocument[],
  idbDocs: readonly CashflowDocument[]
): CashflowDocument[] {
  const map = new Map<string, CashflowDocument>();
  for (const d of idbDocs) {
    map.set(d.id, d);
  }
  for (const d of lsDocs) {
    const prev = map.get(d.id);
    if (!prev || d.updatedAt >= prev.updatedAt) {
      map.set(d.id, d);
    }
  }
  return [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

export interface LoadedWorkspaceState {
  documents: CashflowDocument[];
  activeDoc: CashflowDocument;
}

export async function loadWorkspaceState(
  storage: StorageBackend | null = getLocalStorage()
): Promise<LoadedWorkspaceState> {
  const lsDocs = readDocsFromLocalStorage(storage);
  const idbDocs = await idbGetAll();
  const merged = reconcileDocumentLists(lsDocs, idbDocs);

  if (merged.length === 0) {
    const currency = detectInitialCurrency();
    const starter = createPresetDocument('household', currency);
    await saveWorkspaceDocument(starter, [starter], storage);
    return { documents: [starter], activeDoc: starter };
  }

  let activeId: string | null = null;
  try {
    activeId = storage ? storage.getItem(LS_ACTIVE_ID_KEY) : null;
  } catch {
    activeId = null;
  }

  const activeDoc = merged.find((d) => d.id === activeId) ?? merged[0]!;
  return { documents: merged, activeDoc };
}

/**
 * Synchronous localStorage write so rapid reloads or tab closes never race async effects.
 */
export function writeWorkspaceDocumentSync(
  doc: CashflowDocument,
  allDocs: readonly CashflowDocument[],
  storage: StorageBackend | null = getLocalStorage()
): CashflowDocument[] {
  const clean = validateAndFix(doc, doc.currency);
  const next = allDocs.filter((d) => d.id !== clean.id);
  next.unshift(clean);

  writeDocsToLocalStorage(next, storage);
  try {
    storage?.setItem(LS_ACTIVE_ID_KEY, clean.id);
  } catch {
    // ignore
  }
  return next;
}

/**
 * Dual-write: synchronous localStorage write first (prevents reload race),
 * then asynchronous IndexedDB write.
 */
export async function saveWorkspaceDocument(
  doc: CashflowDocument,
  allDocs: readonly CashflowDocument[],
  storage: StorageBackend | null = getLocalStorage()
): Promise<CashflowDocument[]> {
  const next = writeWorkspaceDocumentSync(doc, allDocs, storage);
  const clean = next[0]!;
  await idbPut(clean);
  return next;
}

export async function deleteWorkspaceDocument(
  docId: string,
  allDocs: readonly CashflowDocument[],
  storage: StorageBackend | null = getLocalStorage()
): Promise<LoadedWorkspaceState> {
  const remaining = allDocs.filter((d) => d.id !== docId);
  let nextDocs = remaining;
  if (nextDocs.length === 0) {
    const starter = createPresetDocument('blank', detectInitialCurrency());
    nextDocs = [starter];
    await idbPut(starter);
  }

  const nextActive = nextDocs[0]!;
  writeDocsToLocalStorage(nextDocs, storage);
  try {
    storage?.setItem(LS_ACTIVE_ID_KEY, nextActive.id);
  } catch {
    // ignore
  }

  await idbDelete(docId);
  return { documents: nextDocs, activeDoc: nextActive };
}

export function loadSavedTheme(
  storage: StorageBackend | null = getLocalStorage()
): ThemeId {
  try {
    const saved = storage?.getItem(LS_THEME_KEY);
    if (isThemeId(saved)) return saved;
  } catch {
    // ignore
  }
  return 'midnight-slate';
}

export function saveThemePreference(
  theme: ThemeId,
  storage: StorageBackend | null = getLocalStorage()
): void {
  try {
    storage?.setItem(LS_THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function isSampleBannerDismissed(
  storage: StorageBackend | null = getLocalStorage()
): boolean {
  try {
    return storage?.getItem(LS_SAMPLE_BANNER_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSampleBannerDismissed(
  dismissed: boolean,
  storage: StorageBackend | null = getLocalStorage()
): void {
  try {
    if (dismissed) {
      storage?.setItem(LS_SAMPLE_BANNER_KEY, '1');
    } else {
      storage?.removeItem(LS_SAMPLE_BANNER_KEY);
    }
  } catch {
    // ignore
  }
}
