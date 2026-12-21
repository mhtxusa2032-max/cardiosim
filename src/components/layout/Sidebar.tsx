import { NavLink } from 'react-router-dom';
import { HeartPulse, Info, X } from 'lucide-react';
import { NAV_GROUPS } from './nav';
import { useSimulationStore } from '@/store/useSimulationStore';
import { cn } from '@/utils/cn';

export function Sidebar({
  onNavigate,
  onClose,
}: {
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const fidelity = useSimulationStore((s) => s.fidelity);
  const running = useSimulationStore((s) => s.running);

  return (
    <aside className="flex h-full w-[240px] shrink-0 flex-col border-r border-line bg-[#0A1019]">
      {/* Brand */}
      <div className="flex h-[64px] shrink-0 items-center justify-between border-b border-line-soft px-5">
        <div className="flex items-center gap-3">
          <div className="relative flex size-9 items-center justify-center rounded-xl border border-arterial/25 bg-[#1c1218] text-arterial shadow-[0_0_24px_rgba(240,100,105,0.12)]">
            <HeartPulse className="size-[18px]" strokeWidth={2.1} />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-semibold tracking-[-0.02em] text-ink">CardioSim</div>
            <div className="mt-0.5 text-[10.5px] font-medium tracking-[0.02em] text-faint">
              Research workspace
            </div>
          </div>
        </div>
        {onClose ? (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="inline-flex size-8 items-center justify-center rounded-lg text-faint transition-colors hover:bg-card-2 hover:text-ink"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      {/* Navigation */}
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group, groupIndex) => (
          <div key={group.label} className={cn(groupIndex > 0 && 'mt-6')}>
            <p className="label-caps mb-2 px-3">{group.label}</p>
            <div className="flex flex-col gap-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'group relative flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors duration-150',
                        isActive
                          ? 'bg-card text-ink shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]'
                          : 'text-muted hover:bg-card/55 hover:text-ink',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive ? (
                          <span className="absolute -left-3 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-arterial" />
                        ) : null}
                        <Icon
                          className={cn(
                            'size-4 shrink-0 transition-colors',
                            isActive ? 'text-ink' : 'text-faint group-hover:text-muted',
                          )}
                          strokeWidth={1.9}
                        />
                        <span className="truncate">{item.label}</span>
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer status */}
      <div className="shrink-0 border-t border-line-soft p-3">
        <div className="rounded-xl border border-line-soft bg-card/60 px-3 py-3">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'size-1.5 rounded-full',
                running ? 'bg-positive animate-pulse-soft' : 'bg-faint',
              )}
            />
            <span className="text-[11px] font-medium text-ink">
              {running ? 'Simulation running' : 'Simulation paused'}
            </span>
          </div>
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">
            {fidelity === 'coupled' ? 'Level 2 · Coupled 0D model' : 'Level 1 · Lumped 0D model'}
            <br />
            RK4 integration · 250 Hz sampling
          </p>
        </div>
        <div className="mt-2.5 flex items-start gap-2 px-2 pb-1 text-[10px] leading-relaxed text-faint">
          <Info className="mt-0.5 size-3 shrink-0" />
          <p>Educational model. Simulated values are not clinical measurements.</p>
        </div>
      </div>
    </aside>
  );
}
