import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CircleCheck,
  Info,
  RotateCcw,
  TriangleAlert,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { InfoTip } from '@/components/ui/tooltip';
import { ParameterSlider } from '@/components/controls/ParameterSlider';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { PHASE_BY_ID } from '@/data/phases';
import { cn } from '@/utils/cn';

/* ─────────────────────────── Diagram geometry ─────────────────────────── */

type FlowColor = 'arterial' | 'venous' | 'mixed';

interface SegmentDef {
  id: string;
  d: string;
  labelX: number;
  labelY: number;
  anchor: 'start' | 'middle' | 'end';
  label: string;
  color: FlowColor;
  dur: number;
  particles: number;
  labelColor?: string;
}

const COLOR_HEX: Record<string, string> = {
  arterial: '#F06469',
  venous: '#5799E8',
};

const SEGMENTS: SegmentDef[] = [
  {
    id: 'pulmonary-arteries',
    d: 'M 476 318 C 432 318 398 298 376 268 C 354 238 348 164 354 128 C 358 110 386 110 410 112',
    labelX: 338,
    labelY: 212,
    anchor: 'end',
    label: 'Pulmonary arteries',
    color: 'venous',
    dur: 2.4,
    particles: 4,
  },
  {
    id: 'pulmonary-capillaries',
    d: 'M 410 112 C 446 92 480 132 520 112 C 560 92 592 132 630 112',
    labelX: 520,
    labelY: 148,
    anchor: 'middle',
    label: 'pulmonary capillaries',
    color: 'mixed',
    dur: 2.8,
    particles: 6,
    labelColor: '#7d8ca0',
  },
  {
    id: 'pulmonary-veins',
    d: 'M 630 112 C 666 110 690 124 698 150 C 706 178 706 220 698 240 C 690 258 674 258 648 260',
    labelX: 716,
    labelY: 174,
    anchor: 'start',
    label: 'Pulmonary veins',
    color: 'arterial',
    dur: 2.2,
    particles: 4,
  },
  {
    id: 'pulmonary-venous-return',
    d: 'M 648 260 C 632 268 618 266 604 262',
    labelX: 600,
    labelY: 0,
    anchor: 'middle',
    label: '',
    color: 'arterial',
    dur: 1.2,
    particles: 2,
  },
  {
    id: 'systemic-arteries',
    d: 'M 604 326 H 742 C 800 326 826 352 826 404 V 430',
    labelX: 704,
    labelY: 310,
    anchor: 'middle',
    label: 'Systemic arteries',
    color: 'arterial',
    dur: 2.6,
    particles: 5,
  },
  {
    id: 'arterioles',
    d: 'M 826 430 C 826 470 792 488 752 492 L 716 496 Q 702 498 690 500',
    labelX: 844,
    labelY: 462,
    anchor: 'start',
    label: 'Arterioles',
    color: 'arterial',
    dur: 2.2,
    particles: 4,
  },
  {
    id: 'capillaries',
    d: 'M 690 500 C 662 518 634 520 606 504 C 580 488 556 486 530 500 C 504 514 478 518 452 504 C 428 490 410 492 392 500',
    labelX: 540,
    labelY: 0,
    anchor: 'middle',
    label: '',
    color: 'mixed',
    dur: 3.2,
    particles: 7,
  },
  {
    id: 'venules',
    d: 'M 392 500 C 370 500 352 490 334 478 L 300 466',
    labelX: 326,
    labelY: 450,
    anchor: 'middle',
    label: 'Venules',
    color: 'venous',
    dur: 1.8,
    particles: 3,
  },
  {
    id: 'systemic-veins',
    d: 'M 300 466 C 256 448 236 418 234 380 V 306',
    labelX: 116,
    labelY: 378,
    anchor: 'start',
    label: 'Systemic veins',
    color: 'venous',
    dur: 2.6,
    particles: 5,
  },
  {
    id: 'vena-cava',
    d: 'M 234 306 C 234 274 268 262 320 262 H 476',
    labelX: 346,
    labelY: 250,
    anchor: 'middle',
    label: 'Vena cava',
    color: 'venous',
    dur: 2.2,
    particles: 4,
  },
];

