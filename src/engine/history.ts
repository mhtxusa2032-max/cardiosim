import type { HistorySample } from './types';

/** Fixed-capacity ring buffer for simulation samples. */
export class HistoryBuffer {
  private readonly capacity: number;
  private readonly buffer: (HistorySample | null)[];
  private start = 0;
  private length = 0;

  constructor(capacity = 2500) {
    this.capacity = capacity;
    this.buffer = new Array<HistorySample | null>(capacity).fill(null);
  }

  clear(): void {
    this.start = 0;
    this.length = 0;
    this.buffer.fill(null);
  }

  push(sample: HistorySample): void {
    if (this.length < this.capacity) {
      const index = (this.start + this.length) % this.capacity;
      this.buffer[index] = sample;
      this.length++;
    } else {
      this.buffer[this.start] = sample;
      this.start = (this.start + 1) % this.capacity;
    }
  }

  get size(): number {
    return this.length;
  }

  get latest(): HistorySample | null {
    if (this.length === 0) return null;
    return this.buffer[(this.start + this.length - 1) % this.capacity];
  }

  toArray(): HistorySample[] {
    const out = new Array<HistorySample>(this.length);
    for (let i = 0; i < this.length; i++) {
      out[i] = this.buffer[(this.start + i) % this.capacity] as HistorySample;
    }
    return out;
  }

  /** Returns samples newer than `tMinusSeconds` relative to the latest sample. */
  window(tMinusSeconds: number): HistorySample[] {
    if (this.length === 0) return [];
    const latest = this.latest as HistorySample;
    const cutoff = latest.t - tMinusSeconds;
    const out: HistorySample[] = [];
    for (let i = 0; i < this.length; i++) {
      const sample = this.buffer[(this.start + i) % this.capacity] as HistorySample;
      if (sample.t >= cutoff) out.push(sample);
    }
    return out;
  }
}
