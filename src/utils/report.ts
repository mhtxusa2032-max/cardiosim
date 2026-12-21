import { jsPDF } from 'jspdf';
import type { NotebookEntry } from '@/types/notebook';
import type { CycleWaveforms } from '@/engine/types';
import { describeChanges } from '@/data/experiments';
import { DEFAULT_PARAMETERS } from '@/engine/parameters';
import { EQUATION_BY_ID } from '@/data/equations';
import { METRIC_DEFINITIONS, type MetricKey } from '@/engine/analysis';
import { downloadCsv, downloadJson, safeFilename } from './download';

const INK: [number, number, number] = [21, 30, 43];
const MUTED: [number, number, number] = [86, 98, 116];
const ARTERIAL: [number, number, number] = [224, 84, 90];
const VENOUS: [number, number, number] = [62, 124, 199];
const POSITIVE: [number, number, number] = [31, 150, 120];
const GRID: [number, number, number] = [222, 228, 236];

const REPORT_METRICS: MetricKey[] = [
  'heartRate',
  'strokeVolume',
  'cardiacOutput',
  'ejectionFraction',
  'sbp',
  'dbp',
  'map',
  'pulsePressure',
  'edv',
  'esv',
  'strokeWork',
  'svrCalculated',
  'do2',
  'caO2',
  'oer',
  'svO2',
];

export function notebookEntryCsvRows(entry: NotebookEntry): Record<string, unknown>[] {
  if (entry.deltas.length > 0) {
    return entry.deltas.map((d) => ({
      metric: d.metric,
      label: d.label,
      unit: d.unit,
      baseline: Number(d.baseline.toFixed(5)),
      experimental: Number(d.experimental.toFixed(5)),
      absolute_change: Number(d.absolute.toFixed(5)),
      percent_change: Number(d.percent.toFixed(3)),
    }));
  }
  return REPORT_METRICS.map((key) => {
    const def = METRIC_DEFINITIONS[key];
    return {
      metric: key,
      label: def.label,
      unit: def.unit,
      value: Number(def.accessor(entry.result).toFixed(5)),
    };
  });
}

export function downloadNotebookJson(entry: NotebookEntry): void {
  downloadJson(
    {
      schemaVersion: 1,
      app: 'CardioSim',
      exportedAt: new Date().toISOString(),
      disclaimer: 'Educational 0D model. Simulated outputs are not clinical measurements.',
      entry,
    },
    `cardiosim-${safeFilename(entry.title)}.json`,
  );
}

export function downloadNotebookCsv(entry: NotebookEntry): void {
  downloadCsv(notebookEntryCsvRows(entry), `cardiosim-${safeFilename(entry.title)}.csv`);
}

/* ─────────────────────────── PDF drawing helpers ─────────────────────────── */

type Series = {
  label: string;
  x: number[];
  y: number[];
  color: [number, number, number];
  dashed?: boolean;
};

