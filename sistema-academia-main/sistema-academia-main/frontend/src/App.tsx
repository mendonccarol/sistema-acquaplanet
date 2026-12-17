import React, { lazy, Suspense, useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';

const Dashboard = lazy(() => import('./pages/Dashboard').then(({ Dashboard }) => ({ default: Dashboard })));
const Students = lazy(() => import('./pages/Students').then(({ Students }) => ({ default: Students })));
const Financial = lazy(() => import('./pages/Financial').then(({ Financial }) => ({ default: Financial })));
const Schedule = lazy(() => import('./pages/Schedule').then(({ Schedule }) => ({ default: Schedule })));
const Workouts = lazy(() => import('./pages/Workouts').then(({ Workouts }) => ({ default: Workouts })));
const Nfse = lazy(() => import('./pages/Nfse').then(({ Nfse }) => ({ default: Nfse })));
const Birthdays = lazy(() => import('./pages/Birthdays').then(({ Birthdays }) => ({ default: Birthdays })));
const Payments = lazy(() => import('./pages/Payments').then(({ Payments }) => ({ default: Payments })));
const Login = lazy(() => import('./pages/Login').then(({ Login }) => ({ default: Login })));

const PageLoading: React.FC = () => (
  <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Carregando tela">
    <div className="h-8 w-8 animate-spin rounded-full border-2 border-acqua-200 border-t-acqua-600" />
  </div>
);

export const AppContent: React.FC = () => {
  const { currentUser, loading } = useAuth();
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center gap-4">
        <img
          src="/logo-acqua-planet.png"
          alt="Acqua Planet"
          className="h-14 w-auto object-contain animate-pulse dark:hidden"
        />
        <img
          src="/logo-acqua-planet-dark.png"
          alt="Acqua Planet"
          className="hidden h-14 w-auto object-contain animate-pulse dark:block"
        />
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Carregando Acqua Planet...</p>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Suspense fallback={<PageLoading />}>
        <Login />
      </Suspense>
    );
  }

  const getPageTitle = () => {
    switch (currentTab) {
      case 'dashboard':
        return 'Início';
      case 'students':
        return 'Alunos';
      case 'payments':
        return 'Pagamentos';
      case 'financial':
        return 'Financeiro';
      case 'classes':
        return 'Turmas e piscinas';
      case 'birthdays':
        return 'Aniversariantes';
      case 'workouts':
        return 'Treinos';
      case 'nfse':
        return 'Notas fiscais';
      default:
        return 'Acqua Planet';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/70 dark:bg-slate-950 flex transition-colors">
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
      />

      <div className="flex-1 flex flex-col min-w-0 lg:pl-60">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          pageTitle={getPageTitle()}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Suspense fallback={<PageLoading />}>
            {currentTab === 'dashboard' && <Dashboard onNavigate={(tab) => setCurrentTab(tab)} />}
            {currentTab === 'students' && <Students />}
            {currentTab === 'payments' && <Payments />}
            {currentTab === 'financial' && <Financial />}
            {currentTab === 'classes' && <Schedule />}
            {currentTab === 'birthdays' && <Birthdays />}
            {currentTab === 'workouts' && <Workouts />}
            {currentTab === 'nfse' && <Nfse />}
          </Suspense>
        </main>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
