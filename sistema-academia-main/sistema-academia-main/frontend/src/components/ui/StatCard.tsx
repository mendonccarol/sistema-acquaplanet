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
    blue: 'bg-acqua-50 text-acqua-600 border-acqua-100',
    green: 'bg-vital-50 text-vital-600 border-vital-100',
    teal: 'bg-teal-50 text-teal-600 border-teal-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
  };

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold tracking-wider text-slate-500 uppercase leading-snug">
          {title}
        </span>
        <div
          className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${iconBg[colorScheme]}`}
        >
          <Icon className="w-5 h-5 " />
        </div>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-2xl font-extrabold text-slate-900 tracking-tight leading-none">
            {value}
          </span>
          {trend && (
            <span
              className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                trendPositive === false
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {trend}
            </span>
          )}
        </div>
        {subtitle && (
          <p className="mt-2 text-xs text-slate-500 leading-relaxed">{subtitle}</p>
        )}
      </div>
    </div>
  );
};
