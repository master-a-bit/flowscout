/** Shared UI primitives for FlowScout. */

export function Card({ className = '', children }) {
  return (
    <div className={`rounded-xl border border-slate-800 bg-slate-900/60 ${className}`}>
      {children}
    </div>
  );
}

export function Button({ variant = 'primary', className = '', ...props }) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40';
  const variants = {
    primary: 'bg-amber-400 text-slate-950 hover:bg-amber-300',
    secondary: 'border border-slate-700 text-slate-200 hover:bg-slate-800',
    ghost: 'text-slate-300 hover:bg-slate-800',
    danger: 'bg-red-500 text-white hover:bg-red-400',
  };
  return <button className={`${base} ${variants[variant] || variants.primary} ${className}`} {...props} />;
}

export function Spinner({ className = '' }) {
  return (
    <span
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-amber-400 ${className}`}
      aria-label="loading"
    />
  );
}

/** state: 'ok' | 'warn' | 'error' | 'pending' | 'active' */
export function StatusIcon({ state }) {
  const color = {
    ok: 'text-emerald-400',
    warn: 'text-amber-400',
    error: 'text-red-400',
    active: 'text-amber-400',
    pending: 'text-slate-600',
  }[state] || 'text-slate-600';
  return <span className={`${color} text-xs`} aria-hidden>●</span>;
}

export function Field({ label, hint, children }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-slate-200">{label}</span>
      {children}
      {hint && <span className="block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const inputClass =
  'w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder-slate-600 outline-none transition focus:border-amber-400/60';

export function TextInput({ className = '', ...props }) {
  return <input className={`${inputClass} ${className}`} {...props} />;
}

export function Textarea({ className = '', ...props }) {
  return <textarea className={`${inputClass} ${className}`} {...props} />;
}

export function Badge({ tone = 'slate', children }) {
  const tones = {
    slate: 'bg-slate-800 text-slate-300',
    amber: 'bg-amber-400/15 text-amber-300',
    emerald: 'bg-emerald-500/15 text-emerald-300',
    red: 'bg-red-500/15 text-red-300',
  };
  return (
    <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${tones[tone] || tones.slate}`}>
      {children}
    </span>
  );
}