function drawPlot(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
  series: Series[],
  xLabel: string,
  yLabel: string,
): void {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(214, 222, 232);
  doc.setLineWidth(0.6);
  doc.roundedRect(x, y, w, h, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...INK);
  doc.text(title, x + 7, y + 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...MUTED);
  doc.text(yLabel, x + 7, y + 19);

  const px = x + 30;
  const py = y + 25;
  const pw = w - 40;
  const ph = h - 47;

  const valid = series.filter((s) => s.x.length > 1 && s.y.length > 1);
  if (valid.length === 0) {
    doc.text('No waveform data attached.', px + 4, py + ph / 2);
    return;
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const s of valid) {
    for (let i = 0; i < s.x.length; i++) {
      const xv = s.x[i];
      const yv = s.y[i];
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      if (xv < minX) minX = xv;
      if (xv > maxX) maxX = xv;
      if (yv < minY) minY = yv;
      if (yv > maxY) maxY = yv;
    }
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) return;
  if (maxX - minX < 1e-9) maxX = minX + 1;
  const yPad = (maxY - minY) * 0.08 || 1;
  minY -= yPad;
  maxY += yPad;

  const toX = (v: number) => px + ((v - minX) / (maxX - minX)) * pw;
  const toY = (v: number) => py + ph - ((v - minY) / (maxY - minY)) * ph;

  // Grid and y labels
  doc.setDrawColor(...GRID);
  doc.setLineWidth(0.4);
  doc.setFontSize(5.8);
  doc.setTextColor(...MUTED);
  for (let g = 0; g <= 3; g++) {
    const gy = py + (ph * g) / 3;
    doc.line(px, gy, px + pw, gy);
    const val = maxY - ((maxY - minY) * g) / 3;
    doc.text(val.toFixed(Math.abs(maxY) >= 100 ? 0 : 1), px - 3, gy + 2, { align: 'right' });
  }
  doc.setDrawColor(150, 162, 180);
  doc.setLineWidth(0.5);
  doc.line(px, py, px, py + ph);
  doc.line(px, py + ph, px + pw, py + ph);

  // Series
  for (const s of valid) {
    doc.setDrawColor(...s.color);
    doc.setLineWidth(1);
    if (s.dashed && typeof doc.setLineDashPattern === 'function') doc.setLineDashPattern([2, 2], 0);
    else if (typeof doc.setLineDashPattern === 'function') doc.setLineDashPattern([], 0);
    const n = s.x.length;
    const stride = Math.max(1, Math.ceil(n / 180));
    let prevX: number | null = null;
    let prevY: number | null = null;
    for (let i = 0; i < n; i += stride) {
      const xv = s.x[i];
      const yv = s.y[i];
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      const cx = toX(xv);
      const cy = toY(yv);
      if (prevX !== null && prevY !== null) doc.line(prevX, prevY, cx, cy);
      prevX = cx;
      prevY = cy;
    }
    // Always connect the last point.
    const lx = s.x[n - 1];
    const ly = s.y[n - 1];
    if (prevX !== null && prevY !== null && Number.isFinite(lx) && Number.isFinite(ly)) {
      doc.line(prevX, prevY, toX(lx), toY(ly));
    }
  }
  if (typeof doc.setLineDashPattern === 'function') doc.setLineDashPattern([], 0);

  // X label and legend
  doc.setFontSize(5.8);
  doc.setTextColor(...MUTED);
  doc.text(xLabel, px, y + h - 8);
  let legendX = px + pw;
  for (let i = valid.length - 1; i >= 0; i--) {
    const s = valid[i];
    const labelW = doc.getTextWidth(s.label);
    legendX -= labelW + 11;
    doc.setDrawColor(...s.color);
    doc.setLineWidth(1.1);
    doc.line(legendX, y + h - 10, legendX + 7, y + h - 10);
    doc.setTextColor(...MUTED);
    doc.text(s.label, legendX + 9, y + h - 8);
  }
}

/* ─────────────────────────── PDF report ─────────────────────────── */

