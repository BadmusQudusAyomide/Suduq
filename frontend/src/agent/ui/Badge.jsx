import { cn } from '../../lib/utils';

const variants = {
  default: 'bg-sq-accent text-sq-accent-foreground',
  outline: 'border border-sq-border text-sq-text',
  success: 'bg-sq-success/15 text-sq-success',
  warning: 'bg-sq-warning/15 text-sq-warning',
  danger: 'bg-sq-danger/15 text-sq-danger',
  muted: 'bg-sq-surface-2 text-sq-text-secondary'
};

export function Badge({ className, variant = 'default', ...props }) {
  return (
    <span
      className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', variants[variant], className)}
      {...props}
    />
  );
}
