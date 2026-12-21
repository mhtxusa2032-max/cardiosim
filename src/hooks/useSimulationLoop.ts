import { useEffect } from 'react';
import { useSimulationStore } from '@/store/useSimulationStore';

/**
 * Single requestAnimationFrame loop that drives the shared simulation clock.
 * Rendering frequency is independent of the engine's fixed integration step.
 */
export function useSimulationLoop(): void {
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let visible = document.visibilityState !== 'hidden';

    const frame = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (visible) useSimulationStore.getState().tick(dt);
      raf = requestAnimationFrame(frame);
    };

    const onVisibility = () => {
      visible = document.visibilityState !== 'hidden';
      last = performance.now();
    };

    raf = requestAnimationFrame(frame);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
}
