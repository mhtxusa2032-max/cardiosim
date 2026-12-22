import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useOutlet } from 'react-router';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { TopToolbar } from './TopToolbar';
import { SaveStateDialog } from './SaveStateDialog';
import { Toaster } from './Toaster';
import { useSimulationLoop } from '@/hooks/useSimulationLoop';
import { useNotebookStore } from '@/store/useNotebookStore';
import { applySettingsToDocument, useSettingsStore } from '@/store/useSettingsStore';
import { useSimulationStore } from '@/store/useSimulationStore';
import { toast } from '@/store/useToastStore';
import { readShareStateFromSearch, shareScenarioName } from '@/utils/shareState';

export function AppShell() {
  useSimulationLoop();
  const location = useLocation();
  const navigate = useNavigate();
  const outlet = useOutlet();
  const consumedShareRef = useRef(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const notebookLoaded = useNotebookStore((s) => s.loaded);
  const loadNotebook = useNotebookStore((s) => s.load);

  const reducedMotion = useSettingsStore((s) => s.reducedMotion);
  const highContrast = useSettingsStore((s) => s.highContrast);
  const graphTextScale = useSettingsStore((s) => s.graphTextScale);
  const renderQuality = useSettingsStore((s) => s.renderQuality);

  useEffect(() => {
    if (!notebookLoaded) void loadNotebook();
  }, [notebookLoaded, loadNotebook]);

  // Apply a shared state link once, then remove the token from the address bar.
  useEffect(() => {
    if (consumedShareRef.current) return;
    consumedShareRef.current = true;
    const { found, config, remainingSearch } = readShareStateFromSearch(location.search);
    if (!found) return;
    navigate(
      { pathname: location.pathname, search: remainingSearch, hash: location.hash },
      { replace: true },
    );
    if (!config) {
      toast.error('This shared state link is not valid. The simulation stays at its current state.');
      return;
    }
    useSimulationStore.getState().loadConfiguration(config, { silent: true });
    toast.success(`Shared state loaded: ${shareScenarioName(config.scenarioId)}.`);
  }, [location.hash, location.pathname, location.search, navigate]);

  useEffect(() => {
    applySettingsToDocument(useSettingsStore.getState());
  }, [reducedMotion, highContrast, graphTextScale, renderQuality]);

  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only z-[200] rounded-lg bg-ink px-4 py-2 text-sm font-medium text-canvas focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to main content
      </a>

      {/* Desktop sidebar */}
      <div className="fixed inset-y-0 left-0 z-50 hidden lg:block">
        <Sidebar />
      </div>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-[110] lg:hidden">
            <motion.button
              type="button"
              aria-label="Close navigation"
              className="absolute inset-0 bg-black/65"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reducedMotion ? 0 : 0.18 }}
              onClick={() => setMobileOpen(false)}
            />
            <motion.div
              className="absolute inset-y-0 left-0 shadow-2xl"
              initial={reducedMotion ? false : { x: -260 }}
              animate={{ x: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { x: -260 }}
              transition={{ duration: reducedMotion ? 0 : 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <Sidebar onNavigate={() => setMobileOpen(false)} onClose={() => setMobileOpen(false)} />
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <div className="flex min-h-screen flex-col lg:pl-[240px]">
        <TopToolbar onOpenMenu={() => setMobileOpen(true)} onOpenSave={() => setSaveOpen(true)} />
        <main id="main-content" className="workstation-bg flex-1">
          <div className="mx-auto w-full max-w-[1680px] px-4 pb-10 pt-5 sm:px-6 lg:px-7 lg:pb-12 lg:pt-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                transition={{ duration: reducedMotion ? 0 : 0.18, ease: [0.2, 0.8, 0.2, 1] }}
              >
                {outlet}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>

      <SaveStateDialog open={saveOpen} onOpenChange={setSaveOpen} />
      <Toaster />
      {mobileOpen ? (
        <button
          type="button"
          className="sr-only"
          onClick={() => setMobileOpen(false)}
          aria-label="Dismiss navigation"
        >
          <X />
        </button>
      ) : null}
    </div>
  );
}
