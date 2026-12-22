import { create } from 'zustand';
import type { NotebookEntry } from '@/types/notebook';
import { uid } from '@/utils/format';
import { notebookDb } from './notebookDb';

interface NotebookState {
  entries: NotebookEntry[];
  loaded: boolean;
  loading: boolean;
  error: string | null;
  load: () => Promise<void>;
  add: (entry: NotebookEntry) => Promise<void>;
  update: (id: string, patch: Partial<NotebookEntry>) => Promise<void>;
  remove: (id: string) => Promise<void>;
  duplicate: (id: string) => Promise<NotebookEntry | null>;
  importEntries: (
    entries: NotebookEntry[],
  ) => Promise<{ added: number; copied: number; skipped: number }>;
  clearAll: () => Promise<void>;
}

function sortEntries(entries: NotebookEntry[]): NotebookEntry[] {
  return [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

function stableValue(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableValue).join(',')}]`;
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record)
    .filter((key) => record[key] !== undefined)
    .sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableValue(record[key])}`).join(',')}}`;
}

function entryFingerprint(entry: NotebookEntry): string {
  return stableValue(entry);
}

export const useNotebookStore = create<NotebookState>((set, get) => ({
  entries: [],
  loaded: false,
  loading: false,
  error: null,

  load: async () => {
    set({ loading: true, error: null });
    try {
      const entries = await notebookDb.getAll();
      set({ entries: sortEntries(entries), loaded: true, loading: false });
    } catch (error) {
      set({
        loaded: true,
        loading: false,
        error: error instanceof Error ? error.message : 'Could not load the research notebook.',
      });
    }
  },

  add: async (entry) => {
    try {
      await notebookDb.put(entry);
      set({ entries: sortEntries([entry, ...get().entries.filter((e) => e.id !== entry.id)]), error: null });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Could not save the notebook entry.' });
    }
  },

  update: async (id, patch) => {
    const existing = get().entries.find((e) => e.id === id);
    if (!existing) return;
    const updated: NotebookEntry = {
      ...existing,
      ...patch,
      id,
      updatedAt: new Date().toISOString(),
    };
    try {
      await notebookDb.put(updated);
      set({ entries: sortEntries(get().entries.map((e) => (e.id === id ? updated : e))), error: null });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Could not update the notebook entry.' });
    }
  },

  remove: async (id) => {
    try {
      await notebookDb.remove(id);
      set({ entries: get().entries.filter((e) => e.id !== id) });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Could not delete the notebook entry.' });
    }
  },

  duplicate: async (id) => {
    const existing = get().entries.find((e) => e.id === id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const copy: NotebookEntry = {
      ...structuredClone(existing),
      id: uid('note'),
      title: `${existing.title} (copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await get().add(copy);
    return copy;
  },

  importEntries: async (entries) => {
    if (!get().loaded) await get().load();
    const existing = get().entries;
    const knownIds = new Set(existing.map((e) => e.id));
    const knownContent = new Set(existing.map(entryFingerprint));
    const fresh: NotebookEntry[] = [];
    let added = 0;
    let copied = 0;
    let skipped = 0;
    for (const entry of entries) {
      const fingerprint = entryFingerprint(entry);
      if (!knownIds.has(entry.id)) {
        fresh.push(entry);
        knownIds.add(entry.id);
        knownContent.add(fingerprint);
        added += 1;
        continue;
      }
      if (knownContent.has(fingerprint)) {
        skipped += 1;
        continue;
      }
      // Same ID but different content (for example an edited record sent back).
      // Keep both versions so neither local edits nor the incoming version are lost.
      let newId = uid('note');
      while (knownIds.has(newId)) newId = uid('note');
      const copy: NotebookEntry = {
        ...structuredClone(entry),
        id: newId,
        title: `${entry.title} (imported)`,
      };
      fresh.push(copy);
      knownIds.add(newId);
      knownContent.add(fingerprint);
      copied += 1;
    }
    if (fresh.length > 0) {
      try {
        await notebookDb.putMany(fresh);
        set({ entries: sortEntries([...fresh, ...get().entries]), error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Could not import notebook records.';
        set({ error: message });
        throw new Error(message);
      }
    }
    return { added, copied, skipped };
  },

  clearAll: async () => {
    try {
      await notebookDb.clear();
      set({ entries: [] });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Could not clear the notebook.' });
    }
  },
}));
