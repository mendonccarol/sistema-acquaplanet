import React, { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Student, StudentStatus } from '../types';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import {
  Search,
  Plus,
  Phone,
  Mail,
  HeartPulse,
  Calendar,
  Clock,
  MapPin,
  FileText,
  AlertCircle,
  CheckCircle2,
  Tag
} from 'lucide-react';

export const Students: React.FC = () => {
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalityFilter, setModalityFilter] = useState('all');

  // Modal de Novo Aluno
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [formData, setFormData] = useState({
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
    status: 'active' as StudentStatus
  });

  const loadStudents = async () => {
    setLoading(true);
    try {
      const data = await api.getStudents({
        search: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        modality: modalityFilter !== 'all' ? modalityFilter : undefined
      });
      setStudents(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [search, statusFilter, modalityFilter]);

  const handleCreateStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createStudent({
        ...formData,
        modalities: [formData.modality || 'Hidroginástica']
      });
      setIsModalOpen(false);
      // Reset form
      setFormData({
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
        status: 'active'
      });
      loadStudents();
    } catch (err: any) {
      alert(err.message || 'Erro ao cadastrar aluno');
    }
  };

  const getStatusBadge = (student: Student) => {
    if (student.needs_review) {
      return <Badge variant="warning">A Confirmar (Planilha)</Badge>;
    }
    if (student.status === 'suspended' || student.month_status === 'Inativo') {
      return <Badge variant="danger">Inativo / Trancado</Badge>;
    }
    if (student.month_status === 'Atrasado' || student.status === 'overdue') {
      return <Badge variant="warning">Atrasado</Badge>;
    }
    if (student.month_status === 'Sem vencimento') {
      return <Badge variant="neutral">Sem Vencimento</Badge>;
    }
    return <Badge variant="success">Em Dia / Ativo</Badge>;
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Topo com Ações e Estatísticas Rápidas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">Gestão de Alunos & Fichas</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-acqua-100 text-acqua-800">
              {students.length} {students.length === 1 ? 'aluno' : 'alunos'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Cadastro de fichas transcritas, modalidades, horários, atestados e controle de mensalidades
          </p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-xs shadow-sm shadow-acqua-600/20 transition-all self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          Cadastrar Nova Ficha
        </button>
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

        <div className="flex items-center gap-2.5">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
          >
            <option value="all">Todos os Status</option>
            <option value="active">Ativos / Em Dia</option>
            <option value="review">A Confirmar (Marcados em Amarelo)</option>
            <option value="overdue">Atrasados</option>
            <option value="suspended">Inativos</option>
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
        </div>
      </div>

      {/* Tabela de Alunos e Fichas */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                <th className="py-3.5 px-4 text-center w-20">Ficha</th>
                <th className="py-3.5 px-6">Aluno & Contato</th>
                <th className="py-3.5 px-6">Horário & Dias</th>
                <th className="py-3.5 px-6">Modalidade</th>
                <th className="py-3.5 px-4">Atestado / Obs</th>
                <th className="py-3.5 px-4">Vencimento</th>
                <th className="py-3.5 px-4">Situação</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {students.map((student) => (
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
                        <div className="font-bold text-slate-900 hover:text-acqua-600 transition-colors cursor-pointer" onClick={() => setSelectedStudent(student)}>
                          {student.name}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-400">
                          {student.phone && (
                            <span className="flex items-center gap-1 font-medium text-slate-600">
                              <Phone className="w-3 h-3 text-slate-400" /> {student.phone}
                            </span>
                          )}
                          {student.cpf && (
                            <span className="text-slate-400">
                              CPF: {student.cpf}
                            </span>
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
                      R$ {student.monthly_fee ? student.monthly_fee.toFixed(2) : '180,00'}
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
                          title={`Confirmar: ${student.pending_fields.join(', ')}`}
                        >
                          Revisar: {student.pending_fields.join(', ')}
                        </div>
                      )}

                      {student.notes && (
                        <div className="text-[11px] text-slate-700 bg-slate-50 px-2 py-0.5 rounded border border-slate-200 font-medium truncate max-w-[180px]" title={student.notes}>
                          {student.notes}
                        </div>
                      )}
                    </div>
                  </td>

                  {/* Dia de Vencimento */}
                  <td className="py-4 px-4 font-medium text-slate-700">
                    <div className="font-bold text-slate-900">
                      {student.due_day_missing ? 'A definir' : `Dia ${String(student.due_day).padStart(2, '0')}`}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {student.month_status || 'Regular'}
                    </div>
                  </td>

                  {/* Situação / Status */}
                  <td className="py-4 px-4">
                    {getStatusBadge(student)}
                  </td>

                  {/* Ações */}
                  <td className="py-4 px-6 text-right">
                    <button
                      onClick={() => setSelectedStudent(student)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-acqua-50 hover:border-acqua-200 hover:text-acqua-700 font-semibold text-[11px] transition-all cursor-pointer"
                    >
                      Ver Ficha
                    </button>
                  </td>
                </tr>
              ))}

              {students.length === 0 && !loading && (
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
          subtitle={`Cadastrado na Academia Acqua Planet`}
        >
          <div className="space-y-4 text-xs">
            {/* Bloco 1: Identificação e Ficha */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-100">
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Nº da Ficha</span>
                <span className="font-mono font-bold text-sm text-acqua-700">#{selectedStudent.registration_number || selectedStudent.ficha || selectedStudent.id}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">CPF</span>
                <span className="font-bold text-slate-800">{selectedStudent.cpf || 'Não cadastrado'}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Data de Nasc.</span>
                <span className="font-bold text-slate-800">{selectedStudent.birth_date || 'Não informada'}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Telefone</span>
                <span className="font-bold text-slate-800">{selectedStudent.phone || 'Não informado'}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">E-mail</span>
                <span className="font-bold text-slate-800 truncate block">{selectedStudent.email || 'Não informado'}</span>
              </div>
              <div>
                <span className="text-slate-400 block mb-0.5 font-medium">Dia de Vencimento</span>
                <span className="font-bold text-slate-800">Dia {selectedStudent.due_day}</span>
              </div>
            </div>

            {/* Endereço */}
            {selectedStudent.address && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 flex items-start gap-2">
                <MapPin className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                <div>
                  <span className="text-slate-400 block text-[11px] font-medium">Endereço Residencial</span>
                  <span className="font-semibold text-slate-800">{selectedStudent.address}</span>
                </div>
              </div>
            )}

            {/* Bloco 2: Aulas, Modalidade e Horários */}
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
                <span className="font-bold text-acqua-950">{selectedStudent.modality || selectedStudent.modalities.join(', ')}</span>
              </div>
            </div>

            {/* Bloco 3: Atestado e Observações Médicas */}
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900 mb-1">
                <HeartPulse className="w-4 h-4 text-emerald-600" />
                Atestado Médico
              </div>
              <p className="text-emerald-950 font-medium">
                {selectedStudent.medical_certificate || selectedStudent.medical_notes || 'Atestado não entregue / pendente.'}
              </p>
            </div>

            {/* Observações da Ficha */}
            {selectedStudent.notes && (
              <div className="p-3.5 rounded-2xl bg-amber-50/60 border border-amber-200">
                <div className="flex items-center gap-1 font-bold text-amber-900 mb-0.5">
                  <FileText className="w-3.5 h-3.5 text-amber-600" />
                  Anotações da Ficha
                </div>
                <p className="text-amber-950 font-medium">{selectedStudent.notes}</p>
              </div>
            )}

            {/* Controle de Pagamento Anual JAN-DEZ */}
            {selectedStudent.payments_2026 && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                <div className="font-bold text-slate-800 mb-2">Controle de Pagamentos (JAN – DEZ)</div>
                <div className="grid grid-cols-6 sm:grid-cols-12 gap-1.5">
                  {Object.entries(selectedStudent.payments_2026).map(([mes, val]) => (
                    <div
                      key={mes}
                      className={`text-center py-1.5 px-1 rounded-lg border text-[10px] font-bold ${
                        val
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

            <div className="pt-2 flex justify-end">
              <button
                onClick={() => setSelectedStudent(null)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs cursor-pointer"
              >
                Fechar Ficha
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* Modal de Cadastrar Nova Ficha */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Cadastrar Nova Ficha de Aluno"
        subtitle="Preencha os dados da ficha, horários, modalidade e atestado"
        maxWidth="xl"
      >
        <form onSubmit={handleCreateStudent} className="space-y-4 text-xs">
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
              <label className="block text-slate-600 font-semibold mb-1">Nome Completo do Aluno *</label>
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

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Endereço Residencial</label>
            <input
              type="text"
              value={formData.address}
              onChange={(e) => setFormData({ ...formData, address: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              placeholder="Rua, número, bairro..."
            />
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
              <select
                value={formData.due_day}
                onChange={(e) => setFormData({ ...formData, due_day: parseInt(e.target.value) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              >
                <option value={5}>Dia 05</option>
                <option value={10}>Dia 10</option>
                <option value={15}>Dia 15</option>
                <option value={20}>Dia 20</option>
                <option value={25}>Dia 25</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Unidade / Modalidade</label>
              <input
                type="text"
                value={formData.modality}
                onChange={(e) => setFormData({ ...formData, modality: e.target.value, plan: `Plano ${e.target.value}` })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: Hidroginástica ou Natação Adulto"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Atestado Médico (Validade)</label>
              <input
                type="text"
                value={formData.medical_certificate}
                onChange={(e) => setFormData({ ...formData, medical_certificate: e.target.value, medical_notes: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                placeholder="ex: val. 05/26"
              />
            </div>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Observações da Ficha</label>
            <input
              type="text"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              placeholder="ex: Renovou em 10/05, Pix Samara, Matrícula..."
            />
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold shadow-sm shadow-acqua-600/20 cursor-pointer"
            >
              Salvar Ficha
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
