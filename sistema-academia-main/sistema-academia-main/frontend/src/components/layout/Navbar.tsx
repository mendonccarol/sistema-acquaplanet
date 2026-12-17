import React from 'react';
import { MenuIcon as Menu } from '../icons/src';
import { UserSwitcher } from './UserSwitcher';
import { ThemeToggle } from './ThemeToggle';

interface NavbarProps {
  onToggleSidebar: () => void;
  pageTitle: string;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar, pageTitle }) => {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 transition-colors dark:border-slate-800 dark:bg-slate-900 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors cursor-pointer"
          aria-label="Abrir menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-400 dark:text-slate-500 font-medium">Acqua Planet</span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-400">/</span>
          <h2 className="font-semibold text-slate-900 dark:text-slate-100 tracking-tight truncate">{pageTitle}</h2>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <ThemeToggle />
        <span className="h-5 w-px bg-slate-200/80 dark:bg-slate-800 mx-0.5" aria-hidden="true" />
        <UserSwitcher />
      </div>
    </header>
  );
};
