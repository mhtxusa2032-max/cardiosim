import { BrowserRouter, Link, Route, Routes } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { OverviewPage } from '@/pages/OverviewPage';
import { HeartLabPage } from '@/pages/HeartLabPage';
import { CirculationPage } from '@/pages/CirculationPage';
import { HemodynamicsPage } from '@/pages/HemodynamicsPage';
import { ElectricalPage } from '@/pages/ElectricalPage';
import { OxygenPage } from '@/pages/OxygenPage';
import { AutonomicPage } from '@/pages/AutonomicPage';
import { ExperimentsPage } from '@/pages/ExperimentsPage';
import { DataStudioPage } from '@/pages/DataStudioPage';
import { NotebookPage } from '@/pages/NotebookPage';
import { EquationsPage } from '@/pages/EquationsPage';
import { SettingsPage } from '@/pages/SettingsPage';

function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <Card className="flex max-w-md flex-col items-center px-6 py-12 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl border border-line bg-card-2 text-muted">
          <Compass className="size-5" />
        </div>
        <p className="label-caps mt-4">404</p>
        <h1 className="mt-2 text-[22px] font-semibold tracking-[-0.025em] text-ink">Page not found</h1>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          This laboratory page does not exist. Return to the overview to continue exploring the
          simulated circulation.
        </p>
        <Link to="/" className="mt-5">
          <Button size="sm" className="h-9">
            Back to overview
          </Button>
        </Link>
      </Card>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <TooltipProvider delayDuration={220} skipDelayDuration={120}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/heart-lab" element={<HeartLabPage />} />
            <Route path="/circulation" element={<CirculationPage />} />
            <Route path="/hemodynamics" element={<HemodynamicsPage />} />
            <Route path="/electrical" element={<ElectricalPage />} />
            <Route path="/oxygen" element={<OxygenPage />} />
            <Route path="/autonomic" element={<AutonomicPage />} />
            <Route path="/experiments" element={<ExperimentsPage />} />
            <Route path="/data-studio" element={<DataStudioPage />} />
            <Route path="/notebook" element={<NotebookPage />} />
            <Route path="/equations" element={<EquationsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </TooltipProvider>
    </BrowserRouter>
  );
}
