import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../services/api';
import { GymClass, Student, HidroVacancyBlock, PilatesVacancySlot } from '../types';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { ClockIcon as Clock, MapPinIcon as MapPin, UsersIcon as Users, WavesIcon as Waves, UserCheckIcon as UserCheck, SearchIcon as Search, SparklesIcon as Sparkles, CalendarDaysIcon as CalendarDays, CheckCircle2Icon as CheckCircle2, Edit3Icon as Edit3, ChevronDownIcon as ChevronDown, ChevronUpIcon as ChevronUp, ChevronsUpDownIcon as ChevronsUpDown } from '../components/icons/src';

type ScheduleTab = 'hidro' | 'pilates' | 'cards';

export const Schedule: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ScheduleTab>('hidro');
  const [classes, setClasses] = useState<GymClass[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [vagasHidro, setVagasHidro] = useState<HidroVacancyBlock[]>([]);
  const [vagasPilates, setVagasPilates] = useState<PilatesVacancySlot[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros
  const [modalityFilter, setModalityFilter] = useState('all');
  const [hidroTimeFilter, setHidroTimeFilter] = useState('all');
  const [hidroPoolFilter, setHidroPoolFilter] = useState('all');
  const [hidroGroupFilter, setHidroGroupFilter] = useState('all');
  const [slotSearch, setSlotSearch] = useState('');

  // Modal matricular aluno em turma (visão Cards)
  const [selectedClass, setSelectedClass] = useState<GymClass | null>(null);
  const [studentToEnroll, setStudentToEnroll] = useState('');

  // Modal editar vaga (Hidro ou Pilates)
  const [editingSlot, setEditingSlot] = useState<{
    kind: 'hidro' | 'pilates';
    blockId: string;
    title: string;
    slotNumber: number;
    day?: string;
    currentName: string;
  } | null>(null);
  const [slotNameInput, setSlotNameInput] = useState('');
  const [savingSlot, setSavingSlot] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cls, stds, vacs] = await Promise.all([
        api.getClasses(modalityFilter !== 'all' ? modalityFilter : undefined),
        api.getStudents(),
        api.getVacancies()
      ]);
      setClasses(cls);
      setStudents(stds);
      setVagasHidro(vacs.hidro || []);
      setVagasPilates(vacs.pilates || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [modalityFilter]);

  const handleEnroll = async () => {
    if (!selectedClass || !studentToEnroll) return;
    try {
      await api.enrollInClass(selectedClass.id, studentToEnroll);
      setSelectedClass(null);
      setStudentToEnroll('');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Erro ao matricular');
    }
  };

  const handleSaveSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSlot) return;
    setSavingSlot(true);
    try {
      const cleaned = slotNameInput.trim() || null;
      if (editingSlot.kind === 'hidro' && editingSlot.day) {
        await api.updateHidroVacancy(editingSlot.blockId, {
          slot_number: editingSlot.slotNumber,
          day: editingSlot.day,
          student_name: cleaned
        });
      } else if (editingSlot.kind === 'pilates') {
        await api.updatePilatesVacancy(editingSlot.blockId, {
          slot_number: editingSlot.slotNumber,
          student_name: cleaned
        });
      }
      setEditingSlot(null);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar vaga');
    } finally {
      setSavingSlot(false);
    }
  };

  const openSlotEditor = (
    kind: 'hidro' | 'pilates',
    blockId: string,
    title: string,
    slotNumber: number,
    currentName: string | null,
    day?: string
  ) => {
    setEditingSlot({
      kind,
      blockId,
      title,
      slotNumber,
      day,
      currentName: currentName || ''
    });
    setSlotNameInput(currentName || '');
  };

  // Filtros da aba Vagas Hidro
  const hidroTimes = useMemo(() => {
    return Array.from(new Set(vagasHidro.map((b) => b.time))).sort();
  }, [vagasHidro]);

  const filteredHidro = useMemo(() => {
    const q = slotSearch.trim().toLowerCase();
    return vagasHidro.filter((b) => {
      if (hidroTimeFilter !== 'all' && b.time !== hidroTimeFilter) return false;
      if (hidroPoolFilter !== 'all' && b.pool !== hidroPoolFilter) return false;
      if (hidroGroupFilter !== 'all' && b.group !== hidroGroupFilter) return false;
      if (q) {
        const hasMatch = b.slots.some((sl) =>
          Object.values(sl.occupants).some((name) => name && name.toLowerCase().includes(q))
        );
        if (!hasMatch) return false;
      }
      return true;
    });
  }, [vagasHidro, hidroTimeFilter, hidroPoolFilter, hidroGroupFilter, slotSearch]);

  // Agrupamento lado a lado (Horário + Grupo de Dias -> Piscina Janela / Piscina Porta)
  const hidroPairs = useMemo(() => {
    const groups: Record<string, { time: string; group: string; janela?: HidroVacancyBlock; porta?: HidroVacancyBlock }> = {};
    filteredHidro.forEach((b) => {
      const key = `${b.time}|${b.group}`;
      if (!groups[key]) {
        groups[key] = { time: b.time, group: b.group };
      }
      if (b.pool.includes('Janela')) groups[key].janela = b;
      else groups[key].porta = b;
    });
    return Object.values(groups);
  }, [filteredHidro]);

  // Resumos de vagas (pico real por horário/piscina, sem multiplicar o mesmo aluno por 2ª/4ª/6ª)
  const hidroStats = useMemo(() => {
    let peakCapacity = 0;
    let peakOccupied = 0;
    let weeklyPresences = 0;
    const uniqueNames = new Set<string>();

    vagasHidro.forEach((b) => {
      peakCapacity += Number(b.max_slots || 0);
      peakOccupied += Number(b.peak_occupied || 0);
      b.days.forEach((d) => {
        weeklyPresences += b.occupied_by_day[d] || 0;
      });
      b.slots.forEach((sl) => {
        Object.values(sl.occupants || {}).forEach((nm) => {
          if (nm && nm.trim()) uniqueNames.add(nm.trim().toLowerCase());
        });
      });
    });

    return {
      peakCapacity,
      peakOccupied,
      peakFree: Math.max(0, peakCapacity - peakOccupied),
      weeklyPresences,
      uniqueNamesCount: uniqueNames.size,
    };
  }, [vagasHidro]);

  const pilatesStats = useMemo(() => {
    const totalPositions = vagasPilates.reduce((acc, b) => acc + b.max_capacity, 0);
    const totalOccupied = vagasPilates.reduce((acc, b) => acc + b.occupied_count, 0);
    return {
      totalPositions,
      totalOccupied,
      totalFree: Math.max(0, totalPositions - totalOccupied)
    };
  }, [vagasPilates]);

  const pilatesTimes = useMemo(() => {
    return Array.from(new Set(vagasPilates.map((b) => b.time))).sort();
  }, [vagasPilates]);

  // Controle de cards expandidos (todos iniciam recolhidos para evitar scroll excessivo)
  const [expandedHidroIds, setExpandedHidroIds] = useState<Record<string, boolean>>({});
  const [expandedPilatesTimes, setExpandedPilatesTimes] = useState<Record<string, boolean>>({});

  const toggleHidroCard = (blockId: string) => {
    setExpandedHidroIds((prev) => ({ ...prev, [blockId]: !prev[blockId] }));
  };

  const togglePilatesTime = (time: string) => {
    setExpandedPilatesTimes((prev) => ({ ...prev, [time]: !prev[time] }));
  };

  const allHidroExpanded =
    filteredHidro.length > 0 && filteredHidro.every((b) => expandedHidroIds[b.id]);

  const toggleAllHidro = () => {
    if (allHidroExpanded) {
      setExpandedHidroIds({});
    } else {
      const next: Record<string, boolean> = {};
      filteredHidro.forEach((b) => {
        next[b.id] = true;
      });
      setExpandedHidroIds(next);
    }
  };

  const allPilatesExpanded =
    pilatesTimes.length > 0 && pilatesTimes.every((t) => expandedPilatesTimes[t]);

  const toggleAllPilates = () => {
    if (allPilatesExpanded) {
      setExpandedPilatesTimes({});
    } else {
      const next: Record<string, boolean> = {};
      pilatesTimes.forEach((t) => {
        next[t] = true;
      });
      setExpandedPilatesTimes(next);
    }
  };

  const renderHidroBlockCard = (block: HidroVacancyBlock) => {
    const q = slotSearch.trim().toLowerCase();
    const isExpanded = Boolean(q) || Boolean(expandedHidroIds[block.id]);
    const totalCapBlock = block.max_slots * Math.max(1, block.days.length);
    const totalOccBlock = block.days.reduce(
      (acc, d) => acc + Number(block.occupied_by_day[d] || 0),
      0
    );
    const totalFreeBlock = Math.max(0, totalCapBlock - totalOccBlock);
    const allDaysFull = totalFreeBlock === 0;
    const someDayFull =
      !allDaysFull && block.days.some((d) => (block.free_by_day[d] ?? 0) === 0);
    const occPercent = Math.round((totalOccBlock / (totalCapBlock || 1)) * 100);

    return (
      <div
        key={block.id}
        className={`bg-white rounded-2xl border transition-all overflow-hidden flex flex-col ${
          isExpanded
            ? 'border-acqua-300 shadow-md shadow-acqua-600/5'
            : 'border-slate-200/80 shadow-xs hover:border-acqua-300 hover:shadow-sm'
        }`}
      >
        <button
          type="button"
          onClick={() => toggleHidroCard(block.id)}
          className="w-full text-left px-4 py-3.5 bg-gradient-to-r from-acqua-50/60 via-white to-white hover:from-acqua-50 dark:bg-none dark:hover:bg-slate-50 transition-colors flex flex-col gap-2.5 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Badge variant="aqua" className="text-[10px] shrink-0">
                {block.pool}
              </Badge>
              <span className="text-xs font-extrabold text-slate-900">{block.time}</span>
              <span className="text-[11px] font-semibold text-slate-500">({block.group})</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg border ${
                  allDaysFull
                    ? 'bg-rose-50 text-rose-700 border-rose-200'
                    : someDayFull
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                }`}
                title={`Ocupação combinada nos ${block.days.length} dias: ${totalOccBlock} de ${totalCapBlock} (${occPercent}%)`}
              >
                {allDaysFull
                  ? `Lotado (${block.max_slots}/${block.max_slots})`
                  : `${totalFreeBlock} vaga${totalFreeBlock === 1 ? '' : 's'} aberta${totalFreeBlock === 1 ? '' : 's'}`}
              </span>
              <span className="w-7 h-7 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
                {isExpanded ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </div>
          </div>

          {/* Barra real multi-dia + ocupação exata por dia */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {block.days.map((d) => {
                const occ = block.occupied_by_day[d] ?? 0;
                const free = block.free_by_day[d] ?? 0;
                return (
                  <span
                    key={d}
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      free === 0
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {d.replace(' feira', '')}: {occ}/{block.max_slots}
                    {free === 0 ? ' • lotado' : ` • ${free} livre${free === 1 ? '' : 's'}`}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] font-bold text-slate-500">{occPercent}%</span>
              <div className="w-24 bg-slate-100 h-1.5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    allDaysFull
                      ? 'bg-rose-500'
                      : someDayFull || occPercent >= 80
                      ? 'bg-amber-500'
                      : 'bg-acqua-600'
                  }`}
                  style={{ width: `${Math.min(100, occPercent)}%` }}
                />
              </div>
            </div>
          </div>

          {block.note && (
            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 self-start">
              Observação: {block.note}
            </div>
          )}
        </button>

        {isExpanded && (
          <div className="overflow-x-auto border-t border-slate-100 animate-fade-in">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/60 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 px-3 text-center w-10">Nº</th>
                  {block.days.map((d) => (
                    <th key={d} className="py-2.5 px-3">
                      {d} ({block.occupied_by_day[d]}/{block.max_slots})
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {block.slots.map((sl) => (
                  <tr key={sl.slot_number} className="hover:bg-slate-50/70">
                    <td className="py-1.5 px-3 text-center font-mono text-[11px] font-bold text-slate-400">
                      {sl.slot_number}
                    </td>
                    {block.days.map((d) => {
                      const occupant = sl.occupants[d];
                      const matches = q && occupant && occupant.toLowerCase().includes(q);
                      return (
                        <td key={d} className="py-1 px-2">
                          <button
                            type="button"
                            onClick={() =>
                              openSlotEditor('hidro', block.id, block.title, sl.slot_number, occupant, d)
                            }
                            className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] transition-all flex items-center justify-between gap-1 group cursor-pointer ${
                              matches
                                ? 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                                : occupant
                                ? 'bg-slate-50 hover:bg-acqua-50 text-slate-800 font-semibold border border-slate-200/70'
                                : 'bg-emerald-50/50 hover:bg-emerald-100/70 text-emerald-700 border border-dashed border-emerald-300/80'
                            }`}
                          >
                            <span className="truncate">{occupant || 'Vaga livre'}</span>
                            <Edit3 className="w-3 h-3 opacity-0 group-hover:opacity-60 shrink-0" />
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Topo + Sub-abas */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Turmas e piscinas</h2>
        </div>

        {/* Sub-abas */}
        <div className="inline-flex p-1 rounded-2xl bg-white border border-slate-200 shadow-xs self-start">
          <button
            onClick={() => setActiveTab('hidro')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'hidro'
                ? 'bg-acqua-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Waves className="w-3.5 h-3.5" />
            Vagas Hidro ({vagasHidro.length})
          </button>
          <button
            onClick={() => setActiveTab('pilates')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'pilates'
                ? 'bg-acqua-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Vagas Pilates ({vagasPilates.length})
          </button>
          <button
            onClick={() => setActiveTab('cards')}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'cards'
                ? 'bg-acqua-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            <CalendarDays className="w-3.5 h-3.5" />
            Turmas ({classes.length})
          </button>
        </div>
      </div>

      {/* ABA 1: VAGAS HIDRO (PISCINA JANELA & PISCINA PORTA) */}
      {activeTab === 'hidro' && (
        <div className="space-y-5">
          {/* Resumo + Filtros */}
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-3 py-1 rounded-xl bg-acqua-50 text-acqua-800 font-bold border border-acqua-100">
                  Ocupação de pico: {hidroStats.peakOccupied}/{hidroStats.peakCapacity}
                </span>
                <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                  Vagas livres: {hidroStats.peakFree}
                </span>
                <span
                  className="px-3 py-1 rounded-xl bg-slate-100 text-slate-600 font-semibold border border-slate-200"
                  title="Soma total de presenças na semana contando todos os dias de cada turma (2ª/4ª/6ª e 3ª/5ª)"
                >
                  {hidroStats.weeklyPresences} presenças/semana (2ª a 6ª)
                </span>
              </div>
              <button
                type="button"
                onClick={toggleAllHidro}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] transition-colors cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
                {allHidroExpanded ? 'Recolher todos' : 'Expandir todos'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar aluno nas raias..."
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                />
              </div>

              <select
                value={hidroTimeFilter}
                onChange={(e) => setHidroTimeFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
              >
                <option value="all">Todos os Horários</option>
                {hidroTimes.map((t) => (
                  <option key={t} value={t}>Horário {t}</option>
                ))}
              </select>

              <select
                value={hidroPoolFilter}
                onChange={(e) => setHidroPoolFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
              >
                <option value="all">Ambas as Piscinas</option>
                <option value="Piscina Janela">Piscina Janela</option>
                <option value="Piscina Porta">Piscina Porta</option>
              </select>

              <select
                value={hidroGroupFilter}
                onChange={(e) => setHidroGroupFilter(e.target.value)}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
              >
                <option value="all">Todos os Dias</option>
                <option value="2ª, 4ª e 6ª">2ª, 4ª e 6ª feira</option>
                <option value="3ª e 5ª">3ª e 5ª feira</option>
              </select>
            </div>
          </div>

          {hidroPairs.map((pair) => (
            <div key={`${pair.time}-${pair.group}`} className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <Clock className="w-4 h-4 text-acqua-600" />
                <h3 className="text-sm font-extrabold text-slate-800">
                  Hidroginástica, {pair.time} ({pair.group})
                </h3>
              </div>
              <div className={`grid grid-cols-1 ${pair.janela && pair.porta ? 'xl:grid-cols-2' : ''} gap-5`}>
                {pair.janela && renderHidroBlockCard(pair.janela)}
                {pair.porta && renderHidroBlockCard(pair.porta)}
              </div>
            </div>
          ))}

          {hidroPairs.length === 0 && !loading && (
            <div className="bg-white rounded-3xl p-10 text-center text-xs text-slate-400 border border-slate-100">
              Nenhuma turma ou aluno encontrado para os filtros selecionados.
            </div>
          )}
        </div>
      )}

      {/* ABA 2: VAGAS PILATES */}
      {activeTab === 'pilates' && (
        <div className="space-y-5">
          <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-3 py-1 rounded-xl bg-acqua-50 text-acqua-800 font-bold border border-acqua-100">
                Vagas ocupadas: {pilatesStats.totalOccupied} / {pilatesStats.totalPositions}
              </span>
              <span className="px-3 py-1 rounded-xl bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">
                Vagas livres no Pilates: {pilatesStats.totalFree}
              </span>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Buscar aluno no Pilates..."
                  value={slotSearch}
                  onChange={(e) => setSlotSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                />
              </div>
              <button
                type="button"
                onClick={toggleAllPilates}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold text-[11px] shrink-0 transition-colors cursor-pointer"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
                {allPilatesExpanded ? 'Recolher' : 'Expandir'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {pilatesTimes.map((time) => {
              const slot24 = vagasPilates.find((v) => v.time === time && v.days.includes('2ª'));
              const slot35 = vagasPilates.find((v) => v.time === time && v.days.includes('3ª'));
              const q = slotSearch.trim().toLowerCase();
              const hasSearchMatch =
                Boolean(q) &&
                [...(slot24?.slots || []), ...(slot35?.slots || [])].some((sl) =>
                  (sl.student_name || '').toLowerCase().includes(q)
                );
              if (q && !hasSearchMatch) return null;

              const isExpanded = Boolean(q) || Boolean(expandedPilatesTimes[time]);
              const totalOcc = (slot24?.occupied_count || 0) + (slot35?.occupied_count || 0);
              const totalCap = (slot24?.max_capacity || 0) + (slot35?.max_capacity || 0);
              const totalFree = Math.max(0, totalCap - totalOcc);

              const renderPilatesColumn = (block?: PilatesVacancySlot, label?: string) => {
                if (!block) return null;
                return (
                  <div className="space-y-2 p-4 rounded-2xl bg-slate-50/70 border border-slate-100">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-slate-800">{label}</span>
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full ${
                          block.free_count === 0
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {block.occupied_count}/{block.max_capacity} •{' '}
                        {block.free_count === 0 ? 'Lotado' : `${block.free_count} livre(s)`}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {block.slots.map((sl) => {
                        const matches =
                          q && sl.student_name && sl.student_name.toLowerCase().includes(q);
                        return (
                          <button
                            key={sl.slot_number}
                            type="button"
                            onClick={() =>
                              openSlotEditor(
                                'pilates',
                                block.id,
                                `Pilates ${block.time} (${block.days})`,
                                sl.slot_number,
                                sl.student_name
                              )
                            }
                            className={`px-3 py-2 rounded-xl text-[11px] text-left transition-all flex items-center justify-between gap-1.5 group cursor-pointer ${
                              matches
                                ? 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                                : sl.student_name
                                ? 'bg-white hover:bg-acqua-50 text-slate-800 font-semibold border border-slate-200'
                                : 'bg-emerald-50/60 hover:bg-emerald-100 text-emerald-700 border border-dashed border-emerald-300'
                            }`}
                          >
                            <span className="truncate">
                              <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                                #{sl.slot_number}
                              </span>
                              {sl.student_name || 'Vaga livre'}
                            </span>
                            <Edit3 className="w-3 h-3 opacity-0 group-hover:opacity-60 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              };

              return (
                <div
                  key={time}
                  className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                    isExpanded
                      ? 'border-acqua-300 shadow-md shadow-acqua-600/5'
                      : 'border-slate-200/80 shadow-xs hover:border-acqua-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => togglePilatesTime(time)}
                    className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-acqua-50 text-acqua-800 font-extrabold text-xs border border-acqua-100">
                        <Clock className="w-3.5 h-3.5 text-acqua-600" />
                        {time}
                      </span>
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        {slot24 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                            2ª e 4ª: {slot24.occupied_count}/{slot24.max_capacity}
                          </span>
                        )}
                        {slot35 && (
                          <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                            3ª e 5ª: {slot35.occupied_count}/{slot35.max_capacity}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5">
                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                          totalFree === 0
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {totalFree === 0 ? 'Lotado' : `${totalFree} vaga${totalFree === 1 ? '' : 's'} livre${totalFree === 1 ? '' : 's'}`}
                      </span>
                      <span className="w-7 h-7 rounded-xl bg-slate-100 text-slate-500 flex items-center justify-center">
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-4 pt-2 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-4 animate-fade-in">
                      {renderPilatesColumn(slot24, '2ª e 4ª feira')}
                      {renderPilatesColumn(slot35, '3ª e 5ª feira')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ABA 3: VISÃO EM CARDS DAS TURMAS */}
      {activeTab === 'cards' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <select
              value={modalityFilter}
              onChange={(e) => setModalityFilter(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
            >
              <option value="all">Todas as Modalidades</option>
              <option value="Hidroginástica">Hidroginástica</option>
              <option value="Pilates">Pilates</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {classes.map((c) => {
              const linkedHidro = c.vacancy_ref
                ? vagasHidro.find((b) => b.id === c.vacancy_ref)
                : undefined;

              let totalOcc = c.enrolled_count;
              let totalCap = c.max_capacity || 1;
              let allDaysFull = totalOcc >= totalCap;
              let someDayFull = false;

              if (linkedHidro) {
                totalCap = linkedHidro.max_slots * Math.max(1, linkedHidro.days.length);
                totalOcc = linkedHidro.days.reduce(
                  (acc, d) => acc + Number(linkedHidro.occupied_by_day[d] || 0),
                  0
                );
                allDaysFull = totalOcc >= totalCap;
                someDayFull =
                  !allDaysFull &&
                  linkedHidro.days.some((d) => (linkedHidro.free_by_day[d] ?? 0) === 0);
              }

              const freeSpots = Math.max(0, totalCap - totalOcc);
              const occupancy = Math.round((totalOcc / totalCap) * 100);

              return (
                <div
                  key={c.id}
                  className="bg-white rounded-3xl p-5 border border-slate-100 shadow-sm hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <Badge variant="aqua" className="text-[10px]">
                        {c.modality}
                      </Badge>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                          allDaysFull
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : someDayFull
                            ? 'bg-amber-50 text-amber-800 border-amber-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {allDaysFull
                          ? 'Lotada'
                          : `${freeSpots} vaga${freeSpots === 1 ? '' : 's'} aberta${freeSpots === 1 ? '' : 's'}`}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900 leading-snug mb-3">{c.title}</h3>

                    <div className="space-y-2 text-xs text-slate-500 mb-4">
                      <div className="flex items-center gap-2">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {c.start_time} - {c.end_time} ({c.days_of_week})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        <span className="font-medium text-slate-700">{c.location}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          Instrutor: <strong>{c.instructor_name}</strong>
                        </span>
                      </div>
                    </div>

                    {linkedHidro && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {linkedHidro.days.map((d) => {
                          const occ = linkedHidro.occupied_by_day[d] ?? 0;
                          const free = linkedHidro.free_by_day[d] ?? 0;
                          return (
                            <span
                              key={d}
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                free === 0
                                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {d.replace(' feira', '')}: {occ}/{linkedHidro.max_slots}
                            </span>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="mb-4">
                      <div className="flex items-center justify-between text-[11px] mb-1.5 text-slate-600 font-medium">
                        <span>{linkedHidro ? 'Ocupação na Semana' : 'Ocupação da Turma'}</span>
                        <span className="font-bold text-acqua-600">
                          {totalOcc}/{totalCap} ({occupancy}%)
                        </span>
                      </div>
                      <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            allDaysFull
                              ? 'bg-rose-500'
                              : someDayFull || occupancy > 85
                              ? 'bg-amber-500'
                              : 'bg-acqua-600'
                          }`}
                          style={{ width: `${Math.min(100, occupancy)}%` }}
                        />
                      </div>
                    </div>

                    <button
                      onClick={() => setSelectedClass(c)}
                      className="w-full py-2 rounded-xl bg-slate-50 hover:bg-acqua-50 text-slate-700 hover:text-acqua-700 font-bold text-xs border border-slate-200/80 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Matricular Aluno nesta Turma
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal de Matrícula na Turma */}
      {selectedClass && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedClass(null)}
          title={`Adicionar Aluno - ${selectedClass.title}`}
          subtitle={`${selectedClass.days_of_week} às ${selectedClass.start_time} | ${selectedClass.location}`}
        >
          <div className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Selecione o Aluno</label>
              <select
                value={studentToEnroll}
                onChange={(e) => setStudentToEnroll(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              >
                <option value="">-- Escolha um aluno ativo --</option>
                {students
                  .filter((s) => s.status === 'active')
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      #{s.registration_number} {s.name} ({s.modality})
                    </option>
                  ))}
              </select>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 text-slate-500">
              Vagas disponíveis: <strong>{Math.max(0, selectedClass.max_capacity - selectedClass.enrolled_count)}</strong>
            </div>

            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelectedClass(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleEnroll}
                disabled={!studentToEnroll}
                className="px-5 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 disabled:opacity-50 text-white font-bold"
              >
                Confirmar Inscrição
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal de Edição de Vaga (Hidro ou Pilates) */}
      {editingSlot && (
        <Modal
          isOpen={true}
          onClose={() => setEditingSlot(null)}
          title={`Vaga #${editingSlot.slotNumber}: ${editingSlot.title}`}
          subtitle={editingSlot.day ? `Dia: ${editingSlot.day}` : 'Turma de Pilates'}
        >
          <form onSubmit={handleSaveSlot} className="space-y-4 text-xs">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Nome do Aluno na Vaga (deixe vazio para liberar a vaga)
              </label>
              <input
                type="text"
                value={slotNameInput}
                onChange={(e) => setSlotNameInput(e.target.value)}
                placeholder="Digite o nome ou deixe em branco para vaga livre"
                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                autoFocus
              />
            </div>

            <div className="pt-2 flex items-center justify-between gap-2">
              {editingSlot.currentName ? (
                <button
                  type="button"
                  onClick={() => setSlotNameInput('')}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 text-rose-700 border border-rose-200 font-semibold hover:bg-rose-100 cursor-pointer"
                >
                  Liberar Vaga
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Posição livre
                </span>
              )}

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSlot(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingSlot}
                  className="px-5 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold cursor-pointer"
                >
                  {savingSlot ? 'Salvando...' : 'Salvar Vaga'}
                </button>
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
