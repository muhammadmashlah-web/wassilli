import { useEffect, useId, type ReactNode, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, forwardRef } from 'react';
import { AlertTriangle, CheckCircle2, Info, Loader2, X, XCircle } from 'lucide-react';
import { cn } from '@/utils/format';
import { Button } from './Button';

export { Button } from './Button';

export function Card({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('card', className)} {...rest}>
      {children}
    </div>
  );
}

export function Field({ label, error, hint, children, htmlFor, optional }: { label?: string; error?: string; hint?: string; children: ReactNode; htmlFor?: string; optional?: boolean }) {
  return (
    <div className="space-y-1">
      {label && (
        <label className="label" htmlFor={htmlFor}>
          {label} {optional && <span className="font-normal text-muted">(اختياري)</span>}
        </label>
      )}
      {children}
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-[13px] text-danger">
          <XCircle className="size-3.5 shrink-0" aria-hidden /> {error}
        </p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label?: string; error?: string; hint?: string; optional?: boolean };
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({ label, error, hint, optional, className, id, ...rest }, ref) {
  const gen = useId();
  const iid = id || gen;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={iid} optional={optional}>
      <input ref={ref} id={iid} aria-invalid={!!error || undefined} className={cn('input', error && 'border-danger focus:border-danger focus:ring-danger/15', className)} {...rest} />
    </Field>
  );
});

type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; error?: string; hint?: string; optional?: boolean };
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, error, hint, optional, className, id, rows = 3, ...rest }, ref) {
  const gen = useId();
  const iid = id || gen;
  return (
    <Field label={label} error={error} hint={hint} htmlFor={iid} optional={optional}>
      <textarea ref={ref} id={iid} rows={rows} aria-invalid={!!error || undefined} className={cn('input resize-none leading-relaxed', error && 'border-danger', className)} {...rest} />
    </Field>
  );
});

type SelectProps = SelectHTMLAttributes<HTMLSelectElement> & { label?: string; error?: string; optional?: boolean };
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, error, optional, className, id, children, ...rest }, ref) {
  const gen = useId();
  const iid = id || gen;
  return (
    <Field label={label} error={error} htmlFor={iid} optional={optional}>
      <select ref={ref} id={iid} className={cn('input appearance-none bg-[length:16px] bg-[left_12px_center] bg-no-repeat', className)} {...rest}>
        {children}
      </select>
    </Field>
  );
});

export function Toggle({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string; disabled?: boolean }) {
  const id = useId();
  return (
    <label htmlFor={id} className={cn('flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-white px-3.5 py-2.5', disabled && 'opacity-50')}>
      <span>
        <span className="block text-[15px] font-medium">{label}</span>
        {description && <span className="block text-[13px] text-muted">{description}</span>}
      </span>
      <input id={id} type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className={cn('relative h-7 w-12 shrink-0 rounded-full transition peer-focus-visible:ring-4 peer-focus-visible:ring-brand/20', checked ? 'bg-brand' : 'bg-gray-300')}>
        <span className={cn('absolute top-0.5 size-6 rounded-full bg-white shadow transition-all', checked ? 'right-0.5' : 'right-[22px]')} />
      </span>
    </label>
  );
}

const tones = {
  neutral: 'bg-gray-100 text-gray-700',
  brand: 'bg-brand-50 text-brand-dark',
  info: 'bg-blue-50 text-blue-700',
  success: 'bg-green-50 text-green-700',
  danger: 'bg-red-50 text-red-700',
  warning: 'bg-amber-50 text-amber-800',
};
export function Badge({ tone = 'neutral', children, className }: { tone?: keyof typeof tones; children: ReactNode; className?: string }) {
  return <span className={cn('chip', tones[tone], className)}>{children}</span>;
}

export function Spinner({ label = 'عم نحمّل…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
      <Loader2 className="size-5 animate-spin" aria-hidden />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Notice({ tone = 'info', title, children, className }: { tone?: 'info' | 'warning' | 'danger' | 'success'; title?: string; children?: ReactNode; className?: string }) {
  const map = {
    info: ['bg-blue-50 text-blue-900 border-blue-100', Info],
    warning: ['bg-amber-50 text-amber-900 border-amber-100', AlertTriangle],
    danger: ['bg-red-50 text-red-900 border-red-100', XCircle],
    success: ['bg-green-50 text-green-900 border-green-100', CheckCircle2],
  } as const;
  const [cls, Icon] = map[tone];
  return (
    <div className={cn('flex gap-2.5 rounded-xl border p-3 text-[14px] leading-relaxed', cls, className)} role={tone === 'danger' ? 'alert' : undefined}>
      <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title && <p className="font-bold">{title}</p>}
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid size-16 place-items-center rounded-2xl bg-brand-50 text-brand">{icon}</div>
      <p className="text-lg font-bold">{title}</p>
      {children && <div className="mt-1 max-w-xs text-sm text-muted">{children}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Bottom sheet (mobile) / centered dialog (desktop). Closes on Android back. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const onBack = (e: Event) => {
      e.preventDefault();
      onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('wassilli:back', onBack);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('wassilli:back', onBack);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[1000] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button aria-label="إغلاق" className="animate-fade absolute inset-0 bg-ink/40" onClick={onClose} />
      <div className="animate-sheet relative flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 px-5 pb-2 pt-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="إغلاق" className="grid size-10 place-items-center rounded-full hover:bg-gray-100">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line px-5 py-3 pb-[calc(12px+var(--safe-bottom))]">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel, tone = 'danger', onConfirm, onCancel, loading, children }: { open: boolean; title: string; message: string; confirmLabel: string; tone?: 'danger' | 'primary'; onConfirm: () => void; onCancel: () => void; loading?: boolean; children?: ReactNode }) {
  return (
    <Sheet
      open={open}
      onClose={onCancel}
      title={title}
      footer={
        <div className="flex gap-2">
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} block onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
          <Button variant="outline" block onClick={onCancel}>
            تراجع
          </Button>
        </div>
      }
    >
      <p className="text-[15px] leading-relaxed text-muted">{message}</p>
      {children}
    </Sheet>
  );
}

export function Segmented<T extends string>({ value, onChange, options, ariaLabel }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; ariaLabel: string }) {
  return (
    <div role="tablist" aria-label={ariaLabel} className="flex gap-1 rounded-xl bg-gray-100 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn('min-h-10 flex-1 rounded-lg px-2 text-sm font-semibold transition', value === o.value ? 'bg-white text-ink shadow-sm' : 'text-muted')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <h2 className="text-[17px] font-bold">{children}</h2>
      {action}
    </div>
  );
}
