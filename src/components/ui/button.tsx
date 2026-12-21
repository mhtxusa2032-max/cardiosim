import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[background-color,border-color,color,opacity,transform] duration-150 active:translate-y-px disabled:pointer-events-none disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-venous focus-visible:ring-offset-2 focus-visible:ring-offset-canvas [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-ink text-canvas hover:bg-white',
        secondary:
          'border border-line bg-card-2 text-ink hover:border-[#34445a] hover:bg-[#202d40]',
        outline:
          'border border-line bg-transparent text-ink hover:border-[#3a4b63] hover:bg-card',
        ghost: 'text-muted hover:bg-card-2 hover:text-ink',
        destructive:
          'border border-arterial/35 bg-arterial/10 text-[#ff8f93] hover:bg-arterial/20',
        success:
          'border border-positive/35 bg-positive/10 text-positive hover:bg-positive/20',
        link: 'text-venous underline-offset-4 hover:underline',
      },
      size: {
        sm: 'h-8 px-3 text-xs [&_svg]:size-3.5',
        default: 'h-10 px-4 [&_svg]:size-4',
        lg: 'h-11 px-5 text-[15px] [&_svg]:size-4',
        icon: 'h-9 w-9 [&_svg]:size-4',
        iconSm: 'h-8 w-8 [&_svg]:size-3.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = 'button', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export { buttonVariants };
