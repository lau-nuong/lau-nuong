import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string;
  hint: string;
  icon: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'danger';
}

const ACCENT_MAP = {
  default: 'bg-slate-100 text-slate-700',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
};

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'default',
}: StatCardProps) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-slate-300">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900">{value}</p>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${ACCENT_MAP[tone]}`}>
          {icon}
        </div>
      </div>
      <p className="mt-2.5 text-xs text-slate-500">{hint}</p>
    </div>
  );
}