const SEGMENT_BY_ID = Object.fromEntries(SEGMENTS.map((s) => [s.id, s])) as Record<string, SegmentDef>;

const CHAMBER_BOXES = [
  { key: 'ra', label: 'RA', x: 476, y: 238, w: 54, h: 46, color: '#5799E8', fill: 'rgba(87,153,232,0.16)' },
  { key: 'la', label: 'LA', x: 550, y: 238, w: 54, h: 46, color: '#F06469', fill: 'rgba(240,100,105,0.16)' },
  { key: 'rv', label: 'RV', x: 476, y: 294, w: 58, h: 64, color: '#5799E8', fill: 'rgba(87,153,232,0.20)' },
  { key: 'lv', label: 'LV', x: 548, y: 294, w: 56, h: 68, color: '#F06469', fill: 'rgba(240,100,105,0.20)' },
] as const;

/* ─────────────────────────── Live SVG pieces ─────────────────────────── */

function LiveChambers() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  return (
    <g pointerEvents="none">
      {CHAMBER_BOXES.map((c) => {
        const p = snapshot.pressures[c.key];
        const v = snapshot.volumes[c.key];
        const contracting = snapshot.activations[c.key] > 0.15;
        const cx = c.x + c.w / 2;
        return (
          <g key={c.key}>
            <rect
              x={c.x}
              y={c.y}
              width={c.w}
              height={c.h}
              rx={12}
              fill={c.fill}
              stroke={c.color}
              strokeWidth={contracting ? 2.2 : 1.2}
              strokeOpacity={contracting ? 0.95 : 0.55}
            />
            <text
              x={cx}
              y={c.y + 14}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="600"
              fill="#F3F6FA"
            >
              {c.label}
            </text>
            <text x={cx} y={c.y + 27} textAnchor="middle" fontSize="8.5" fill="#C4D0DF" fontFamily="'JetBrains Mono Variable', monospace">
              P {p.toFixed(0)}
            </text>
            <text x={cx} y={c.y + 39} textAnchor="middle" fontSize="8.5" fill="#93A3B8" fontFamily="'JetBrains Mono Variable', monospace">
              V {v.toFixed(0)}
            </text>
          </g>
        );
      })}
    </g>
  );
}

