import { useState } from 'react';
import {
  Database,
  GitCompareArrows,
  LineChart,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives';
import { ComparisonPanel } from '@/components/analysis/ComparisonPanel';
import { useSimulationStore } from '@/store/useSimulationStore';
import { useDocumentTitle } from '@/hooks/useSimulationHistory';
import { LiveDataTab } from './data-studio/LiveDataTab';
import { GraphLibraryTab } from './data-studio/GraphLibraryTab';
import { SweepSensitivityTab } from './data-studio/SweepSensitivityTab';
import { ReferenceValidationTab } from './data-studio/ReferenceValidationTab';

export function DataStudioPage() {
  useDocumentTitle('Data Studio');
  const [tab, setTab] = useState('live');
  const trayLength = useSimulationStore((s) => s.compareTray.length);

  return (
    <div>
      <PageHeader
        title="Data Studio"
        badge={<Badge variant="venous">Analysis workspace</Badge>}
        description="Inspect structured engine output, build graphs from real simulations, sweep parameters, rank local sensitivities, validate against reference data, and compare up to three states."
      />

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="live">
            <Database />
            Live data
          </TabsTrigger>
          <TabsTrigger value="graphs">
            <LineChart />
            Graph library
          </TabsTrigger>
          <TabsTrigger value="analysis">
            <SlidersHorizontal />
            Sweep &amp; sensitivity
          </TabsTrigger>
          <TabsTrigger value="validation">
            <Upload />
            Reference validation
          </TabsTrigger>
          <TabsTrigger value="compare">
            <GitCompareArrows />
            Compare ({trayLength}/3)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="live">
          <LiveDataTab />
        </TabsContent>
        <TabsContent value="graphs">
          <GraphLibraryTab />
        </TabsContent>
        <TabsContent value="analysis">
          <SweepSensitivityTab />
        </TabsContent>
        <TabsContent value="validation">
          <ReferenceValidationTab />
        </TabsContent>
        <TabsContent value="compare">
          <ComparisonPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
