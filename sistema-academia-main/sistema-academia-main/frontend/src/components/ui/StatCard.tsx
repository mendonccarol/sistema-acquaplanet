import React from 'react';
import type { Icon as IconComponent } from '../icons/src';

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: IconComponent;
  trend?: string;
  trendPositive?: boolean;
  colorScheme?: 'blue' | 'green' | 'teal' | 'amber';
}

export const StatCard: React.FC<StatCardProps> = ({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  trendPositive,
  colorScheme = 'blue',
}) => {
  const iconBg = {
    blue: 'bg-acqua-50 text-acqua-700 border-acqua-100 dark:bg-acqua-900/30 dark:text-sky-300 dark:border-acqua-800/60',
    green: 'bg-vital-50 text-vital-700 border-vital-100 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-900/60',
    teal: 'bg-teal-50 text-teal-700 border-teal-100 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-900/60',
    amber: 'bg-amber-50 text-amber-700 border-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/60',
  };

  return (
    <div className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-white p-4 transition-colors duration-150 hover:border-acqua-200 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium leading-snug text-slate-500 dark:text-slate-400">
          {title}
        </span>
        <div
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${iconBg[colorScheme]}`}
        >
          <Icon className="h-4 w-4" />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-2xl font-semibold leading-none tracking-tight text-slate-900 dark:text-slate-100">
            {value}
          </span>
          {trend && (
            <span
              className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                trendPositive === false
                  ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/40 dark:text-rose-300'
                  : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
              }`}
            >
              {trend}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{subtitle}</p>
        )}
      </div>
    </div>
  );
};