function LivePhaseCaption() {
  const phase = useSimulationStore((s) => s.snapshot.phase);
  const info = PHASE_BY_ID[phase];
  return (
    <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-1.5 rounded-full border border-line/70 bg-[#0a111a]/85 px-2.5 py-1 text-[10.5px] font-medium text-ink">
      <span className="size-1.5 rounded-full animate-pulse-soft" style={{ backgroundColor: info.color }} />
      {info.label}
    </div>
  );
}

function FlowParticles({
  segment,
  speed,
  reducedMotion,
  svgRef,
}: {
  segment: SegmentDef;
  speed: number;
  reducedMotion: boolean;
  svgRef: React.RefObject<SVGSVGElement | null>;
}) {
  if (reducedMotion) return null;
  const dur = segment.dur / Math.max(0.25, speed);
  const colors =
    segment.color === 'mixed'
      ? segment.id === 'pulmonary-capillaries'
        ? ['#5799E8', '#8F7BC9', '#F06469', '#F06469']
        : ['#F06469', '#B777A2', '#5799E8', '#5799E8']
      : [COLOR_HEX[segment.color], COLOR_HEX[segment.color]];
  return (
    <g key={`${segment.id}-${speed}`} pointerEvents="none" aria-hidden="true">
      {Array.from({ length: segment.particles }).map((_, i) => (
        <circle key={i} r={2.4} fill={colors[i % colors.length]} opacity={0.95}>
          <animateMotion
            dur={`${dur.toFixed(2)}s`}
            begin={`${(-(i * dur) / segment.particles).toFixed(2)}s`}
            repeatCount="indefinite"
            path={segment.d}
          />
        </circle>
      ))}
    </g>
  );
}

/* ─────────────────────────── Main diagram ─────────────────────────── */

function CirculationDiagram({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (id: string) => void;
}) {
  const running = useSimulationStore((s) => s.running);
  const speed = useSimulationStore((s) => s.speed);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    try {
      if (!running || reducedMotion) svg.pauseAnimations();
      else svg.unpauseAnimations();
    } catch {
      // SMIL control is best-effort and unsupported in some browsers.
    }
  }, [running, reducedMotion, speed, zoom]);

  const vbW = 1040 / zoom;
  const vbH = 600 / zoom;
  const vbX = 520 - vbW / 2;
  const vbY = 300 - vbH / 2;

  return (
    <div className="relative">
      <div className="pointer-events-none absolute left-3 top-3 z-10 hidden items-center gap-3 rounded-lg border border-line/70 bg-[#0a111a]/85 px-2.5 py-1.5 text-[10px] text-muted md:flex">
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-4 rounded-full bg-arterial" /> Oxygen-rich
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-4 rounded-full bg-venous" /> Oxygen-poor
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-1.5 w-4 rounded-full bg-[linear-gradient(90deg,#5799E8,#F06469)]" /> Exchange
        </span>
      </div>

      <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-lg border border-line/70 bg-[#0a111a]/85 p-1">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2)))}
          disabled={zoom >= 1.6}
          aria-label="Zoom into circulation diagram"
          className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-35"
        >
          <ZoomIn className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(1, +(z - 0.15).toFixed(2)))}
          disabled={zoom <= 1}
          aria-label="Zoom out of circulation diagram"
          className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-card-2 hover:text-ink disabled:opacity-35"
        >
          <ZoomOut className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom(1)}
          aria-label="Reset diagram zoom"
          className="inline-flex size-7 items-center justify-center rounded-md text-muted transition-colors hover:bg-card-2 hover:text-ink"
        >
          <RotateCcw className="size-3.5" />
        </button>
        <span className="mono px-1 text-[10px] text-faint">{Math.round(zoom * 100)}%</span>
      </div>

      <LivePhaseCaption />

      <svg
        ref={svgRef}
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Coupled pulmonary and systemic circulation schematic with live chamber pressures, volumes, and animated blood flow"
      >
        <defs>
          <pattern id="circ-dots" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="1" fill="#263243" opacity="0.55" />
          </pattern>
          <linearGradient id="lung-path" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5799E8" />
            <stop offset="50%" stopColor="#9A7FC9" />
            <stop offset="100%" stopColor="#F06469" />
          </linearGradient>
          <linearGradient id="tissue-path" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#5799E8" />
            <stop offset="50%" stopColor="#9A7FC9" />
            <stop offset="100%" stopColor="#F06469" />
          </linearGradient>
          <filter id="circ-glow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <rect x="0" y="0" width="1040" height="600" fill="url(#circ-dots)" />

        {/* Lungs */}
        <g pointerEvents="none">
          <rect x="400" y="42" width="240" height="124" rx="26" fill="rgba(87,153,232,0.055)" stroke="#263243" strokeWidth="1.2" />
          <path d="M 520 88 C 498 62 448 66 436 104 C 428 130 456 150 492 144 C 504 141 514 132 520 120 Z" fill="url(#lung-path)" opacity="0.16" />
          <path d="M 520 88 C 542 62 592 66 604 104 C 612 130 584 150 548 144 C 536 141 526 132 520 120 Z" fill="url(#lung-path)" opacity="0.16" />
          <text x="520" y="64" textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing="1.4" fill="#C9D4E2">
            LUNGS
          </text>
          <text x="520" y="79" textAnchor="middle" fontSize="9" fill="#7F8EA3">
            alveolar gas exchange · O₂ uptake, CO₂ removal
          </text>
        </g>

        {/* Systemic tissues */}
        <g pointerEvents="none">
          <rect x="380" y="462" width="320" height="104" rx="24" fill="rgba(240,100,105,0.045)" stroke="#263243" strokeWidth="1.2" />
          <text x="540" y="542" textAnchor="middle" fontSize="11" fontWeight="600" letterSpacing="1.4" fill="#C9D4E2">
            SYSTEMIC CAPILLARIES &amp; TISSUES
          </text>
          <text x="540" y="556" textAnchor="middle" fontSize="9" fill="#7F8EA3">
            O₂ unloading · CO₂ loading · metabolic demand
          </text>
        </g>

        {/* Heart panel */}
        <g pointerEvents="none">
          <rect x="462" y="222" width="150" height="158" rx="26" fill="rgba(21,30,43,0.85)" stroke="#2c3b51" strokeWidth="1.4" />
          <text x="537" y="214" textAnchor="middle" fontSize="10.5" fontWeight="600" letterSpacing="1.4" fill="#C9D4E2">
            HEART · 4 CHAMBERS
          </text>
          <path d="M 476 288 H 604" stroke="#263243" strokeWidth="1" strokeDasharray="3 3" />
        </g>

        {/* Vessel paths */}
        {SEGMENTS.map((segment) => {
          const active = selected === segment.id;
          const stroke =
            segment.color === 'mixed'
              ? segment.id === 'pulmonary-capillaries'
                ? 'url(#lung-path)'
                : 'url(#tissue-path)'
              : COLOR_HEX[segment.color];
          const baseWidth = segment.id.includes('capillaries') ? 5 : segment.id === 'vena-cava' ? 9 : 7;
          return (
            <g
              key={segment.id}
              role="button"
              tabIndex={0}
              aria-label={`Select ${segment.id.replace(/-/g, ' ')}`}
              aria-pressed={active}
              onClick={() => onSelect(segment.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelect(segment.id);
                }
              }}
              className="cursor-pointer outline-none"
            >
              <path
                d={segment.d}
                fill="none"
                stroke={stroke}
                strokeWidth={active ? baseWidth + 3 : baseWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={active ? 1 : 0.82}
                filter={active ? 'url(#circ-glow)' : undefined}
              />
              <path
                d={segment.d}
                fill="none"
                stroke="transparent"
                strokeWidth={22}
                strokeLinecap="round"
                pointerEvents="stroke"
              />
            </g>
          );
        })}

        {/* Particles move above the vessel paths but below labels */}
        {SEGMENTS.map((segment) => (
          <FlowParticles
            key={segment.id}
            segment={segment}
            speed={speed}
            reducedMotion={reducedMotion}
            svgRef={svgRef}
          />
        ))}

        {/* Live chambers */}
        <LiveChambers />

        {/* Segment labels */}
        <g pointerEvents="none">
          {SEGMENTS.filter((s) => s.label).map((segment) => (
            <text
              key={`label-${segment.id}`}
              x={segment.labelX}
              y={segment.labelY}
              textAnchor={segment.anchor}
              fontSize="10"
              fontWeight={selected === segment.id ? 600 : 500}
              fill={selected === segment.id ? '#F3F6FA' : segment.labelColor ?? '#9dabbf'}
            >
              {segment.label}
            </text>
          ))}
        </g>

        {/* Direction hints */}
        <g pointerEvents="none" fill="none" stroke="#5E6B7E" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M 398 136 l -8 0 l 3 -3 m -3 3 l 3 3" transform="rotate(180 394 136)" />
          <path d="M 668 206 l 0 8 l -3 -3 m 3 3 l 3 -3" />
          <path d="M 800 380 l 0 8 l -3 -3 m 3 3 l 3 -3" />
          <path d="M 214 360 l 0 -8 l -3 3 m 3 -3 l 3 3" />
        </g>
      </svg>
    </div>
  );
}

