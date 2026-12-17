import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { DashboardMetrics, GymClass, BirthdayRecord } from '../types';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { UsersIcon as Users, DollarSignIcon as DollarSign, WavesIcon as Waves, CalendarDaysIcon as CalendarDays, ClockIcon as Clock, MapPinIcon as MapPin, ArrowRightIcon as ArrowRight, CreditCardIcon as CreditCard, CakeIcon as Cake, TrendingUpIcon as TrendingUp } from '../components/icons/src';

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

interface DashboardProps {
  onNavigate: (tab: string) => void;
}

export const Dashboard: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { currentUser, isAdmin } = useAuth();
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [monthBirthdays, setMonthBirthdays] = useState<BirthdayRecord[]>([]);
  const [monthBirthdaysTotal, setMonthBirthdaysTotal] = useState<number>(0);
  const [loading, setLoading] = useState(true);

  const today = new Date();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();
  const currentMonthName = MONTH_NAMES[currentMonth - 1] || 'Mês Atual';

  useEffect(() => {
    if (!currentUser) return;
    const load = async () => {
      setLoading(true);
      try {
        const [m, c, bdays] = await Promise.all([
          api.getDashboard(currentUser.role),
          api.getClasses(),
          api.getBirthdays({ month: currentMonth }),
        ]);
        setMetrics(m);
        setClasses(c.slice(0, 4));
        setMonthBirthdaysTotal(bdays.length);
        setMonthBirthdays(
          [...bdays].sort((a, b) => (a.day || 99) - (b.day || 99)).slice(0, 6)
        );
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [currentUser, currentMonth]);

  if (!currentUser) return null;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Grid de KPIs principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <StatCard
          title="Alunos matriculados"
          value={metrics ? metrics.unique_students : '--'}
          trend={
            metrics
              ? metrics.overdue_students > 0
                ? `${metrics.overdue_students} em atraso`
                : 'Em dia'
              : undefined
          }
          trendPositive={metrics ? metrics.overdue_students === 0 : true}
          subtitle={
            metrics
              ? `${metrics.total_students} matrículas (${metrics.hidro_count} hidro, ${metrics.pilates_count} pilates)`
              : 'Carregando...'
          }
          icon={Users}
          colorScheme="blue"
        />

        <StatCard
          title="Taxa de ocupação"
          value={metrics ? `${metrics.occupancy_rate.toLocaleString('pt-BR')}%` : '--'}
          trend={metrics ? `${metrics.empty_slots} vagas livres` : undefined}
          trendPositive={metrics ? metrics.occupancy_rate >= 80 : true}
          subtitle={
            metrics
              ? `${metrics.total_occupied_slots} de ${metrics.total_capacity_slots} vagas (${metrics.hidro_free_slots} hidro e ${metrics.pilates_free_slots} pilates livres)`
              : 'Capacidade das turmas'
          }
          icon={Waves}
          colorScheme="teal"
        />

        <StatCard
          title="Mensalidades (Dez/26)"
          value={metrics ? `${metrics.payments_paid_count} pagas` : '--'}
          trend={
            metrics && metrics.total_students > 0
              ? `${Math.round((metrics.payments_paid_count / metrics.total_students) * 100)}%`
              : undefined
          }
          trendPositive={true}
          subtitle={
            metrics
              ? `${metrics.payments_pending_count} em aberto`
              : 'Carregando...'
          }
          icon={CreditCard}
          colorScheme="green"
        />

        {isAdmin ? (
          <StatCard
            title="Faturamento (Dez/26)"
            value={
              metrics?.financial
                ? `R$ ${metrics.financial.monthly_income.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2,
                  })}`
                : 'R$ 0,00'
            }
            trend={
              metrics?.financial && metrics.financial.monthly_expenses > 0
                ? `Saldo: R$ ${metrics.financial.net_balance.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2,
                  })}`
                : undefined
            }
            trendPositive={metrics?.financial ? metrics.financial.net_balance >= 0 : true}
            subtitle={
              metrics
                ? `${metrics.payments_paid_count} mensalidades recebidas no mês`
                : 'Recebido no mês'
            }
            icon={DollarSign}
            colorScheme="green"
          />
        ) : (
          <StatCard
            title="Turmas ativas"
            value={metrics ? metrics.classes_count : classes.length}
            subtitle="Horários na semana"
            icon={CalendarDays}
            colorScheme="amber"
          />
        )}
      </div>

      {/* Potencial de receita nas vagas livres */}
      {isAdmin && metrics && metrics.empty_slots > 0 && (
        <div className="bg-white bg-gradient-to-r from-emerald-50/90 via-teal-50/70 to-white dark:from-emerald-950/45 dark:via-teal-950/35 dark:to-transparent rounded-2xl p-4 sm:p-5 border border-emerald-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm shadow-emerald-600/20">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold text-emerald-800">
                  Potencial nas vagas livres:
                </span>
                <span className="text-sm sm:text-base font-extrabold text-emerald-950 dark:text-emerald-100">
                  + R${' '}
                  {metrics.potential_monthly_revenue.toLocaleString('pt-BR', {
                    minimumFractionDigits: 2,
                  })}
                  /mês
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {metrics.empty_slots} vagas abertas ({metrics.hidro_free_slots} na hidro e{' '}
                {metrics.pilates_free_slots} no pilates) vezes R${' '}
                {metrics.min_monthly_fee.toLocaleString('pt-BR', {
                  minimumFractionDigits: 2,
                })}{' '}
                da menor mensalidade.
              </p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('classes')}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-700 dark:hover:bg-emerald-800 text-white font-bold text-xs shadow-sm shadow-emerald-600/20 transition-all shrink-0 cursor-pointer"
          >
            Ver vagas livres
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Turmas e aniversariantes */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-5 gap-2">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-slate-900">Turmas e piscinas</h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-acqua-100 text-acqua-800">
                  {metrics?.classes_count || classes.length}
                </span>
              </div>
              <button
                onClick={() => onNavigate('classes')}
                className="text-xs font-semibold text-acqua-600 hover:text-acqua-700 flex items-center gap-1 cursor-pointer shrink-0"
              >
                Ver todas <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {classes.map((c) => {
                const occupancyPercent = Math.round(
                  (c.enrolled_count / (c.max_capacity || 1)) * 100
                );
                return (
                  <div
                    key={c.id}
                    onClick={() => onNavigate('classes')}
                    className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50 hover:bg-slate-50 hover:border-acqua-200 transition-all cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <span className="text-xs font-bold text-slate-900 line-clamp-1">
                        {c.title}
                      </span>
                      <Badge variant="aqua" className="text-[10px] shrink-0">
                        {c.modality}
                      </Badge>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-500 mb-3">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {c.start_time} - {c.end_time} ({c.days_of_week})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span className="truncate">{c.location}</span>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] mb-1 font-medium text-slate-600">
                        <span>
                          Vagas: {c.enrolled_count}/{c.max_capacity}
                        </span>
                        <span className="font-semibold text-acqua-600">{occupancyPercent}%</span>
                      </div>
                      <div className="w-full bg-slate-200/70 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-acqua-600 dark:bg-acqua-400 h-full rounded-full transition-all duration-300"
                          style={{ width: `${Math.min(100, occupancyPercent)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Aniversariantes do Mês */}
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-slate-900">Aniversariantes do mês</h3>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-amber-100 text-amber-800">
                    {monthBirthdaysTotal}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {currentMonthName}
                </p>
              </div>
              <button
                onClick={() => onNavigate('birthdays')}
                className="p-2 rounded-xl bg-amber-50 text-amber-600 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
                title="Ver todos os aniversariantes"
              >
                <Cake className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              {monthBirthdays.map((b) => {
                const isToday = b.day === currentDay && b.month === currentMonth;
                return (
                  <div
                    key={b.id}
                    className={`flex items-center justify-between p-2.5 rounded-2xl border ${
                      isToday
                        ? 'bg-amber-50 border-amber-200'
                        : 'bg-slate-50/70 border-slate-100'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 truncate">{b.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {b.modality || 'Aluno(a)'} {b.phone ? `• ${b.phone}` : ''}
                      </div>
                    </div>
                    <Badge variant={isToday ? 'warning' : 'aqua'} className="text-[10px] shrink-0">
                      {isToday ? 'Hoje' : b.display_date?.slice(0, 5) || `Dia ${b.day}`}
                    </Badge>
                  </div>
                );
              })}

              {!loading && monthBirthdays.length === 0 && (
                <p className="text-xs text-slate-400 text-center py-6">
                  Nenhum aniversariante encontrado para este mês.
                </p>
              )}
            </div>
          </div>

          <button
            onClick={() => onNavigate('birthdays')}
            className="mt-5 w-full py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            Ver todos os {monthBirthdaysTotal} aniversariantes
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
