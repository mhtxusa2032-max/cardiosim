import type { ModelFidelity } from '@/engine/types';

export function modelLabel(fidelity: ModelFidelity): string {
  return fidelity === 'coupled'
    ? 'Level 2 · Coupled four-chamber 0D model · RK4'
    : 'Level 1 · Lumped 0D model · RK4';
}