export function downloadNotebookPdf(entry: NotebookEntry): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = 595.28;
  const pageH = 841.89;
  const margin = 44;
  const contentW = pageW - margin * 2;
  let y = 0;

  const ensure = (needed: number) => {
    if (y + needed > pageH - 52) {
      doc.addPage();
      y = margin;
    }
  };

  const section = (title: string) => {
    ensure(28);
    y += 6;
    doc.setFillColor(...ARTERIAL);
    doc.rect(margin, y - 8.5, 3, 11, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...INK);
    doc.text(title.toUpperCase(), margin + 9, y);
    y += 16;
  };

  const paragraph = (text: string, color: [number, number, number] = [55, 65, 82]) => {
    if (!text || !text.trim()) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.2);
    doc.setTextColor(...color);
    const blocks = text.split('\n');
    for (const block of blocks) {
      if (!block.trim()) {
        y += 4;
        continue;
      }
      const lines = doc.splitTextToSize(block, contentW) as string[];
      for (const line of lines) {
        ensure(13);
        doc.text(line, margin, y);
        y += 12.4;
      }
    }
    y += 4;
  };

  const labeled = (label: string, value: string) => {
    if (!value || !value.trim()) return;
    const lines = doc.splitTextToSize(value, contentW - 112) as string[];
    const height = Math.max(13, lines.length * 11.8 + 2);
    ensure(height + 2);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...MUTED);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(45, 55, 70);
    lines.forEach((line, i) => doc.text(line, margin + 108, y + i * 11.8));
    y += height;
  };

  /* Header band */
  doc.setFillColor(9, 13, 20);
  doc.rect(0, 0, pageW, 96, 'F');
  doc.setFillColor(...ARTERIAL);
  doc.rect(0, 94, pageW, 2.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(143, 190, 242);
  doc.text('CARDIOSIM · RESEARCH RECORD', margin, 28);
  doc.setFontSize(18);
  doc.setTextColor(243, 246, 250);
  const titleLines = doc.splitTextToSize(entry.title, contentW) as string[];
  doc.text(titleLines.slice(0, 2), margin, 52);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(160, 174, 194);
  const date = new Date(entry.createdAt).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
  doc.text(
    `${entry.kind.toUpperCase()}  ·  ${date}  ·  ${entry.model}`,
    margin,
    82,
  );
  y = 118;

  /* Tags */
  if (entry.tags.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`Tags: ${entry.tags.join(', ')}`, margin, y);
    y += 14;
  }

  section('Research question & hypothesis');
  labeled('Question', entry.question);
  labeled('Hypothesis', entry.hypothesis);
  y += 3;

  section('Variables');
  labeled('Independent', entry.independentVariable);
  labeled('Dependent', entry.dependentVariable);
  labeled('Controlled', entry.controlledVariables);
  y += 3;

  section('Model configuration');
  const fidelity = entry.experimentalConfig.fidelity;
  labeled('Model', `${entry.model} · fidelity: ${fidelity} · scenario: ${entry.experimentalConfig.scenarioId ?? 'custom'}`);
  const experimentalChanges = describeChanges(DEFAULT_PARAMETERS, entry.experimentalConfig.params);
  labeled(
    'Experimental inputs',
    experimentalChanges.length > 0
      ? experimentalChanges
          .map((c) => `${c.label}: ${c.from} → ${c.to}${c.unit ? ` ${c.unit}` : ''}`)
          .join('; ')
      : 'All inputs at resting baseline defaults.',
  );
  if (entry.baselineConfig) {
    const baselineChanges = describeChanges(DEFAULT_PARAMETERS, entry.baselineConfig.params);
    labeled(
      'Baseline inputs',
      baselineChanges.length > 0
        ? baselineChanges
            .map((c) => `${c.label}: ${c.from} → ${c.to}${c.unit ? ` ${c.unit}` : ''}`)
            .join('; ')
        : 'All inputs at resting baseline defaults.',
    );
  } else if (entry.changes.length > 0) {
    labeled(
      'Changed inputs',
      entry.changes.map((c) => `${c.label}: ${c.from} → ${c.to} ${c.unit}`).join('; '),
    );
  }
  y += 3;

  section('Observed results');
  if (entry.deltas.length > 0) {
    const cols = [
      { label: 'Metric', w: 148, align: 'left' as const },
      { label: 'Baseline', w: 88, align: 'right' as const },
      { label: 'Experimental', w: 96, align: 'right' as const },
      { label: 'Change', w: 86, align: 'right' as const },
      { label: '% change', w: contentW - 148 - 88 - 96 - 86, align: 'right' as const },
    ];
    ensure(26);
    doc.setFillColor(238, 242, 247);
    doc.rect(margin, y - 10, contentW, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...MUTED);
    let cx = margin + 4;
    for (const col of cols) {
      const tx = col.align === 'right' ? cx + col.w - 8 : cx;
      doc.text(col.label, tx, y, { align: col.align });
      cx += col.w;
    }
    y += 12;
    for (const d of entry.deltas) {
      ensure(14);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(45, 55, 70);
      const cells = [
        `${d.label} (${d.unit})`,
        d.baseline.toLocaleString('en-US', { minimumFractionDigits: d.digits, maximumFractionDigits: d.digits }),
        d.experimental.toLocaleString('en-US', { minimumFractionDigits: d.digits, maximumFractionDigits: d.digits }),
        `${d.absolute >= 0 ? '+' : '−'}${Math.abs(d.absolute).toFixed(Math.min(2, d.digits))}`,
        `${d.percent >= 0 ? '+' : '−'}${Math.abs(d.percent).toFixed(1)}%`,
      ];
      cx = margin + 4;
      cells.forEach((cell, i) => {
        const col = cols[i];
        const tx = col.align === 'right' ? cx + col.w - 8 : cx;
        doc.text(cell, tx, y, { align: col.align });
        cx += col.w;
      });
      doc.setDrawColor(232, 237, 243);
      doc.setLineWidth(0.4);
      doc.line(margin, y + 4, margin + contentW, y + 4);
      y += 13;
    }
    y += 4;
  } else {
    ensure(20);
    doc.setFillColor(238, 242, 247);
    doc.rect(margin, y - 10, contentW, 16, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...MUTED);
    const half = REPORT_METRICS.length / 2;
    for (let i = 0; i < REPORT_METRICS.length; i++) {
      const key = REPORT_METRICS[i];
      const def = METRIC_DEFINITIONS[key];
      const col = i < half ? 0 : 1;
      const row = i % half;
      const ry = y + 8 + row * 13;
      if (i === 0 || i === half) ensure(half * 13 + 16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.3);
      doc.setTextColor(60, 72, 90);
      const lx = margin + 4 + col * (contentW / 2);
      doc.text(`${def.label} (${def.unit})`, lx, ry);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...INK);
      doc.text(
        def.accessor(entry.result).toLocaleString('en-US', {
          minimumFractionDigits: def.digits,
          maximumFractionDigits: def.digits,
        }),
        lx + contentW / 2 - 14,
        ry,
        { align: 'right' },
      );
    }
    y += half * 13 + 12;
  }

  section('Graph attachments');
  const wf: CycleWaveforms | undefined = entry.waveforms;
  const baseWf = entry.baselineWaveforms;
  if (wf && wf.cycleFraction.length > 1) {
    const halfW = (contentW - 14) / 2;
    const plotH = 132;
    // Row 1: pressures + volume
    ensure(plotH + 10);
    drawPlot(
      doc,
      margin,
      y,
      halfW,
      plotH,
      'Pressure over one cycle',
      [
        { label: 'LV', x: wf.cycleFraction, y: wf.pLv, color: [242, 143, 147] },
        ...(baseWf ? [{ label: 'Baseline', x: baseWf.cycleFraction, y: baseWf.pLv, color: [150, 160, 175] as [number, number, number], dashed: true }] : []),
        { label: 'Aorta', x: wf.cycleFraction, y: wf.pAorta, color: ARTERIAL },
      ],
      'Cycle phase (0–1)',
      'Pressure (mmHg)',
    );
    drawPlot(
      doc,
      margin + halfW + 14,
      y,
      halfW,
      plotH,
      'LV volume over one cycle',
      [
        ...(baseWf ? [{ label: 'Baseline', x: baseWf.cycleFraction, y: baseWf.vLv, color: [150, 160, 175] as [number, number, number], dashed: true }] : []),
        { label: 'LV volume', x: wf.cycleFraction, y: wf.vLv, color: VENOUS },
      ],
      'Cycle phase (0–1)',
      'Volume (mL)',
    );
    y += plotH + 8;
    // Row 2: PV loop + ECG
    ensure(plotH + 10);
    drawPlot(
      doc,
      margin,
      y,
      halfW,
      plotH,
      'Pressure–volume loop',
      [
        ...(baseWf ? [{ label: 'Baseline', x: baseWf.vLv, y: baseWf.pLv, color: [150, 160, 175] as [number, number, number], dashed: true }] : []),
        { label: 'Current', x: wf.vLv, y: wf.pLv, color: ARTERIAL },
      ],
      'LV volume (mL)',
      'LV pressure (mmHg)',
    );
    drawPlot(
      doc,
      margin + halfW + 14,
      y,
      halfW,
      plotH,
      'Synthetic ECG',
      [{ label: 'ECG', x: wf.cycleFraction, y: wf.ecg, color: POSITIVE }],
      'Cycle phase (0–1)',
      'Amplitude (mV)',
    );
    y += plotH + 12;
  } else {
    paragraph('No waveform attachment is stored for this entry.');
  }

  section('Interpretation');
  paragraph(entry.interpretation);

  section('Limitations');
  paragraph(entry.limitations);

  section('Conclusion & notes');
  paragraph(entry.conclusion || 'No conclusion was written for this record.', entry.conclusion ? [55, 65, 82] : MUTED);
  if (entry.notes.trim()) paragraph(entry.notes);

  if (entry.equations.length > 0) {
    section('Equations used');
    paragraph(
      entry.equations
        .map((id) => {
          const eq = EQUATION_BY_ID[id];
          return eq ? `• ${eq.title} — ${eq.expression}` : `• ${id}`;
        })
        .join('\n'),
    );
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(214, 222, 232);
    doc.setLineWidth(0.5);
    doc.line(margin, pageH - 36, pageW - margin, pageH - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...MUTED);
    doc.text(
      'CardioSim · Educational 0D model · Simulated values are not clinical measurements.',
      margin,
      pageH - 24,
    );
    doc.text(`Page ${p} of ${pages}`, pageW - margin, pageH - 24, { align: 'right' });
  }

  doc.save(`cardiosim-${safeFilename(entry.title)}.pdf`);
}

