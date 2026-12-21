import { useSimulationStore } from '@/store/useSimulationStore';
import { DEFAULT_PARAMETERS, PARAMETER_DEFS } from '@/engine/parameters';
import type { ParameterKey } from '@/engine/types';
import { LabeledSlider } from './LabeledSlider';

export function ParameterSlider({
  paramKey,
  compact = false,
  accent = 'venous',
  showReset = true,
  className,
}: {
  paramKey: ParameterKey;
  compact?: boolean;
  accent?: 'arterial' | 'venous' | 'positive' | 'neutral';
  showReset?: boolean;
  className?: string;
}) {
  const def = PARAMETER_DEFS[paramKey];
  const value = useSimulationStore((s) => s.params[paramKey]) as number;
  const updateParameters = useSimulationStore((s) => s.updateParameters);
  const resetParameter = useSimulationStore((s) => s.resetParameter);
  const defaultValue = DEFAULT_PARAMETERS[paramKey] as number;
  return (
    <LabeledSlider
      label={def.label}
      value={value}
      min={def.min}
      max={def.max}
      step={def.step}
      unit={def.unit}
      digits={def.digits ?? 2}
      description={def.description}
      defaultValue={defaultValue}
      baselineValue={defaultValue}
      onChange={(next) =>
        updateParameters(
          { [paramKey]: next } as Record<string, number>,
          { historyKey: `param-${paramKey}` },
        )
      }
      onReset={showReset ? () => resetParameter(paramKey) : undefined}
      compact={compact}
      accent={accent}
      className={className}
    />
  );
}
