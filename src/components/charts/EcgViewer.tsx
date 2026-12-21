import { useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InfoTip } from '@/components/ui/tooltip';
import { useThrottledHistory } from '@/hooks/useSimulationHistory';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useSettingsStore, type EcgSweepSpeed } from '@/store/useSettingsStore';
import { cn } from '@/utils/cn';

const W = 1000;
const H = 310;
const PLOT_L = 48;
const PLOT_R = 14;
const PLOT_T = 20;
const PLOT_B = 34;
const PW = W - PLOT_L - PLOT_R;
const PH = H - PLOT_T - PLOT_B;
const Y0 = PLOT_T + PH / 2;

const GAINS = [5, 10, 20] as const;

/**
 * Synthetic ECG strip drawn on a calibrated paper grid. It renders actual
 * history samples from the engine; grid and sweep speed are display settings.
 */
export function EcgViewer({ className }: { className?: string }) {
  const sweep = useSettingsStore((s) => s.ecgSweepSpeed);
  const updateSettings = useSettingsStore((s) => s.update);
  const windowSeconds = sweep === 50 ? 2.5 : 5;
  const samples = useThrottledHistory(windowSeconds, 80);
  const amplitude = useSimulationStore((s) => s.params.ecgAmplitude);
  const ecg = useSimulationStore((s) => s.snapshot.ecg);
  const cardiac = useSimulationStore((s) => s.snapshot.cardiac);
  const prInterval = useSimulationStore((s) => s.params.prInterval);
  const qtInterval = useSimulationStore((s) => s.params.qtInterval);
  const [gain, setGain] = React.useState<(typeof GAINS)[number]>(10);

  const smallDt = sweep === 50 ? 0.02 : 0.04;
  const bigDt = smallDt * 5;
  const yMax = Math.max(1.6, 1.35 * amplitude);

  const latest = samples.length ? samples[samples.length - 1].t : 0;

  const path = useMemo(() => {
    if (samples.length < 2) return '';
    const scaleY = (PH / 2 / yMax) * (gain / 10);
    let d = '';
    for (let i = 0; i < samples.length; i++) {
      const s = samples[i];
      const age = latest - s.t;
      const x = PLOT_L + (1 - age / windowSeconds) * PW;
      const y = Y0 - s.ecg * scaleY;
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)} `;
    }
    return d;
  }, [samples, latest, windowSeconds, yMax, gain]);

  // Vertical grid lines
  const vSmall: number[] = [];
  const vBig: number[] = [];
  for (let t = 0; t <= windowSeconds + 1e-9; t += smallDt) {
    const x = PLOT_L + (t / windowSeconds) * PW;
    const idx = Math.round(t / smallDt);
    if (idx % 5 === 0) vBig.push(x);
    else vSmall.push(x);
  }
  // Horizontal grid lines
  const hSmall: number[] = [];
  const hBig: number[] = [];
  const maxSteps = Math.ceil(yMax / 0.1);
  for (let k = -maxSteps; k <= maxSteps; k++) {
    const mv = k * 0.1;
    const y = Y0 - (mv / yMax) * (PH / 2);
    if (y < PLOT_T - 0.5 || y > PLOT_T + PH + 0.5) continue;
    if (k % 5 === 0) hBig.push(y);
    else hSmall.push(y);
  }

  const timeTicks = [0, 1, 2, 3, 4, 5].map((i) => {
    const frac = i / 5;
    return { x: PLOT_L + frac * PW, label: i === 5 ? '0' : `−${(windowSeconds * (1 - frac)).toFixed(1)}` };
  });

  const waveMarkers = useMemo(() => {
    const period = ecg.period;
    if (!Number.isFinite(period) || period <= 0) return [];
    const cols = [
      { key: 'P', time: ecg.pTime, color: '#5799E8' },
      { key: 'QRS', time: ecg.qrsTime, color: '#43C6A1' },
      { key: 'T', time: ecg.tTime, color: '#E8B45B' },
    ];
    return cols
      .map((c) => {
        const age = ecg.beatTime >= c.time ? ecg.beatTime - c.time : ecg.beatTime + period - c.time;
        if (age > windowSeconds) return null;
        const x = PLOT_L + (1 - age / windowSeconds) * PW;
        return { ...c, x };
      })
      .filter((m): m is { key: string; time: number; color: string; x: number } => m !== null);
  }, [ecg.beatTime, ecg.pTime, ecg.qrsTime, ecg.tTime, ecg.period, windowSeconds]);

  // Silence unused warning if amplitude changes without path needing reflow.
  void path;

  return (
    <Card className={cn('overflow-hidden', className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 pb-2 pt-4 sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Synthetic ECG viewer</h2>
            <Badge variant="success">Synthetic · educational</Badge>
            <InfoTip side="top">
              The trace is drawn from engine history samples at full 250 Hz resolution. Grid lines,
              sweep speed, and gain follow standard ECG paper conventions for display only.
            </InfoTip>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            P wave, QRS complex, and T wave generated from a simplified Gaussian model and synchronized
            to the shared simulation clock.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-8 items-center rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="ECG sweep speed">
            {([25, 50] as EcgSweepSpeed[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => updateSettings({ ecgSweepSpeed: s })}
                aria-pressed={sweep === s}
                className={cn(
                  'h-7 rounded-md px-2.5 text-[11px] font-medium transition-colors',
                  sweep === s ? 'bg-card-2 text-ink shadow-sm' : 'text-faint hover:text-ink',
                )}
              >
                {s} mm/s
              </button>
            ))}
          </div>
          <div className="flex h-8 items-center rounded-lg border border-line bg-surface p-0.5" role="group" aria-label="ECG display gain">
            {GAINS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGain(g)}
                aria-pressed={gain === g}
                className={cn(
                  'h-7 rounded-md px-2 text-[11px] font-medium transition-colors',
                  gain === g ? 'bg-card-2 text-ink shadow-sm' : 'text-faint hover:text-ink',
                )}
              >
                {g} mm/mV
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto px-2 pb-2 sm:px-3">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[640px] select-none"
          role="img"
          aria-label={`Synthetic ECG trace at ${sweep} millimeters per second and ${gain} millimeters per millivolt. Heart rate ${cardiac.heartRate.toFixed(0)} beats per minute.`}
        >
          <defs>
            <clipPath id="ecg-strip-clip">
              <rect x={PLOT_L} y={PLOT_T} width={PW} height={PH} />
            </clipPath>
          </defs>

          {/* Paper background */}
          <rect x={PLOT_L} y={PLOT_T} width={PW} height={PH} fill="#0a121b" stroke="#223044" strokeWidth="1" />

          {/* Small grid */}
          <g stroke="#1b2a3c" strokeWidth="0.8">
            {vSmall.map((x) => (
              <line key={`vs-${x.toFixed(1)}`} x1={x} x2={x} y1={PLOT_T} y2={PLOT_T + PH} />
            ))}
            {hSmall.map((y) => (
              <line key={`hs-${y.toFixed(1)}`} x1={PLOT_L} x2={PLOT_L + PW} y1={y} y2={y} />
            ))}
          </g>
          {/* Big grid */}
          <g stroke="#2a3e57" strokeWidth="1.1">
            {vBig.map((x) => (
              <line key={`vb-${x.toFixed(1)}`} x1={x} x2={x} y1={PLOT_T} y2={PLOT_T + PH} />
            ))}
            {hBig.map((y) => (
              <line key={`hb-${y.toFixed(1)}`} x1={PLOT_L} x2={PLOT_L + PW} y1={y} y2={y} />
            ))}
          </g>
          {/* Zero line */}
          <line x1={PLOT_L} x2={PLOT_L + PW} y1={Y0} y2={Y0} stroke="#3d5370" strokeWidth="1.2" />

          {/* Wave labels */}
          {waveMarkers.map((m) => (
            <g key={m.key}>
              <line
                x1={m.x}
                x2={m.x}
                y1={PLOT_T}
                y2={PLOT_T + PH}
                stroke={m.color}
                strokeOpacity="0.28"
                strokeDasharray="3 5"
              />
              <rect x={m.x - 15} y={PLOT_T + 4} width="30" height="16" rx="4" fill="#0a121b" opacity="0.85" />
              <text
                x={m.x}
                y={PLOT_T + 16}
                textAnchor="middle"
                fontSize="10"
                fontWeight="600"
                fill={m.color}
              >
                {m.key}
              </text>
            </g>
          ))}

          {/* Trace */}
          <g clipPath="url(#ecg-strip-clip)">
            {path ? (
              <path
                d={path}
                fill="none"
                stroke="#43C6A1"
                strokeWidth="1.8"
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
              />
            ) : (
              <text x={PLOT_L + PW / 2} y={Y0} textAnchor="middle" fontSize="12" fill="#5E6B7E">
                Collecting waveform…
              </text>
            )}
          </g>

          {/* Axis ticks */}
          {timeTicks.map((t) => (
            <g key={t.label}>
              <line x1={t.x} x2={t.x} y1={PLOT_T + PH} y2={PLOT_T + PH + 5} stroke="#3b4d66" strokeWidth="1" />
              <text
                x={t.x}
                y={PLOT_T + PH + 19}
                textAnchor="middle"
                fontSize="9.5"
                fill="#7F8EA3"
                fontFamily="'JetBrains Mono Variable', monospace"
              >
                {t.label}
              </text>
            </g>
          ))}
          <text x={PLOT_L + PW} y={H - 4} textAnchor="end" fontSize="9" fill="#5E6B7E">
            time before now (s)
          </text>
          {[-1, 0, 1].map((mv) => {
            if (Math.abs(mv) > yMax) return null;
            const y = Y0 - (mv / yMax) * (PH / 2);
            return (
              <text
                key={mv}
                x={PLOT_L - 8}
                y={y + 3}
                textAnchor="end"
                fontSize="9.5"
                fill="#7F8EA3"
                fontFamily="'JetBrains Mono Variable', monospace"
              >
                {mv > 0 ? `+${mv}` : mv}
              </text>
            );
          })}
          <text x={PLOT_L - 8} y={PLOT_T + 4} textAnchor="end" fontSize="9" fill="#5E6B7E">
            mV
          </text>
        </svg>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line-soft px-4 py-3 text-[10.5px] text-muted sm:px-5">
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-venous" /> P · atrial depolarization
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-positive" /> QRS · ventricular depolarization
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-1.5 rounded-full bg-warning" /> T · ventricular repolarization
        </span>
        <span className="ml-auto mono text-[10px] text-faint">
          {sweep} mm/s · {gain} mm/mV · grid {bigDt.toFixed(1)} s × 0.5 mV
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-line-soft bg-surface/40 px-4 py-2.5 text-[11px] sm:px-5">
        <span>
          HR <span className="mono font-medium text-ink">{cardiac.heartRate.toFixed(1)}</span> bpm
        </span>
        <span>
          PR <span className="mono font-medium text-ink">{prInterval.toFixed(3)}</span> s
        </span>
        <span>
          QT <span className="mono font-medium text-ink">{qtInterval.toFixed(3)}</span> s
        </span>
        <span>
          Trace window <span className="mono font-medium text-ink">{windowSeconds.toFixed(1)}</span> s
        </span>
      </div>
    </Card>
  );
}

import * as React from 'react';
