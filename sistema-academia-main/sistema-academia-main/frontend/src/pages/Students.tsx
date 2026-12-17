import React, { useState, useEffect, useMemo } from 'react';
import { api, computeUniqueStudentStats, normalizeStudentName } from '../services/api';
import { Student, StudentStatus } from '../types';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { SearchIcon as Search, PlusIcon as Plus, PhoneIcon as Phone, HeartPulseIcon as HeartPulse, CalendarIcon as Calendar, ClockIcon as Clock, MapPinIcon as MapPin, FileTextIcon as FileText, CheckCircle2Icon as CheckCircle2, Edit3Icon as Edit3, Trash2Icon as Trash2, LockIcon as Lock, UnlockIcon as Unlock, UsersIcon as Users, LayersIcon as Layers, WavesIcon as Waves, SparklesIcon as Sparkles } from '../components/icons/src';

const EMPTY_FORM = {
  ficha: '',
  name: '',
  email: '',
  phone: '',
  cpf: '',
  address: '',
  birth_date: '',
  schedule_time: '08:00',
  schedule_days: '2ª, 4ª e 6ª',
  plan: 'Plano Hidroginástica',
  modality: 'Hidroginástica',
  modalities: ['Hidroginástica'],
  monthly_fee: 180.0,
  due_day: 10,
  medical_certificate: 'Válido até 12/2026',
  medical_notes: 'Atestado médico entregue.',
  notes: '',
  status: 'active' as StudentStatus,
};

