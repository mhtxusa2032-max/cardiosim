import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, FlaskConical, NotebookPen } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useNotebookStore } from '@/store/useNotebookStore';
import { formatDate } from '@/utils/format';
import { cn } from '@/utils/cn';

const KIND_LABEL = {
  experiment: 'Experiment',
  state: 'Saved state',
  custom: 'Notebook entry',
} as const;

export function RecentExperimentsCard({ className }: { className?: string }) {
  const entries = useNotebookStore((s) => s.entries);
  const loaded = useNotebookStore((s) => s.loaded);
  const loading = useNotebookStore((s) => s.loading);
  const recent = entries.slice(0, 3);

  return (
    <Card className={cn('flex flex-col p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <NotebookPen className="size-4 text-muted" />
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Recent research records</h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            The newest experiments and saved states from your local notebook.
          </p>
        </div>
        <Link
          to="/notebook"
          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-venous transition-colors hover:text-[#9cc9f7]"
        >
          Open notebook <ArrowRight className="size-3" />
        </Link>
      </div>

      <div className="mt-4 flex flex-1 flex-col">
        {loading && !loaded ? (
          <div className="space-y-2" aria-label="Loading notebook entries">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-[62px] animate-pulse rounded-xl border border-line-soft bg-surface/60" />
            ))}
          </div>
        ) : recent.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-line bg-surface/40 px-5 py-7 text-center">
            <div className="flex size-10 items-center justify-center rounded-xl border border-line bg-card text-muted">
              <BookOpen className="size-4" />
            </div>
            <p className="mt-3 text-sm font-medium text-ink">No saved records yet</p>
            <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
              Run an experiment or save the current simulation state. Each record stores its exact
              inputs and computed outputs so you can reproduce it.
            </p>
            <Link
              to="/experiments"
              className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border border-line bg-card-2 px-3 text-[11.5px] font-medium text-ink transition-colors hover:border-[#3a4c65]"
            >
              <FlaskConical className="size-3.5" />
              Browse experiment library
            </Link>
          </div>
        ) : (
          <ul className="grid gap-2 md:grid-cols-3">
            {recent.map((entry) => (
              <li key={entry.id}>
                <Link
                  to={`/notebook?entry=${entry.id}`}
                  className="group flex h-full flex-col rounded-xl border border-line-soft bg-surface/55 p-3 transition-colors hover:border-line hover:bg-card-2/70"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        'rounded-md border px-1.5 py-0.5 text-[9.5px] font-medium uppercase tracking-[0.06em]',
                        entry.kind === 'experiment'
                          ? 'border-venous/30 bg-venous/10 text-[#9cc9f7]'
                          : 'border-line bg-card text-muted',
                      )}
                    >
                      {KIND_LABEL[entry.kind]}
                    </span>
                    <span className="text-[10px] text-faint">{formatDate(entry.createdAt)}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs font-medium leading-snug text-ink transition-colors group-hover:text-white">
                    {entry.title}
                  </p>
                  <div className="mt-auto flex items-center gap-3 pt-2.5 text-[10.5px] text-muted">
                    <span>
                      CO <span className="mono text-ink">{entry.result.cardiac.cardiacOutput.toFixed(2)}</span> L/min
                    </span>
                    <span>
                      MAP <span className="mono text-ink">{entry.result.cardiac.map.toFixed(0)}</span> mmHg
                    </span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}
