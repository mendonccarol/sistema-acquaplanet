import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../services/api';
import { BirthdayRecord } from '../types';
import { Badge } from '../components/ui/Badge';
import { Cake, Search, Phone, Calendar, Sparkles } from 'lucide-react';

const MONTHS = [
  { num: 1, short: 'Jan', label: 'Janeiro' },
  { num: 2, short: 'Fev', label: 'Fevereiro' },
  { num: 3, short: 'Mar', label: 'Março' },
  { num: 4, short: 'Abr', label: 'Abril' },
  { num: 5, short: 'Mai', label: 'Maio' },
  { num: 6, short: 'Jun', label: 'Junho' },
  { num: 7, short: 'Jul', label: 'Julho' },
  { num: 8, short: 'Ago', label: 'Agosto' },
  { num: 9, short: 'Set', label: 'Setembro' },
  { num: 10, short: 'Out', label: 'Outubro' },
  { num: 11, short: 'Nov', label: 'Novembro' },
  { num: 12, short: 'Dez', label: 'Dezembro' }
];

export const Birthdays: React.FC = () => {
  const today = new Date();
  const currentMonth = today.getMonth() + 1;
  const currentDay = today.getDate();
  const currentYear = today.getFullYear();

  const [allBirthdays, setAllBirthdays] = useState<BirthdayRecord[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(currentMonth);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const data = await api.getBirthdays();
        setAllBirthdays(data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const countsByMonth = useMemo(() => {
    const map: Record<number, number> = { 0: 0 };
    for (let m = 1; m <= 12; m++) map[m] = 0;
    allBirthdays.forEach((b) => {
      if (b.month && map[b.month] !== undefined) map[b.month] += 1;
      else map[0] += 1;
    });
    return map;
  }, [allBirthdays]);

  const todaysBirthdays = useMemo(() => {
    return allBirthdays.filter((b) => b.month === currentMonth && b.day === currentDay);
  }, [allBirthdays, currentMonth, currentDay]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBirthdays
      .filter((b) => {
        if (selectedMonth !== 'all') {
          if (selectedMonth === 0) {
            if (b.month !== null) return false;
          } else if (b.month !== selectedMonth) {
            return false;
          }
        }
        if (q) {
          return (
            b.name.toLowerCase().includes(q) ||
            (b.ficha && b.ficha.toLowerCase().includes(q)) ||
            (b.phone && b.phone.toLowerCase().includes(q))
          );
        }
        return true;
      })
      .sort((a, b) => {
        const ma = a.month ?? 99;
        const mb = b.month ?? 99;
        if (ma !== mb) return ma - mb;
        const da = a.day ?? 99;
        const db = b.day ?? 99;
        return da - db;
      });
  }, [allBirthdays, selectedMonth, search]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Cabeçalho */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Aniversariantes</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-acqua-100 text-acqua-800">
              {allBirthdays.length} registros
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Dados sincronizados da aba <strong>aniversarios</strong> da planilha, cruzados com ficha e telefone
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar aluno, ficha ou telefone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
          />
        </div>
      </div>

      {/* Destaque Aniversariantes de Hoje */}
      {todaysBirthdays.length > 0 && (
        <div className="p-5 rounded-3xl bg-gradient-to-r from-amber-50 via-rose-50 to-acqua-50 border border-amber-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Cake className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Aniversariantes de Hoje ({String(currentDay).padStart(2, '0')}/{String(currentMonth).padStart(2, '0')})
              </div>
              <div className="mt-1 flex flex-wrap gap-2">
                {todaysBirthdays.map((b) => (
                  <span key={b.id} className="text-xs font-bold px-2.5 py-1 rounded-xl bg-white border border-amber-200 text-slate-800">
                    🎂 {b.name} {b.ficha ? `(Ficha #${b.ficha})` : ''}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Abas de Meses */}
      <div className="bg-white p-3 rounded-2xl border border-slate-100 shadow-sm flex flex-wrap gap-1.5">
        <button
          onClick={() => setSelectedMonth('all')}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            selectedMonth === 'all'
              ? 'bg-acqua-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          Todos ({allBirthdays.length})
        </button>

        {MONTHS.map((m) => {
          const isCurrent = m.num === currentMonth;
          const active = selectedMonth === m.num;
          return (
            <button
              key={m.num}
              onClick={() => setSelectedMonth(m.num)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1 ${
                active
                  ? 'bg-acqua-600 text-white shadow-xs'
                  : isCurrent
                  ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>{m.short}</span>
              <span className={`text-[10px] ${active ? 'text-acqua-100' : 'text-slate-400'}`}>
                ({countsByMonth[m.num]})
              </span>
            </button>
          );
        })}

        {countsByMonth[0] > 0 && (
          <button
            onClick={() => setSelectedMonth(0)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              selectedMonth === 0
                ? 'bg-slate-700 text-white'
                : 'text-slate-500 bg-slate-50 hover:bg-slate-100'
            }`}
          >
            Sem data ({countsByMonth[0]})
          </button>
        )}
      </div>

      {/* Lista de Aniversariantes */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 px-4 text-center w-24">Dia / Data</th>
                <th className="py-3.5 px-4 text-center w-20">Ficha</th>
                <th className="py-3.5 px-6">Aluno</th>
                <th className="py-3.5 px-4">Idade</th>
                <th className="py-3.5 px-4">Modalidade</th>
                <th className="py-3.5 px-6">Telefone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {filtered.map((b) => {
                const isToday = b.month === currentMonth && b.day === currentDay;
                const age = b.year ? currentYear - b.year : null;
                return (
                  <tr key={b.id} className={`hover:bg-slate-50/80 transition-colors ${isToday ? 'bg-amber-50/40' : ''}`}>
                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-flex items-center gap-1 font-mono font-bold px-2.5 py-1 rounded-lg text-xs border ${
                          isToday
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-acqua-50 text-acqua-800 border-acqua-100'
                        }`}
                      >
                        <Calendar className="w-3 h-3" />
                        {b.display_date}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {b.ficha ? (
                        <span className="font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          #{b.ficha}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6 font-bold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{b.name}</span>
                        {isToday && <Badge variant="warning">Hoje! 🎂</Badge>}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-600">
                      {age !== null ? `${age} anos` : <span className="text-slate-400">Ano não inf.</span>}
                    </td>
                    <td className="py-3.5 px-4">
                      {b.modality ? (
                        <Badge variant="aqua" className="text-[10px]">{b.modality}</Badge>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-6">
                      {b.phone ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                          <Phone className="w-3.5 h-3.5 text-acqua-600" />
                          {b.phone}
                        </span>
                      ) : (
                        <span className="text-slate-400">Não informado</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {filtered.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Nenhum aniversariante encontrado para o filtro selecionado.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

