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
  clearAll: () => Promise<void>;
}

function sortEntries(entries: NotebookEntry[]): NotebookEntry[] {
  return [...entries].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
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

  clearAll: async () => {
    try {
      await notebookDb.clear();
      set({ entries: [] });
    } catch (error) {
      set({ error: error instanceof Error ? error.message : 'Could not clear the notebook.' });
    }
  },
}));