/* ─────────────────────────── Flow balance banner ─────────────────────────── */

function FlowBalanceBanner() {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const { cardiac, derived } = snapshot;
  const systemic = cardiac.meanAorticFlow * 0.06;
  const pulmonary = cardiac.meanPulmonaryFlow * 0.06;
  const pct = Math.abs(derived.flowBalanceError) * 100;
  const balanced = pct < 3;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line-soft bg-surface/60 px-3 py-2.5 text-[11px]">
      <div className="flex items-center gap-2">
        <span className="text-faint">Systemic flow</span>
        <span className="mono font-medium text-ink">{systemic.toFixed(2)} L/min</span>
      </div>
      <ArrowRight className="size-3.5 text-faint" />
      <div className="flex items-center gap-2">
        <span className="text-faint">Pulmonary flow</span>
        <span className="mono font-medium text-ink">{pulmonary.toFixed(2)} L/min</span>
      </div>
      <span
        className={cn(
          'ml-auto inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] font-medium',
          balanced
            ? 'border-positive/30 bg-positive/8 text-positive'
            : 'border-warning/35 bg-warning/8 text-warning',
        )}
      >
        {balanced ? <CircleCheck className="size-3" /> : <TriangleAlert className="size-3" />}
        {balanced ? 'Circuits balanced' : 'Transient imbalance'} · Δ {pct.toFixed(2)}%
      </span>
    </div>
  );
}

