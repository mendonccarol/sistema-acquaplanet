import React from 'react';
import { HomeIcon as Home, UsersIcon as Users, DollarSignIcon as DollarSign, CalendarDaysIcon as CalendarDays, ActivityIcon as Activity, LockIcon as Lock, FileTextIcon as FileText, CakeIcon as Cake, CreditCardIcon as CreditCard } from '../icons/src';
import { useAuth } from '../../context/AuthContext';

interface SidebarProps {
  currentTab: string;
  setCurrentTab: (tab: string) => void;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
}

interface NavGroup {
  label: string;
  items: {
    id: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    restricted?: boolean;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  setCurrentTab,
  isOpen,
  setIsOpen,
}) => {
  const { isAdmin } = useAuth();

  const navGroups: NavGroup[] = [
    {
      label: 'Operação',
      items: [
        { id: 'dashboard', label: 'Início', icon: Home },
        { id: 'payments', label: 'Pagamentos', icon: CreditCard },
        { id: 'students', label: 'Alunos', icon: Users },
        { id: 'classes', label: 'Turmas e piscinas', icon: CalendarDays },
      ],
    },
    {
      label: 'Gestão',
      items: [
        { id: 'financial', label: 'Financeiro', icon: DollarSign, restricted: true },
        { id: 'nfse', label: 'Notas fiscais', icon: FileText, restricted: true },
      ],
    },
    {
      label: 'Relacionamento',
      items: [
        { id: 'birthdays', label: 'Aniversariantes', icon: Cake },
        { id: 'workouts', label: 'Treinos', icon: Activity },
      ],
    },
  ];

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 bg-slate-900/30 backdrop-blur-[2px] z-40 lg:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      <aside
        className={`fixed top-0 bottom-0 left-0 z-40 w-60 bg-white dark:bg-slate-900 border-r border-slate-200/70 dark:border-slate-800/80 flex flex-col transition-transform duration-200 ease-out lg:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Brand Header */}
        <div className="h-16 flex items-center px-5 border-b border-slate-100/90 dark:border-slate-800/80 shrink-0">
          <img
            src="/logo-acqua-planet.png"
            alt="Acqua Planet"
            className="h-11 w-auto object-contain dark:hidden"
          />
          <img
            src="/logo-acqua-planet-dark.png"
            alt="Acqua Planet"
            className="hidden h-11 w-auto object-contain dark:block"
          />
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {navGroups.map((group) => (
            <div key={group.label}>
              <div className="px-2.5 pb-1.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                {group.label}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = currentTab === item.id;
                  const isRestrictedForUser = item.restricted && !isAdmin;

                  return (
                    <button
                      key={item.id}
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        setCurrentTab(item.id);
                        setIsOpen(false);
                      }}
                      className={`relative w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-[13px] transition-colors group cursor-pointer ${
                        active
                          ? 'bg-acqua-50/90 text-acqua-700 font-semibold'
                          : 'text-slate-600 font-medium hover:bg-slate-100/70 hover:text-slate-900'
                      }`}
                    >
                      {active && (
                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-4 rounded-r-full bg-acqua-600 dark:bg-acqua-400" />
                      )}

                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 transition-colors ${
                            active
                              ? 'text-acqua-600'
                              : 'text-slate-400 group-hover:text-slate-600'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>

                      {isRestrictedForUser && (
                        <Lock className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Minimal Footer */}
        <div className="px-5 py-3 border-t border-slate-100/90 text-[11px] text-slate-400 font-medium">
          Acqua Planet
        </div>
      </aside>
    </>
  );
};
