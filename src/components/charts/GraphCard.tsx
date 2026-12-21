import * as React from 'react';
import { Download, FileImage, ImageDown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { PlotlyChart, Plotly, type PlotlyLayout, type PlotlyTrace } from './PlotlyChart';
import { downloadCsv, safeFilename } from '@/utils/download';
import { toast } from '@/store/useToastStore';
import { cn } from '@/utils/cn';

interface GraphCardProps {
  title: string;
  description?: string;
  data: PlotlyTrace[];
  layout: PlotlyLayout;
  height?: number;
  className?: string;
  chartClassName?: string;
  filename?: string;
  csvRows?: Record<string, unknown>[] | unknown[][];
  csvFilename?: string;
  csvHeaders?: string[];
  badge?: React.ReactNode;
  headerRight?: React.ReactNode;
  footer?: React.ReactNode;
  ariaLabel?: string;
}

export function GraphCard({
  title,
  description,
  data,
  layout,
  height = 260,
  className,
  chartClassName,
  filename,
  csvRows,
  csvFilename,
  csvHeaders,
  badge,
  headerRight,
  footer,
  ariaLabel,
}: GraphCardProps) {
  const chartRef = React.useRef<HTMLDivElement | null>(null);
  const baseName = safeFilename(filename ?? title);

  const handlePng = async () => {
    const el = chartRef.current;
    if (!el) return;
    try {
      await Plotly.downloadImage(el, {
        format: 'png',
        filename: `${baseName}-cardiosim`,
        width: 1400,
        height: Math.max(700, Math.round((1400 * height) / 620)),
        scale: 2,
      });
    } catch {
      toast.error('Could not export the graph image.');
    }
  };

  const handleCsv = () => {
    if (!csvRows || csvRows.length === 0) {
      toast.warning('No data rows are available to export yet.');
      return;
    }
    downloadCsv(csvRows, `${safeFilename(csvFilename ?? baseName)}.csv`, csvHeaders);
    toast.success('CSV data exported.');
  };

  return (
    <Card className={cn('flex flex-col overflow-hidden', className)}>
      <CardHeader className="pb-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>{title}</CardTitle>
            {badge}
          </div>
          {description ? <CardDescription>{description}</CardDescription> : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {headerRight}
          {csvRows ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="iconSm" onClick={handleCsv} aria-label="Export CSV">
                  <Download />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Export plotted data as CSV</TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="ghost" size="iconSm" onClick={handlePng} aria-label="Export PNG">
                <ImageDown />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Export graph as PNG</TooltipContent>
          </Tooltip>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-3 pb-3 pt-1">
        <PlotlyChart
          data={data}
          layout={{ ...layout, height }}
          ariaLabel={ariaLabel ?? `${title} chart`}
          containerRef={chartRef}
          fallbackHeight={height}
          className={chartClassName}
        />
        {footer ? <div className="mt-2 px-2 text-[11px] leading-relaxed text-faint">{footer}</div> : null}
      </CardContent>
    </Card>
  );
}

export { FileImage };
