import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium leading-4 tracking-[0.02em] whitespace-nowrap [&_svg]:size-3',
  {
    variants: {
      variant: {
        neutral: 'border-line bg-card-2 text-muted',
        arterial: 'border-arterial/25 bg-arterial/10 text-[#ff9b9f]',
        venous: 'border-venous/25 bg-venous/10 text-[#8fc0f5]',
        success: 'border-positive/25 bg-positive/10 text-positive',
        warning: 'border-warning/25 bg-warning/10 text-warning',
        violet: 'border-violet/25 bg-violet/10 text-[#b9adf2]',
        outline: 'border-line bg-transparent text-muted',
        solid: 'border-ink bg-ink text-canvas',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
