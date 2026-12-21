import type { NotebookEntry } from '@/types/notebook';

const DB_NAME = 'cardiosim-research';
const DB_VERSION = 1;
const STORE_NAME = 'notebook';
const FALLBACK_KEY = 'cardiosim-notebook-fallback-v1';

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null;
}

function lsRead(): NotebookEntry[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotebookEntry[];
    if (!Array.isArray(parsed)) return [];
    return [...parsed].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

function lsWrite(entries: NotebookEntry[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(entries));
  } catch {
    // Storage may be full or blocked. Keep the in-memory store usable.
  }
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open database'));
    request.onblocked = () => reject(new Error('Database open blocked'));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      const store = tx.objectStore(STORE_NAME);
      const request = action(store);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('Database request failed'));
      tx.onerror = () => reject(tx.error ?? new Error('Database transaction failed'));
    });
  } finally {
    db.close();
  }
}

export const notebookDb = {
  async getAll(): Promise<NotebookEntry[]> {
    try {
      const result = await withStore<NotebookEntry[]>('readonly', (store) => store.getAll());
      const sorted = [...result].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      // If IDB is empty, use the localStorage fallback (for example after a
      // blocked IDB write). Otherwise refresh the fallback copy.
      if (sorted.length === 0) {
        return lsRead();
      }
      lsWrite(sorted);
      return sorted;
    } catch {
      return lsRead();
    }
  },

  async put(entry: NotebookEntry): Promise<void> {
    try {
      await withStore('readwrite', (store) => store.put(entry));
    } catch {
      // Fall back to localStorage below.
    }
    const existing = lsRead().filter((e) => e.id !== entry.id);
    existing.push(entry);
    lsWrite(existing);
  },

  async putMany(entries: NotebookEntry[]): Promise<void> {
    for (const entry of entries) await this.put(entry);
  },

  async remove(id: string): Promise<void> {
    try {
      await withStore('readwrite', (store) => store.delete(id));
    } catch {
      // Fallback handles removal.
    }
    lsWrite(lsRead().filter((e) => e.id !== id));
  },

  async clear(): Promise<void> {
    try {
      await withStore('readwrite', (store) => store.clear());
    } catch {
      // Fallback handles clearing.
    }
    lsWrite([]);
  },
};