/* ─────────────────────────── Vessel chips ─────────────────────────── */

function VesselChips({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect: (id: string) => void;
}) {
  const vessels = useSimulationStore((s) => s.snapshot.vessels);
  const grouped = useMemo(
    () => ({
      systemic: vessels.filter((v) => v.circulation === 'systemic'),
      pulmonary: vessels.filter((v) => v.circulation === 'pulmonary'),
    }),
    [vessels],
  );
  return (
    <div className="mt-2 space-y-3">
      {(['systemic', 'pulmonary'] as const).map((circ) => (
        <div key={circ}>
          <p className="label-caps mb-1.5">{circ === 'systemic' ? 'Systemic vessels' : 'Pulmonary vessels'}</p>
          <div className="flex flex-wrap gap-1.5">
            {grouped[circ].map((v) => {
              const seg = SEGMENT_BY_ID[v.id];
              const dotColor =
                seg?.color === 'mixed'
                  ? 'bg-[linear-gradient(90deg,#5799E8,#F06469)]'
                  : seg?.color === 'arterial'
                    ? 'bg-arterial'
                    : 'bg-venous';
              const active = selected === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onSelect(v.id)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-medium transition-colors',
                    active
                      ? 'border-venous/45 bg-venous/10 text-ink'
                      : 'border-line bg-card-2/60 text-muted hover:border-[#34445a] hover:text-ink',
                  )}
                >
                  <span className={cn('size-1.5 rounded-full', dotColor)} />
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────────── Vessel inspector ─────────────────────────── */

function CrossSection({ vesselId, radiusMm, relativeRadius }: { vesselId: string; radiusMm: number; relativeRadius: number }) {
  const isPulmonary = vesselId.startsWith('pulmonary');
  const isCap = vesselId.includes('capillaries');
  const isResistance = vesselId === 'arterioles';
  const isArterySide = vesselId === 'systemic-arteries' || vesselId === 'arterioles';
  const isVeinSide = vesselId === 'systemic-veins' || vesselId === 'venules' || vesselId === 'vena-cava';
  const isPulmArtery = vesselId === 'pulmonary-arteries';
  const isPulmVein = vesselId === 'pulmonary-veins' || vesselId === 'pulmonary-venous-return';

  const lumenR = isCap ? 6 : isResistance ? 13 * relativeRadius : isArterySide || isVeinSide || isPulmVein ? 22 : 24;
  const wall = isResistance ? 9 : isCap ? 3 : 7;
  const outerR = lumenR + wall;

  const lumenFill = isCap
    ? isPulmonary
      ? 'url(#cs-pulm)'
      : 'url(#cs-sys)'
    : isArterySide || isPulmVein
      ? '#C2484E'
      : '#3C73B8';

  const wallFill = 'url(#cs-wall)';

  return (
    <div className="rounded-xl border border-line-soft bg-[#0b121c] p-2">
      <svg viewBox="0 0 260 132" className="h-auto w-full" role="img" aria-label="Schematic vessel cross-section, not to scale">
        <defs>
          <linearGradient id="cs-pulm" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4C7FBE" />
            <stop offset="100%" stopColor="#C2484E" />
          </linearGradient>
          <linearGradient id="cs-sys" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#C2484E" />
            <stop offset="100%" stopColor="#3C73B8" />
          </linearGradient>
          <linearGradient id="cs-wall" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#3A4B62" />
            <stop offset="100%" stopColor="#1D2A3B" />
          </linearGradient>
        </defs>
        <circle cx="72" cy="66" r={outerR + 5} fill="none" stroke="#263243" strokeDasharray="3 4" />
        <circle cx="72" cy="66" r={outerR} fill={wallFill} stroke="#4A5D78" strokeWidth="1.2" />
        <circle cx="72" cy="66" r={lumenR} fill={lumenFill} opacity="0.9" />
        <circle cx="72" cy="66" r={lumenR} fill="none" stroke="#0b121c" strokeOpacity="0.4" />
        {/* Lumen flow markers */}
        <g fill="#F3F6FA" opacity="0.55">
          <circle cx="72" cy={66 - lumenR * 0.45} r="1.6" />
          <circle cx="72" cy="66" r="1.6" />
          <circle cx="72" cy={66 + lumenR * 0.45} r="1.6" />
        </g>
        {/* Radius dimension */}
        <line x1="72" y1="66" x2={72 + lumenR} y2="66" stroke="#E8B45B" strokeWidth="1.2" />
        <circle cx="72" cy="66" r="2" fill="#E8B45B" />
        <circle cx={72 + lumenR} cy="66" r="2" fill="#E8B45B" />
        <text x="150" y="42" fontSize="10" fill="#8996A8">
          Vessel cross-section
        </text>
        <text x="150" y="58" fontSize="11" fontWeight="600" fill="#F3F6FA">
          Lumen radius
        </text>
        <text x="150" y="74" fontSize="11" fontFamily="'JetBrains Mono Variable', monospace" fill="#E8B45B">
          {radiusMm < 0.01 ? radiusMm.toExponential(1) : radiusMm.toFixed(radiusMm < 1 ? 3 : 2)} mm
        </text>
        <text x="150" y="92" fontSize="9.5" fill="#7F8EA3">
          {isResistance ? `Radius factor ×${relativeRadius.toFixed(2)}` : 'Model reference radius'}
        </text>
        <text x="150" y="108" fontSize="9" fill="#5E6B7E">
          {isCap ? 'Single-file RBC exchange' : isResistance ? 'Main site of SVR control' : 'Schematic · not to scale'}
        </text>
      </svg>
    </div>
  );
}

function VesselInspector({ selected }: { selected: string }) {
  const snapshot = useSimulationStore((s) => s.snapshot);
  const vessel = snapshot.vessels.find((v) => v.id === selected) ?? snapshot.vessels[0];
  const seg = SEGMENT_BY_ID[vessel.id];
  const radiusFactor = snapshot.parameters.arteriolarRadiusFactor;
  const relativeRadius = vessel.radiusEditable ? radiusFactor : 1;

  const dotClass =
    seg?.color === 'mixed'
      ? 'bg-[linear-gradient(90deg,#5799E8,#F06469)]'
      : seg?.color === 'arterial'
        ? 'bg-arterial'
        : 'bg-venous';

  const stats = [
    { label: 'Mean pressure', value: vessel.pressure.toFixed(1), unit: 'mmHg' },
    { label: 'Flow', value: vessel.flow.toFixed(0), unit: 'mL/s' },
    { label: 'Flow (L/min)', value: (vessel.flow * 0.06).toFixed(2), unit: 'L/min' },
    { label: 'Pressure drop', value: Math.max(0, vessel.pressureIn - vessel.pressureOut).toFixed(1), unit: 'mmHg' },
    { label: 'Resistance', value: vessel.resistanceDyn.toFixed(0), unit: 'dyn·s·cm⁻⁵' },
    { label: 'Resistance (model)', value: vessel.resistance.toFixed(4), unit: 'mmHg·s/mL' },
    { label: 'Compliance', value: vessel.compliance.toFixed(2), unit: 'mL/mmHg' },
    { label: 'Radius', value: vessel.radiusMm < 0.01 ? vessel.radiusMm.toExponential(1) : vessel.radiusMm.toFixed(vessel.radiusMm < 1 ? 3 : 2), unit: 'mm' },
  ];

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="label-caps">Vessel inspector</span>
        <InfoTip side="top">
          Vessels are not separate compartments with their own storage. Each segment divides the
          systemic or pulmonary pressure drop and resistance in fixed fractions, so the listed flows
          and pressures stay consistent with the engine’s conservation laws.
        </InfoTip>
      </div>

      <div className="mt-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={cn('size-2.5 shrink-0 rounded-full', dotClass)} />
            <h2 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-ink">{vessel.label}</h2>
          </div>
          <p className="mt-0.5 text-[11px] text-faint">{vessel.type}</p>
        </div>
        <Badge variant={vessel.circulation === 'systemic' ? 'arterial' : 'venous'}>
          {vessel.circulation}
        </Badge>
      </div>

      <div className="mt-4">
        <CrossSection vesselId={vessel.id} radiusMm={vessel.radiusMm} relativeRadius={relativeRadius} />
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4">
        {stats.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-2 border-b border-line-soft py-1.5">
            <dt className="text-[10.5px] text-faint">{row.label}</dt>
            <dd className="mono text-right text-[11px] font-medium text-ink">
              {row.value}
              <span className="ml-1 font-sans text-[9px] font-normal text-faint">{row.unit}</span>
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-3 flex items-start gap-2 rounded-lg border border-line-soft bg-surface/60 px-3 py-2.5 text-[10.5px] leading-relaxed text-muted">
        <Info className="mt-0.5 size-3.5 shrink-0 text-faint" />
        <p>
          Resistance split is fixed by vessel type. Arteriolar radius scales resistance as
          r⁻⁴ (Poiseuille). Blood viscosity scales resistance linearly. Segments carry the same flow
          in series; capillary beds exchange oxygen in the lungs and tissues.
        </p>
      </div>
    </Card>
  );
}

/* ─────────────────────────── Page ─────────────────────────── */

export function CirculationPage() {
  useDocumentTitle('Circulation');
  const [selected, setSelected] = useState('arterioles');

  return (
    <div>
      <PageHeader
        title="Circulation"
        badge={<Badge variant="venous">Coupled pulmonary + systemic circuits</Badge>}
        description="Follow blood through two series-coupled circuits. The right ventricle drives pulmonary flow; the left ventricle drives systemic flow. At steady state their average flows must agree."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="flex flex-col gap-4 xl:col-span-8">
          <Card className="overflow-hidden p-3 sm:p-4">
            <div className="mb-3 px-1">
              <FlowBalanceBanner />
            </div>
            <CirculationDiagram selected={selected} onSelect={setSelected} />
            <p className="mt-1 px-2 text-[10.5px] leading-relaxed text-faint">
              Select any vessel path or label to inspect it. Particles show direction, relative speed,
              and oxygenation coloring; they are a visualization overlay and never change flow
              calculations. {useSettingsStore.getState().reducedMotion ? '' : 'Particles pause when the simulation pauses.'}
            </p>
            <div className="px-1.5 pb-1">
              <VesselChips selected={selected} onSelect={setSelected} />
            </div>
          </Card>
        </div>

        <div className="flex flex-col gap-4 xl:col-span-4">
          <VesselInspector selected={selected} />
          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-ink">Vascular controls</h2>
                <InfoTip side="top">
                  These inputs act on the engine directly. Watch how radius, compliance, and viscosity
                  redistribute pressure and flow across both circuits.
                </InfoTip>
              </div>
            </div>
            <div className="mt-4 space-y-4">
              <ParameterSlider paramKey="arteriolarRadiusFactor" accent="arterial" compact />
              <ParameterSlider paramKey="arterialCompliance" accent="venous" compact />
              <ParameterSlider paramKey="bloodViscosity" accent="venous" compact />
              <ParameterSlider paramKey="systemicResistance" accent="arterial" compact />
              <ParameterSlider paramKey="pulmonaryResistance" accent="venous" compact />
            </div>
            <p className="mt-3 rounded-lg border border-line-soft bg-surface/60 px-3 py-2 text-[10.5px] leading-relaxed text-faint">
              Poiseuille scaling: R ∝ η / r⁴. A 10% radius decrease raises idealized resistance by
              about 52%. All other inputs stay at their current values unless you move them.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
