import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { Sidebar } from './components/layout/Sidebar';
import { Navbar } from './components/layout/Navbar';
import { Dashboard } from './pages/Dashboard';
import { Students } from './pages/Students';
import { Financial } from './pages/Financial';
import { Schedule } from './pages/Schedule';
import { Workouts } from './pages/Workouts';
import { CheckIn } from './pages/CheckIn';
import { Nfse } from './pages/Nfse';
import { Birthdays } from './pages/Birthdays';
import { Payments } from './pages/Payments';

export const AppContent: React.FC = () => {
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const getPageTitle = () => {
    switch (currentTab) {
      case 'dashboard':
        return 'Visão Geral do Sistema';
      case 'students':
        return 'Alunos & Matrículas';
      case 'payments':
        return 'Controle de Pagamentos & Mensalidades';
      case 'financial':
        return 'Controle Financeiro & Fluxo de Caixa';
      case 'classes':
        return 'Grade de Turmas & Piscinas';
      case 'birthdays':
        return 'Aniversariantes da Academia';
      case 'workouts':
        return 'Fichas de Treino & Natação';
      case 'checkin':
        return 'Terminal de Catraca & Recepção';
      case 'nfse':
        return 'Notas Fiscais de Serviço (NFS-e Nacional)';
      default:
        return 'Acqua Planet';
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Sidebar de Navegação */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        isOpen={sidebarOpen}
        setIsOpen={setSidebarOpen}
      />

      {/* Área de Conteúdo Principal */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <Navbar
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          pageTitle={getPageTitle()}
        />

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {currentTab === 'dashboard' && <Dashboard onNavigate={(tab) => setCurrentTab(tab)} />}
          {currentTab === 'students' && <Students />}
          {currentTab === 'payments' && <Payments />}
          {currentTab === 'financial' && <Financial />}
          {currentTab === 'classes' && <Schedule />}
          {currentTab === 'birthdays' && <Birthdays />}
          {currentTab === 'workouts' && <Workouts />}
          {currentTab === 'checkin' && <CheckIn />}
          {currentTab === 'nfse' && <Nfse />}
        </main>
      </div>
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
};

export default App;
