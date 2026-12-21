import { AnimatePresence, motion } from 'framer-motion';
import { CircleAlert, CircleCheck, Info, TriangleAlert, X } from 'lucide-react';
import { useToastStore, type ToastTone } from '@/store/useToastStore';
import { useSettingsStore } from '@/store/useSettingsStore';
import { cn } from '@/utils/cn';

const TONE_STYLES: Record<ToastTone, { border: string; icon: string; Icon: typeof Info }> = {
  info: { border: 'border-venous/35', icon: 'text-venous', Icon: Info },
  success: { border: 'border-positive/35', icon: 'text-positive', Icon: CircleCheck },
  warning: { border: 'border-warning/40', icon: 'text-warning', Icon: TriangleAlert },
  error: { border: 'border-arterial/40', icon: 'text-arterial', Icon: CircleAlert },
};

export function Toaster() {
  const toasts = useToastStore((s) => s.toasts);
  const dismiss = useToastStore((s) => s.dismiss);
  const reducedMotion = useSettingsStore((s) => s.reducedMotion);

  return (
    <div
      className="no-print pointer-events-none fixed bottom-4 right-4 z-[130] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = TONE_STYLES[toast.tone];
          const Icon = style.Icon;
          return (
            <motion.div
              key={toast.id}
              layout={!reducedMotion}
              initial={reducedMotion ? false : { opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
              transition={{ duration: reducedMotion ? 0 : 0.18 }}
              className={cn(
                'pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-[#101925] px-3.5 py-3 shadow-[0_14px_40px_rgba(0,0,0,0.5)]',
                style.border,
              )}
              role="status"
            >
              <Icon className={cn('mt-0.5 size-4 shrink-0', style.icon)} />
              <p className="flex-1 text-xs leading-relaxed text-ink">{toast.message}</p>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                aria-label="Dismiss notification"
                className="-mr-1 -mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded-md text-faint transition-colors hover:bg-card-2 hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
