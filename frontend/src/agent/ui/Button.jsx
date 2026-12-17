import { Slot } from '@radix-ui/react-slot';
import { forwardRef } from 'react';
import { cn } from '../../lib/utils';

const variants = {
  default: 'bg-sq-accent text-sq-accent-foreground hover:opacity-90',
  outline: 'border border-sq-border bg-transparent text-sq-text hover:bg-sq-surface-2',
  ghost: 'bg-transparent text-sq-text hover:bg-sq-surface-2',
  destructive: 'bg-sq-danger text-white hover:opacity-90',
  subtle: 'bg-sq-surface-2 text-sq-text hover:bg-sq-surface'
};

const sizes = {
  default: 'h-11 px-4',
  sm: 'h-9 px-3 text-sm',
  lg: 'h-12 px-6 text-base',
  icon: 'h-11 w-11'
};

export function Button({ className, variant = 'default', size = 'default', asChild = false, ...props }) {
  const Component = asChild ? Slot : 'button';

  return (
    <Component
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sq-accent focus-visible:ring-offset-2 focus-visible:ring-offset-sq-bg disabled:pointer-events-none disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    />
  );
}

export const IconButton = forwardRef(function IconButton({ className, label, ...props }, ref) {
  return (
    <Button
      ref={ref}
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      className={cn('shrink-0', className)}
      {...props}
    />
  );
});