export const Students: React.FC = () => {
  const [allStudents, setAllStudents] = useState<Student[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalityFilter, setModalityFilter] = useState('all');
  const [onlyMultiModality, setOnlyMultiModality] = useState(false);

  // Modal Criar / Editar
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [formData, setFormData] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const [fullList, filteredList] = await Promise.all([
        api.getStudents(),
        api.getStudents({
          search: search || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
          modality: modalityFilter !== 'all' ? modalityFilter : undefined,
        }),
      ]);
      setAllStudents(fullList);
      setStudents(filteredList);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [search, statusFilter, modalityFilter]);

  const stats = useMemo(() => {
    const uniqueInfo = computeUniqueStudentStats(allStudents);
    const hidro = allStudents.filter((s) =>
      (s.modality || s.modalities?.[0] || '').toLowerCase().includes('hidro')
    ).length;
    const pilates = allStudents.filter((s) =>
      (s.modality || s.modalities?.[0] || '').toLowerCase().includes('pilates')
    ).length;
    const overdue = allStudents.filter((s) => s.status === 'overdue').length;
    const suspended = allStudents.filter((s) => s.status === 'suspended').length;
    return {
      ...uniqueInfo,
      hidro,
      pilates,
      overdue,
      suspended,
    };
  }, [allStudents]);

  const displayedStudents = useMemo(() => {
    if (!onlyMultiModality) return students;
    return students.filter((s) => (stats.nameCounts.get(normalizeStudentName(s.name)) || 0) > 1);
  }, [students, onlyMultiModality, stats.nameCounts]);

  const openCreateModal = () => {
    setEditingStudentId(null);
    setFormData(EMPTY_FORM);
    setIsModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudentId(student.id);
    setFormData({
      ficha: student.ficha || student.registration_number || '',
      name: student.name || '',
      email: student.email || '',
      phone: student.phone || '',
      cpf: student.cpf || '',
      address: student.address || '',
      birth_date: student.birth_date || '',
      schedule_time: student.schedule_time || '08:00',
      schedule_days: student.schedule_days || '2ª e 4ª',
      plan: student.plan || `Plano ${student.modality || 'Hidroginástica'}`,
      modality: student.modality || student.modalities?.[0] || 'Hidroginástica',
      modalities: student.modalities?.length
        ? student.modalities
        : [student.modality || 'Hidroginástica'],
      monthly_fee: Number(student.monthly_fee || 180),
      due_day: Number(student.due_day || 10),
      medical_certificate: student.medical_certificate || '',
      medical_notes: student.medical_notes || '',
      notes: student.notes || '',
      status: student.status || 'active',
    });
    setSelectedStudent(null);
    setIsModalOpen(true);
  };

  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...formData,
        registration_number: formData.ficha,
        modalities: [formData.modality || 'Hidroginástica'],
        monthly_fee: Number(formData.monthly_fee || 180),
        due_day: Number(formData.due_day || 10),
      };
      if (editingStudentId) {
        await api.updateStudent(editingStudentId, payload);
      } else {
        await api.createStudent(payload);
      }
      setIsModalOpen(false);
      setEditingStudentId(null);
      setFormData(EMPTY_FORM);
      await loadStudents();
    } catch (err: any) {
      alert(err.message || 'Erro ao salvar ficha do aluno');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleSuspend = async (student: Student) => {
    const willSuspend = student.status !== 'suspended';
    const ok = window.confirm(
      willSuspend
        ? `Trancar a matrícula de ${student.name} (${student.modality || 'Modalidade'})?`
        : `Reativar a matrícula de ${student.name}?`
    );
    if (!ok) return;
    try {
      await api.updateStudent(student.id, {
        status: willSuspend ? 'suspended' : 'active',
        month_status: willSuspend ? 'Trancado' : 'Regular',
      });
      if (selectedStudent?.id === student.id) {
        setSelectedStudent(null);
      }
      await loadStudents();
    } catch (err: any) {
      alert(err.message || 'Erro ao alterar status da matrícula');
    }
  };

  const handleDeleteStudent = async (student: Student) => {
    const ok = window.confirm(
      `Tem certeza que deseja excluir permanentemente a ficha de ${student.name}? Essa ação não pode ser desfeita.`
    );
    if (!ok) return;
    try {
      await api.deleteStudent(student.id);
      if (selectedStudent?.id === student.id) {
        setSelectedStudent(null);
      }
      await loadStudents();
    } catch (err: any) {
      alert(err.message || 'Erro ao excluir ficha');
    }
  };

  const getStatusBadge = (student: Student) => {
    if (student.needs_review) {
      return <Badge variant="warning">Cadastro incompleto</Badge>;
    }
    if (student.status === 'suspended' || student.month_status === 'Inativo' || student.month_status === 'Trancado') {
      return <Badge variant="danger">Trancado</Badge>;
    }
    if (student.month_status === 'Atrasado' || student.status === 'overdue') {
      return <Badge variant="warning">Atrasado</Badge>;
    }
    if (student.month_status === 'Sem vencimento') {
      return <Badge variant="neutral">Sem vencimento</Badge>;
    }
    return <Badge variant="success">Em dia</Badge>;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Topo com Ações */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Alunos
            </h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-acqua-100 text-acqua-800">
              {stats.uniqueStudents} alunos
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
              {stats.totalEnrollments} matrículas
            </span>
          </div>
        </div>

        <button
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-xs shadow-sm shadow-acqua-600/20 transition-all self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 " />
          Novo aluno
        </button>
      </div>

      {/* Cards Resumo (bate 100% com o Excel) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-acqua-50 text-acqua-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Alunos Únicos</div>
            <div className="text-lg font-extrabold text-slate-900 leading-tight">
              {stats.uniqueStudents}
            </div>
            <div className="text-[10px] text-slate-500">
              {stats.multiModalityStudents} fazem 2 modalidades
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-50 text-cyan-600 flex items-center justify-center shrink-0">
            <Waves className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Hidroginástica</div>
            <div className="text-lg font-extrabold text-slate-900 leading-tight">{stats.hidro}</div>
            <div className="text-[10px] text-slate-500">matrículas na piscina</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Pilates</div>
            <div className="text-lg font-extrabold text-slate-900 leading-tight">
              {stats.pilates}
            </div>
            <div className="text-[10px] text-slate-500">matrículas no estúdio</div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] font-semibold text-slate-400">Atenção / Trancados</div>
            <div className="text-lg font-extrabold text-slate-900 leading-tight">
              {stats.overdue}{' '}
              <span className="text-xs font-semibold text-slate-400">/ {stats.suspended}</span>
            </div>
            <div className="text-[10px] text-slate-500">atrasados / trancados</div>
          </div>
        </div>
      </div>

      {/* Barra de Filtros e Busca */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Buscar por nome, número da ficha (ex: 067), CPF, telefone ou observação..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-acqua-500/20 focus:border-acqua-500 text-slate-800"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
          >
            <option value="all">Todos os Status</option>
            <option value="active">Ativos / Em Dia</option>
            <option value="review">Cadastro Incompleto</option>
            <option value="overdue">Atrasados</option>
            <option value="suspended">Trancados / Inativos</option>
          </select>

          <select
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
          >
            <option value="all">Todas as Modalidades</option>
            <option value="Hidroginástica">Hidroginástica</option>
            <option value="Pilates">Pilates</option>
            <option value="Natação">Natação</option>
            <option value="Musculação">Musculação</option>
          </select>

          {stats.multiModalityStudents > 0 && (
            <button
              type="button"
              onClick={() => setOnlyMultiModality((v) => !v)}
              className={`px-3 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                onlyMultiModality
                  ? 'bg-violet-600 text-white border-violet-600'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              2 Modalidades ({stats.multiModalityStudents})
            </button>
          )}
        </div>
      </div>

      {/* Contagem do filtro atual */}
      {(search || statusFilter !== 'all' || modalityFilter !== 'all' || onlyMultiModality) && (
        <div className="flex items-center justify-between px-1 text-xs text-slate-500">
          <span>
            Exibindo <strong>{displayedStudents.length}</strong>{' '}
            {displayedStudents.length === 1 ? 'matrícula' : 'matrículas'} para o filtro atual
          </span>
          <button
            onClick={() => {
              setSearch('');
              setStatusFilter('all');
              setModalityFilter('all');
              setOnlyMultiModality(false);
            }}
            className="text-acqua-600 font-bold hover:underline cursor-pointer"
          >
            Limpar filtros
          </button>
        </div>
      )}

      {/* Tabela de Alunos e Fichas */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 px-4 text-center w-20">Ficha</th>
                <th className="py-3.5 px-6">Aluno</th>
                <th className="py-3.5 px-6">Horário</th>
                <th className="py-3.5 px-6">Modalidade</th>
                <th className="py-3.5 px-4">Atestado</th>
                <th className="py-3.5 px-4">Vencimento</th>
                <th className="py-3.5 px-4">Situação</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {displayedStudents.map((student) => {
                const countForName = stats.nameCounts.get(normalizeStudentName(student.name)) || 1;
                return (
                  <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                    {/* Número da Ficha */}
                    <td className="py-4 px-4 text-center">
                      <span className="inline-flex items-center justify-center font-mono font-bold px-2.5 py-1 rounded-lg text-xs bg-acqua-50 text-acqua-700 border border-acqua-200 shadow-xs">
                        #{student.registration_number || student.ficha || student.id.replace('s', '')}
                      </span>
                    </td>

                    {/* Aluno & Contato */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                          {student.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="font-bold text-slate-900 hover:text-acqua-600 transition-colors cursor-pointer"
                              onClick={() => setSelectedStudent(student)}
                            >
                              {student.name}
                            </span>
                            {countForName > 1 && (
                              <span
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-violet-100 text-violet-700"
                                title="Aluno matriculado em mais de uma modalidade (ex: Hidro + Pilates)"
                              >
                                {countForName} modalidades
                              </span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                            {student.phone && (
                              <span className="flex items-center gap-1 font-medium text-slate-600">
                                <Phone className="w-3 h-3 text-slate-400" /> {student.phone}
                              </span>
                            )}
                            {student.cpf && (
                              <span className="text-slate-400">CPF: {student.cpf}</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Horário & Dias */}
                    <td className="py-4 px-6">
                      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                        <Clock className="w-3.5 h-3.5 text-acqua-600 shrink-0" />
                        {student.schedule_time || 'Horário livre'}
                      </div>
                      {student.schedule_days && (
                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {student.schedule_days}
                        </div>
                      )}
                    </td>

                    {/* Modalidade */}
                    <td className="py-4 px-6">
                      <div className="font-semibold text-slate-800">
                        {student.modality || student.modalities.join(', ') || 'Hidroginástica'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        R$ {student.monthly_fee ? student.monthly_fee.toFixed(2) : '180.00'}
                      </div>
                    </td>

                    {/* Atestado & Observações */}
                    <td className="py-4 px-4">
                      <div className="space-y-1">
                        {student.medical_certificate ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" /> {student.medical_certificate}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                            Sem atestado
                          </span>
                        )}

                        {student.pending_fields && student.pending_fields.length > 0 && (
                          <div
                            className="text-[10px] text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded border border-amber-300 font-semibold truncate max-w-[180px]"
                            title={`Pendências cadastrais: ${student.pending_fields.join(', ')}`}
                          >
                            Pendente: {student.pending_fields.join(', ')}
                          </div>
                        )}

                        {student.notes && (
                          <div
                            className="text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 font-medium truncate max-w-[180px]"
                            title={student.notes}
                          >
                            {student.notes}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Dia de Vencimento */}
                    <td className="py-4 px-4 font-medium text-slate-700">
                      <div className="font-bold text-slate-900">
                        {student.due_day_missing
                          ? 'A definir'
                          : `Dia ${String(student.due_day).padStart(2, '0')}`}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {student.month_status || 'Regular'}
                      </div>
                    </td>

                    {/* Situação / Status */}
                    <td className="py-4 px-4">{getStatusBadge(student)}</td>

                    {/* Ações */}
                    <td className="py-4 px-6 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => setSelectedStudent(student)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-acqua-50 hover:border-acqua-200 hover:text-acqua-700 font-semibold text-[11px] transition-all cursor-pointer"
                        >
                          Ficha
                        </button>
                        <button
                          onClick={() => openEditModal(student)}
                          title="Editar aluno"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-acqua-50 hover:border-acqua-300 hover:text-acqua-700 transition-all cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleToggleSuspend(student)}
                          title={
                            student.status === 'suspended'
                              ? 'Reativar matrícula'
                              : 'Trancar matrícula'
                          }
                          className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                            student.status === 'suspended'
                              ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                              : 'border-amber-200 text-amber-700 hover:bg-amber-50'
                          }`}
                        >
                          {student.status === 'suspended' ? (
                            <Unlock className="w-3.5 h-3.5" />
                          ) : (
                            <Lock className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}

              {displayedStudents.length === 0 && !loading && (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-400 text-xs">
                    Nenhum aluno encontrado com os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal de Detalhes da Ficha do Aluno */}
      {selectedStudent && (
        <Modal
          isOpen={true}
          onClose={() => setSelectedStudent(null)}
          title={`Ficha #${selectedStudent.registration_number || selectedStudent.ficha || selectedStudent.id} - ${selectedStudent.name}`}
          subtitle="Ficha cadastral do aluno • Acqua Planet"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Nº da Ficha</span>
                <span className="font-mono font-bold text-sm text-acqua-700">
                  #{selectedStudent.registration_number || selectedStudent.ficha || selectedStudent.id}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">CPF</span>
                <span className="font-bold text-slate-800">
                  {selectedStudent.cpf || 'Não cadastrado'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Data de Nasc.</span>
                <span className="font-bold text-slate-800">
                  {selectedStudent.birth_date || 'Não informada'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Telefone</span>
                <span className="font-bold text-slate-800">
                  {selectedStudent.phone || 'Não informado'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Mensalidade</span>
                <span className="font-bold text-slate-800">
                  R$ {Number(selectedStudent.monthly_fee || 0).toFixed(2)}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Dia de Vencimento</span>
                <span className="font-bold text-slate-800">Dia {selectedStudent.due_day}</span>
              </div>
            </div>

            {selectedStudent.address && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400 block text-[11px] font-medium">
                    Endereço Residencial
                  </span>
                  <span className="font-semibold text-slate-800">{selectedStudent.address}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 p-4 rounded-2xl bg-acqua-50/50 border border-acqua-100">
              <div>
                <span className="text-acqua-800 block mb-0.5 font-medium">Horário da Aula</span>
                <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-acqua-600" />
                  {selectedStudent.schedule_time || 'Livre'}
                </span>
              </div>
              <div>
                <span className="text-acqua-800 block mb-0.5 font-medium">Dias da Semana</span>
                <span className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-acqua-600" />
                  {selectedStudent.schedule_days || 'Todos os dias'}
                </span>
              </div>
              <div className="col-span-2 pt-2 border-t border-acqua-100">
                <span className="text-acqua-800 block mb-0.5 font-medium">Unidade / Modalidade</span>
                <span className="font-bold text-acqua-950">
                  {selectedStudent.modality || selectedStudent.modalities.join(', ')}
                </span>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900 mb-1">
                <HeartPulse className="w-4 h-4 text-emerald-600" />
                Atestado Médico
              </div>
              <p className="text-emerald-950 font-medium">
                {selectedStudent.medical_certificate ||
                  selectedStudent.medical_notes ||
                  'Atestado não entregue / pendente.'}
              </p>
            </div>

            {selectedStudent.notes && (
              <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200">
                <div className="flex items-center gap-1 font-bold text-amber-900 mb-0.5">
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  Anotações da Ficha
                </div>
                <p className="text-amber-950 font-medium">{selectedStudent.notes}</p>
              </div>
            )}

            {selectedStudent.payments_2026 && Object.keys(selectedStudent.payments_2026).length > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-800 mb-2">
                  Pagamentos (Jan a Dez)
                </div>
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                  {Object.entries(selectedStudent.payments_2026).map(([mes, val]) => (
                    <div
                      key={mes}
                      className={`text-center py-1.5 px-1 rounded-lg border text-[10px] font-bold ${
                        val === 'Trancado'
                          ? 'bg-rose-50 border-rose-200 text-rose-700'
                          : val
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-white border-slate-200 text-slate-400'
                      }`}
                    >
                      <div>{mes}</div>
                      <div className="text-[9px] font-medium mt-0.5">{val || '—'}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => openEditModal(selectedStudent)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-xs cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Editar Ficha
                </button>
                <button
                  onClick={() => handleToggleSuspend(selectedStudent)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs cursor-pointer"
                >
                  {selectedStudent.status === 'suspended' ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" /> Reativar
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" /> Trancar
                    </>
                  )}
                </button>
                <button
                  onClick={() => handleDeleteStudent(selectedStudent)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 font-bold text-xs cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Excluir
                </button>
              </div>
              <button
                onClick={() => setSelectedStudent(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal de Cadastrar / Editar Ficha */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setEditingStudentId(null);
        }}
        title={editingStudentId ? 'Editar aluno' : 'Novo aluno'}
        subtitle="Dados cadastrais, horário e mensalidade"
        maxWidth="xl"
      >
        <form onSubmit={handleSaveStudent} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Nº da Ficha *</label>
              <input
                type="text"
                required
                value={formData.ficha}
                onChange={(e) => setFormData({ ...formData, ficha: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500 font-mono font-bold"
                placeholder="ex: 087"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-slate-600 font-semibold mb-1">
                Nome Completo do Aluno *
              </label>
              <input
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: Maria da Silva"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Telefone / Contato</label>
              <input
                type="text"
                value={formData.phone}
                onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="(21) 99999-9999"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">CPF</label>
              <input
                type="text"
                value={formData.cpf}
                onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="000.000.000-00"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Data de Nascimento</label>
              <input
                type="date"
                value={formData.birth_date}
                onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Horário da Aula</label>
              <input
                type="text"
                value={formData.schedule_time}
                onChange={(e) => setFormData({ ...formData, schedule_time: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: 08:00 ou Livre"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Dias da Semana</label>
              <input
                type="text"
                value={formData.schedule_days}
                onChange={(e) => setFormData({ ...formData, schedule_days: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: 3ª e 5ª ou 2ª, 4ª e 6ª"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Dia de Vencimento</label>
              <input
                type="number"
                min={1}
                max={31}
                value={formData.due_day}
                onChange={(e) =>
                  setFormData({ ...formData, due_day: parseInt(e.target.value || '10', 10) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Modalidade</label>
              <select
                value={formData.modality}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    modality: e.target.value,
                    plan: `Plano ${e.target.value}`,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
              >
                <option value="Hidroginástica">Hidroginástica</option>
                <option value="Pilates">Pilates</option>
                <option value="Natação">Natação</option>
                <option value="Musculação">Musculação</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Mensalidade (R$)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={formData.monthly_fee}
                onChange={(e) =>
                  setFormData({ ...formData, monthly_fee: parseFloat(e.target.value || '0') })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) =>
                  setFormData({ ...formData, status: e.target.value as StudentStatus })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
              >
                <option value="active">Ativo / Em Dia</option>
                <option value="overdue">Atrasado</option>
                <option value="suspended">Trancado / Inativo</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">
                Atestado Médico (Validade)
              </label>
              <input
                type="text"
                value={formData.medical_certificate}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    medical_certificate: e.target.value,
                    medical_notes: e.target.value,
                  })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: val. 05/26"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Observações da Ficha</label>
              <input
                type="text"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: PIX Samara, Matrícula..."
              />
            </div>
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                setIsModalOpen(false);
                setEditingStudentId(null);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 disabled:opacity-60 text-white font-bold shadow-sm shadow-acqua-600/20 cursor-pointer"
            >
              {saving ? 'Salvando...' : editingStudentId ? 'Salvar Alterações' : 'Salvar Ficha'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
