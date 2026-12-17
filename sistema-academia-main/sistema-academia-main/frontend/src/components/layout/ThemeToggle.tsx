import React from 'react';
import { useTheme } from '../../context/ThemeContext';

interface ThemeToggleProps {
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '' }) => {
  const { isDark, toggleTheme } = useTheme();
  const label = isDark ? 'Ativar modo claro' : 'Ativar modo noturno';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-amber-300 transition-colors cursor-pointer ${className}`}
    >
      {isDark ? (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="12"
            cy="12"
            r="4"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              stroke: 'var(--acqua-duo-detail, currentColor)',
              strokeOpacity: 'var(--acqua-duo-detail-opacity, 1)',
            }}
          />
          <path
            d="M12 2.5v2.2M12 19.3v2.2M4.93 4.93l1.56 1.56M17.51 17.51l1.56 1.56M2.5 12h2.2M19.3 12h2.2M4.93 19.07l1.56-1.56M17.51 6.49l1.56-1.56"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              stroke: 'var(--acqua-duo-body, currentColor)',
              strokeOpacity: 'var(--acqua-duo-body-opacity, 0.55)',
            }}
          />
        </svg>
      ) : (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          className="h-[18px] w-[18px]"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11Z"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              stroke: 'var(--acqua-duo-detail, currentColor)',
              strokeOpacity: 'var(--acqua-duo-detail-opacity, 1)',
            }}
          />
          <path
            d="M17.5 4.5v2M16.5 5.5h2"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              stroke: 'var(--acqua-duo-body, currentColor)',
              strokeOpacity: 'var(--acqua-duo-body-opacity, 0.5)',
            }}
          />
        </svg>
      )}
    </button>
  );
};
