import { cn } from '../../lib/utils';

export function Progress({ value = 0, className, barClassName }) {
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-sq-surface-2', className)}>
      <div
        className={cn('h-full rounded-full bg-sq-accent transition-all duration-200', barClassName)}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-lg bg-sq-surface-2', className)} />;
}

export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-sq-border px-6 py-12 text-center">
      {Icon ? (
        <div className="grid h-12 w-12 place-items-center rounded-full bg-sq-surface-2 text-sq-text-secondary">
          <Icon size={20} />
        </div>
      ) : null}
      <div className="space-y-1">
        <p className="font-medium text-sq-text">{title}</p>
        {description ? <p className="max-w-sm text-sm text-sq-text-secondary">{description}</p> : null}
      </div>
      {action}
    </div>
  );
}

export function Avatar({ name, className }) {
  const initials = (name || '?')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div
      className={cn(
        'grid h-9 w-9 shrink-0 place-items-center rounded-full bg-sq-accent text-sm font-semibold text-sq-accent-foreground',
        className
      )}
    >
      {initials}
    </div>
  );
}

export function Stat({ label, value, hint }) {
  return (
    <div className="rounded-xl border border-sq-border bg-sq-surface-2 px-4 py-3">
      <p className="text-xs text-sq-text-muted">{label}</p>
      <p className="text-xl font-semibold text-sq-text">{value}</p>
      {hint ? <p className="text-xs text-sq-text-muted">{hint}</p> : null}
    </div>
  );
}

export function Kbd({ children }) {
  return (
    <kbd className="rounded-md border border-sq-border bg-sq-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-sq-text-secondary">
      {children}
    </kbd>
  );
}

export function Stepper({ steps, current }) {
  return (
    <div className="flex items-center gap-2">
      {steps.map((step, index) => (
        <div key={step} className="flex items-center gap-2">
          <div
            className={cn(
              'grid h-7 w-7 place-items-center rounded-full text-xs font-semibold',
              index === current
                ? 'bg-sq-accent text-sq-accent-foreground'
                : index < current
                  ? 'bg-sq-success/20 text-sq-success'
                  : 'bg-sq-surface-2 text-sq-text-muted'
            )}
          >
            {index + 1}
          </div>
          {index < steps.length - 1 ? <div className="h-px w-6 bg-sq-border" /> : null}
        </div>
      ))}
    </div>
  );
}
