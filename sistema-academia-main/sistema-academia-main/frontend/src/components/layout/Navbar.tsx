import React from 'react';
import { MenuIcon as Menu } from '../icons/src';
import { UserSwitcher } from './UserSwitcher';

interface NavbarProps {
  onToggleSidebar: () => void;
  pageTitle: string;
}

export const Navbar: React.FC<NavbarProps> = ({ onToggleSidebar, pageTitle }) => {
  return (
    <header className="h-14 bg-white/80 backdrop-blur-xl border-b border-slate-200/70 sticky top-0 z-30 flex items-center justify-between px-4 sm:px-6 lg:px-8">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onToggleSidebar}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors cursor-pointer"
          aria-label="Abrir menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 text-sm min-w-0">
          <span className="hidden sm:inline text-slate-400 font-medium">Acqua Planet</span>
          <span className="hidden sm:inline text-slate-300">/</span>
          <h2 className="font-semibold text-slate-900 tracking-tight truncate">{pageTitle}</h2>
        </div>
      </div>

      <div className="flex items-center shrink-0">
        <UserSwitcher />
      </div>
    </header>
  );
};
