import { cn } from '../../lib/utils';

export function Input({ className, type = 'text', ...props }) {
  return (
    <input
      type={type}
      className={cn(
        'flex h-11 w-full rounded-xl border border-sq-border bg-sq-surface px-3 py-2 text-sm text-sq-text placeholder:text-sq-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sq-accent disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }) {
  return (
    <textarea
      className={cn(
        'flex min-h-[100px] w-full rounded-xl border border-sq-border bg-sq-surface px-3 py-2 text-sm text-sq-text placeholder:text-sq-text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sq-accent disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  );
}

export function Select({ className, children, ...props }) {
  return (
    <select
      className={cn(
        'flex h-11 w-full rounded-xl border border-sq-border bg-sq-surface px-3 py-2 text-sm text-sq-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sq-accent disabled:opacity-50',
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({ className, ...props }) {
  return <label className={cn('text-sm font-medium text-sq-text', className)} {...props} />;
}
