export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(
  text: string,
  filename: string,
  mime = 'text/plain;charset=utf-8',
): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function downloadJson(data: unknown, filename: string): void {
  downloadText(JSON.stringify(data, null, 2), filename, 'application/json;charset=utf-8');
}

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '';
    return String(Number(value.toFixed(6)));
  }
  const text = String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function toCsv(rows: Record<string, unknown>[] | unknown[][], headers?: string[]): string {
  if (rows.length === 0) return headers ? `${headers.join(',')}\n` : '';
  if (Array.isArray(rows[0])) {
    const matrix = rows as unknown[][];
    const head = headers ?? (matrix[0].map((_, i) => `column_${i + 1}`));
    const lines = [head.map(escapeCsvCell).join(',')];
    for (const row of matrix) lines.push(row.map(escapeCsvCell).join(','));
    return lines.join('\n') + '\n';
  }
  const objects = rows as Record<string, unknown>[];
  const keys = headers ?? Object.keys(objects[0]);
  const lines = [keys.map(escapeCsvCell).join(',')];
  for (const row of objects) lines.push(keys.map((k) => escapeCsvCell(row[k])).join(','));
  return lines.join('\n') + '\n';
}

export function downloadCsv(
  rows: Record<string, unknown>[] | unknown[][],
  filename: string,
  headers?: string[],
): void {
  downloadText(toCsv(rows, headers), filename, 'text/csv;charset=utf-8');
}

export function safeFilename(input: string): string {
  return input
    .trim()
    .replace(/[^a-zA-Z0-9-_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
    .slice(0, 64) || 'cardiosim';
}

export function parseReferenceCsv(text: string): { phase: number; value: number }[] {
  const points: { phase: number; value: number }[] = [];
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  for (const line of lines) {
    const cells = line.split(/[,;\t]/).map((c) => c.trim());
    if (cells.length < 2) continue;
    const phase = Number(cells[0]);
    const value = Number(cells[1]);
    if (!Number.isFinite(phase) || !Number.isFinite(value)) continue;
    if (phase < 0 || phase > 1) {
      // Allow time in seconds if all values exceed 1 by normalising later; skip for now.
    }
    points.push({ phase, value });
  }
  // If the first column looks like time rather than phase, normalise to 0–1.
  const maxPhase = points.reduce((m, p) => Math.max(m, p.phase), 0);
  if (maxPhase > 1.5) {
    for (const p of points) p.phase = p.phase / maxPhase;
  }
  return points
    .filter((p) => p.phase >= 0 && p.phase <= 1)
    .sort((a, b) => a.phase - b.phase);
}
