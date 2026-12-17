import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import {
  NfseCompanyConfig,
  NfseBatch,
  NfseItem,
  EligibleStudent,
  CertificateStatus,
  NfseItemStatus
} from '../types';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import {
  FileText,
  ShieldCheck,
  ShieldAlert,
  Lock,
  Plus,
  Send,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Eye,
  Edit2,
  Calendar,
  Building2,
  AlertCircle,
  Clock,
  Layers,
  FileCode,
  CheckCheck
} from 'lucide-react';

export const Nfse: React.FC = () => {
  const { currentUser, isAdmin, profiles, switchUserById } = useAuth();

  // Estados principais
  const [activeTab, setActiveTab] = useState<'batches' | 'eligible' | 'config'>('batches');
  const [selectedCompetence, setSelectedCompetence] = useState('2026-10');
  const [loading, setLoading] = useState(true);

  // Dados carregados da API
  const [batches, setBatches] = useState<NfseBatch[]>([]);
  const [eligibleStudents, setEligibleStudents] = useState<EligibleStudent[]>([]);
  const [companyConfig, setCompanyConfig] = useState<NfseCompanyConfig | null>(null);
  const [certStatus, setCertStatus] = useState<CertificateStatus | null>(null);

  // Seleção de alunos para novo lote
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [batchNotes, setBatchNotes] = useState('');

  // Modal de Detalhes / Revisão do Lote
  const [viewingBatch, setViewingBatch] = useState<NfseBatch | null>(null);
  const [batchItems, setBatchItems] = useState<NfseItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  // Modal de Aprovação Explícita
  const [approvingBatch, setApprovingBatch] = useState<NfseBatch | null>(null);
  const [approvalNotes, setApprovalNotes] = useState('');
  const [isApproving, setIsApproving] = useState(false);

  // Modal de Transmissão
  const [transmittingBatchId, setTransmittingBatchId] = useState<string | null>(null);

  // Modal de Edição de Item
  const [editingItem, setEditingItem] = useState<NfseItem | null>(null);
  const [editFormData, setEditFormData] = useState({
    student_name: '',
    student_cpf: '',
    amount: 0,
    service_description: ''
  });

  // Modal de XML
  const [viewingXml, setViewingXml] = useState<{ dps_id: string; xml_content: string } | null>(null);

  // Mensagens e Alertas
  const [feedbackMessage, setFeedbackMessage] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const loadData = async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const [batchesRes, eligibleRes, configRes, certRes] = await Promise.all([
        api.getNfseBatches(undefined, undefined, currentUser.role),
        api.getEligibleStudents(selectedCompetence, currentUser.role),
        api.getNfseConfig(currentUser.role),
        api.getNfseCertificateStatus(currentUser.role)
      ]);
      setBatches(batchesRes);
      setEligibleStudents(eligibleRes);
      setCompanyConfig(configRes);
      setCertStatus(certRes);
    } catch (e: any) {
      console.error(e);
      setFeedbackMessage({ type: 'error', text: e.message || 'Erro ao carregar dados fiscais' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [currentUser, selectedCompetence]);

  // Se o usuário não for administrador:
  if (!isAdmin) {
    const adminProfiles = profiles.filter((p) => p.role === 'admin');
    return (
      <div className="max-w-2xl mx-auto my-12 bg-white rounded-3xl p-8 border border-slate-100 shadow-xl text-center animate-fade-in">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-100">
          <Lock className="w-8 h-8 stroke-[2.2]" />
        </div>
        <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
          Acesso Restrito ao Módulo de NFS-e Nacional
        </h3>
        <p className="mt-2 text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
          Você está visualizando o sistema como <strong>{currentUser.name}</strong> ({currentUser.specialty}).
          A emissão fiscal, homologação de lotes e envio de DPS exigem perfil de <strong>Administrador</strong>.
        </p>

        <div className="mt-8 p-5 rounded-2xl bg-slate-50 border border-slate-200/70 text-left">
          <div className="text-xs font-bold text-slate-700 mb-3 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-acqua-600" />
            Alternar para um dos 2 Administradores para gerenciar as Notas Fiscais:
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {adminProfiles.map((adm) => (
              <button
                key={adm.id}
                onClick={() => switchUserById(adm.id)}
                className="flex items-center gap-3 p-3 rounded-xl bg-white border border-slate-200 hover:border-acqua-500 hover:shadow-md transition-all text-left"
              >
                <img src={adm.avatar_url} alt="" className="w-9 h-9 rounded-full object-cover" />
                <div>
                  <div className="text-xs font-bold text-slate-900">{adm.name}</div>
                  <div className="text-[10px] text-slate-400">{adm.specialty}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Cálculos de KPIs
  const totalEligible = eligibleStudents.length;
  const eligibleAmount = eligibleStudents.reduce((acc, s) => acc + s.amount, 0);
  const issuedItemsCount = batches
    .filter((b) => b.status === 'completed')
    .reduce((acc, b) => acc + b.total_items, 0);
  const inReviewBatchesCount = batches.filter((b) => b.status === 'in_review').length;
  const approvedBatchesCount = batches.filter((b) => b.status === 'approved').length;

  // Ações de Lote
  const handleOpenBatchDetails = async (batch: NfseBatch) => {
    setViewingBatch(batch);
    setLoadingItems(true);
    try {
      const res = await api.getNfseBatchDetails(batch.id, currentUser.role);
      setBatchItems(res.items);
    } catch (err: any) {
      alert(err.message || 'Erro ao carregar itens do lote');
    } finally {
      setLoadingItems(false);
    }
  };

  const handleCreateBatch = async () => {
    if (selectedStudentIds.length === 0) {
      alert('Selecione pelo menos um aluno para gerar o lote.');
      return;
    }
    try {
      const res = await api.createNfseBatch(
        {
          competence: selectedCompetence,
          selected_student_ids: selectedStudentIds,
          notes: batchNotes
        },
        currentUser.role
      );
      setFeedbackMessage({ type: 'success', text: res.message });
      setSelectedStudentIds([]);
      setBatchNotes('');
      setActiveTab('batches');
      loadData();
    } catch (err: any) {
      alert(err.message || 'Erro ao criar lote de emissão');
    }
  };

  const handleApproveBatch = async () => {
    if (!approvingBatch) return;
    setIsApproving(true);
    try {
      const res = await api.approveNfseBatch(
        approvingBatch.id,
        currentUser.name,
        approvalNotes,
        currentUser.role
      );
      setFeedbackMessage({ type: 'success', text: res.message });
      setApprovingBatch(null);
      setApprovalNotes('');
      loadData();
      if (viewingBatch?.id === approvingBatch.id) {
        handleOpenBatchDetails(res.batch);
      }
    } catch (err: any) {
      alert(err.message || 'Erro ao aprovar lote');
    } finally {
      setIsApproving(false);
    }
  };

  const handleTransmitBatch = async (batchId: string) => {
    if (!confirm('Deseja iniciar a transmissão das DPS aprovadas para a API oficial do Sistema Nacional da NFS-e?')) {
      return;
    }
    setTransmittingBatchId(batchId);
    try {
      const res = await api.transmitNfseBatch(batchId, currentUser.role);
      setFeedbackMessage({ type: 'success', text: res.message });
      loadData();
      if (viewingBatch?.id === batchId) {
        handleOpenBatchDetails(res.batch);
      }
    } catch (err: any) {
      alert(err.message || 'Erro ao transmitir lote');
    } finally {
      setTransmittingBatchId(null);
    }
  };

  const handleReconcileItem = async (itemId: string) => {
    try {
      const res = await api.reconcileNfseItem(itemId, currentUser.role);
      setFeedbackMessage({ type: 'info', text: res.message });
      if (viewingBatch) {
        const updatedItems = batchItems.map((it) => (it.id === itemId ? res.item : it));
        setBatchItems(updatedItems);
      }
      loadData();
    } catch (err: any) {
      alert(err.message || 'Erro ao reconciliar item');
    }
  };

  const handleOpenXml = async (itemId: string) => {
    try {
      const res = await api.getNfseItemXml(itemId, currentUser.role);
      setViewingXml(res);
    } catch (err: any) {
      alert(err.message || 'Erro ao obter XML');
    }
  };

  const handleOpenEditItem = (item: NfseItem) => {
    setEditingItem(item);
    setEditFormData({
      student_name: item.student_name,
      student_cpf: item.student_cpf,
      amount: item.amount,
      service_description: item.service_description
    });
  };

  const handleSaveEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    try {
      const updated = await api.updateNfseItem(editingItem.id, editFormData, currentUser.role);
      setBatchItems(batchItems.map((it) => (it.id === updated.id ? updated : it)));
      setEditingItem(null);
      setFeedbackMessage({ type: 'success', text: 'Item retificado com sucesso antes da aprovação.' });
    } catch (err: any) {
      alert(err.message || 'Erro ao atualizar dados do item');
    }
  };

  const getStatusBadge = (status: NfseItemStatus | string) => {
    switch (status) {
      case 'draft':
      case 'in_review':
        return <Badge variant="warning">Em Revisão</Badge>;
      case 'approved':
        return <Badge variant="info">Aprovado</Badge>;
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
            <RefreshCw className="w-3 h-3 animate-spin text-purple-600" />
            Em Processamento
          </span>
        );
      case 'issued':
        return <Badge variant="success">Emitido com Sucesso</Badge>;
      case 'rejected':
        return <Badge variant="danger">Rejeitado</Badge>;
      case 'to_confirm':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            Resultado a Confirmar
          </span>
        );
      case 'completed':
        return <Badge variant="success">Concluído</Badge>;
      default:
        return <Badge variant="neutral">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Topo do Módulo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-acqua-100 text-acqua-800 text-[11px] font-bold mb-1">
            <FileText className="w-3.5 h-3.5" />
            Sistema Nacional da NFS-e • Padrão DPS
          </div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Automação de Emissão de Notas Fiscais
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            São Gonçalo - RJ (IBGE 3304904) • Simples Nacional • Código Tributação: 06.04.01
          </p>
        </div>

        {/* Badge do Certificado Digital & Ambiente */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 shadow-sm flex items-center gap-2">
            <div
              className={`w-2.5 h-2.5 rounded-full ${
                certStatus?.configured ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
              }`}
            />
            <div className="text-left">
              <div className="text-[10px] font-bold text-slate-800 leading-none">
                {certStatus?.configured ? 'Certificado A1 Ativo' : 'Modo Seguro Homologação'}
              </div>
              <div className="text-[9px] text-slate-400 mt-0.5">
                Produção Restrita (Sem valor fiscal)
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Alerta de Feedback */}
      {feedbackMessage && (
        <div
          className={`p-4 rounded-2xl flex items-center justify-between text-xs font-semibold ${
            feedbackMessage.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : feedbackMessage.type === 'error'
              ? 'bg-rose-50 text-rose-800 border border-rose-200'
              : 'bg-blue-50 text-blue-800 border border-blue-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackMessage.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            )}
            <span>{feedbackMessage.text}</span>
          </div>
          <button
            onClick={() => setFeedbackMessage(null)}
            className="text-[11px] underline hover:opacity-80"
          >
            Dispensar
          </button>
        </div>
      )}

      {/* Seletor de Competência e Navegação de Abas */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-white rounded-2xl border border-slate-100 shadow-sm">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-acqua-600" />
          <span className="text-xs font-bold text-slate-700">Competência de Faturamento:</span>
          <select
            value={selectedCompetence}
            onChange={(e) => setSelectedCompetence(e.target.value)}
            className="text-xs font-bold text-slate-800 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-acqua-500"
          >
            <option value="2026-10">Outubro / 2026 (Atual)</option>
            <option value="2026-09">Setembro / 2026 (Homologado)</option>
            <option value="2026-08">Agosto / 2026</option>
            <option value="2026-11">Novembro / 2026</option>
          </select>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('batches')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'batches'
                ? 'bg-white text-acqua-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lotes de Emissão ({batches.length})
          </button>
          <button
            onClick={() => setActiveTab('eligible')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'eligible'
                ? 'bg-white text-acqua-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Alunos Elegíveis ({totalEligible})
          </button>
          <button
            onClick={() => setActiveTab('config')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === 'config'
                ? 'bg-white text-acqua-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Configuração Fiscal
          </button>
        </div>
      </div>

      {/* Grid de KPIs Fiscais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Alunos Elegíveis no Mês"
          value={totalEligible.toString()}
          subtitle={`Total a faturar: R$ ${eligibleAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
          icon={Layers}
          colorScheme="teal"
        />
        <StatCard
          title="Lotes em Revisão"
          value={inReviewBatchesCount.toString()}
          subtitle="Aguardando validação manual"
          icon={Clock}
          colorScheme="amber"
        />
        <StatCard
          title="Lotes Aprovados"
          value={approvedBatchesCount.toString()}
          subtitle="Prontos para transmissão"
          icon={CheckCheck}
          colorScheme="blue"
        />
        <StatCard
          title="Notas Emitidas (Homologadas)"
          value={issuedItemsCount.toString()}
          subtitle="Transmitidas com sucesso"
          icon={CheckCircle2}
          colorScheme="green"
        />
      </div>

      {/* ======================================================== */}
      {/* ABA 1: LOTES DE EMISSÃO                                  */}
      {/* ======================================================== */}
      {activeTab === 'batches' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Lotes de Declarações de Serviço (DPS)</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Revise cuidadosamente os dados cadastrais e valores antes de qualquer aprovação.
              </p>
            </div>
            <button
              onClick={() => setActiveTab('eligible')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-xs transition-all shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Novo Lote com Alunos
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-y border-slate-100">
                <tr>
                  <th className="py-3 px-4">Lote / Identificador</th>
                  <th className="py-3 px-4">Competência</th>
                  <th className="py-3 px-4">Itens</th>
                  <th className="py-3 px-4">Valor Total</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Aprovação</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((batch) => (
                  <tr key={batch.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{batch.batch_number}</div>
                      <div className="text-[10px] text-slate-400 truncate max-w-xs">{batch.notes}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-700">{batch.competence}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">{batch.total_items} notas</td>
                    <td className="py-3.5 px-4 font-extrabold text-emerald-600">
                      R$ {batch.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3.5 px-4">{getStatusBadge(batch.status)}</td>
                    <td className="py-3.5 px-4">
                      {batch.approved_by ? (
                        <div>
                          <div className="text-[11px] font-bold text-slate-800 flex items-center gap-1">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                            {batch.approved_by}
                          </div>
                          <div className="text-[9px] text-slate-400">
                            {new Date(batch.approved_at || '').toLocaleString('pt-BR')}
                          </div>
                        </div>
                      ) : (
                        <span className="text-[10px] text-amber-600 font-semibold flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Pendente de aprovação
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => handleOpenBatchDetails(batch)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold text-[11px] flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          Revisar
                        </button>

                        {batch.status === 'in_review' && (
                          <button
                            onClick={() => setApprovingBatch(batch)}
                            className="px-2.5 py-1.5 rounded-lg bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-sm"
                          >
                            <ShieldCheck className="w-3 h-3" />
                            Aprovar
                          </button>
                        )}

                        {batch.status === 'approved' && (
                          <button
                            onClick={() => handleTransmitBatch(batch.id)}
                            disabled={transmittingBatchId === batch.id}
                            className="px-2.5 py-1.5 rounded-lg bg-vital-600 hover:bg-vital-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-sm disabled:opacity-50"
                          >
                            <Send className="w-3 h-3" />
                            {transmittingBatchId === batch.id ? 'Transmitindo...' : 'Transmitir DPS'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ABA 2: ALUNOS & MENSALIDADES ELEGÍVEIS                   */}
      {/* ======================================================== */}
      {activeTab === 'eligible' && (
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Alunos Elegíveis para Emissão — Competência {selectedCompetence}
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Selecione os clientes para criar um novo lote em rascunho com snapshot dos dados cadastrais.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const eligibleIds = eligibleStudents.filter((s) => s.can_issue).map((s) => s.student_id);
                  setSelectedStudentIds(eligibleIds);
                }}
                className="px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 font-bold text-xs hover:bg-slate-50"
              >
                Selecionar Todos Elegíveis
              </button>
              <button
                onClick={handleCreateBatch}
                disabled={selectedStudentIds.length === 0}
                className="px-4 py-2 rounded-xl bg-vital-600 hover:bg-vital-700 text-white font-bold text-xs shadow-sm shadow-vital-600/20 disabled:opacity-40"
              >
                Criar Lote ({selectedStudentIds.length} selecionados)
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-bold border-y border-slate-100">
                <tr>
                  <th className="py-3 px-4 w-10">
                    <input
                      type="checkbox"
                      checked={
                        selectedStudentIds.length > 0 &&
                        selectedStudentIds.length === eligibleStudents.filter((s) => s.can_issue).length
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedStudentIds(eligibleStudents.filter((s) => s.can_issue).map((s) => s.student_id));
                        } else {
                          setSelectedStudentIds([]);
                        }
                      }}
                      className="rounded text-acqua-600 focus:ring-acqua-500"
                    />
                  </th>
                  <th className="py-3 px-4">Aluno / Tomador</th>
                  <th className="py-3 px-4">CPF (Mascarado)</th>
                  <th className="py-3 px-4">Plano</th>
                  <th className="py-3 px-4">Valor Mensalidade</th>
                  <th className="py-3 px-4">Situação Fiscal</th>
                  <th className="py-3 px-4">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {eligibleStudents.map((st) => (
                  <tr key={st.student_id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.includes(st.student_id)}
                        disabled={!st.can_issue}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedStudentIds([...selectedStudentIds, st.student_id]);
                          } else {
                            setSelectedStudentIds(selectedStudentIds.filter((id) => id !== st.student_id));
                          }
                        }}
                        className="rounded text-acqua-600 focus:ring-acqua-500 disabled:opacity-30"
                      />
                    </td>
                    <td className="py-3 px-4 font-bold text-slate-900">{st.student_name}</td>
                    <td className="py-3 px-4">
                      <div className="font-mono text-slate-700">{st.student_cpf_masked}</div>
                      {!st.is_cpf_valid && (
                        <div className="text-[10px] text-rose-600 font-semibold mt-0.5">
                          {st.cpf_validation_message}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{st.plan}</td>
                    <td className="py-3 px-4 font-extrabold text-slate-900">
                      R$ {st.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </td>
                    <td className="py-3 px-4">
                      {st.can_issue ? (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Pronto para Lote
                        </span>
                      ) : (
                        getStatusBadge(st.status)
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {st.existing_batch_id ? (
                        <button
                          onClick={() => {
                            const b = batches.find((x) => x.id === st.existing_batch_id);
                            if (b) handleOpenBatchDetails(b);
                          }}
                          className="text-[10px] text-acqua-600 underline font-semibold"
                        >
                          Ver no Lote
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">Nenhum</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* ABA 3: CONFIGURAÇÃO FISCAL DO PRESTADOR                  */}
      {/* ======================================================== */}
      {activeTab === 'config' && companyConfig && (
        <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">
                Parâmetros Fiscais da Academia — São Gonçalo / RJ
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Configurações da empresa emissora conforme a Tabela Nacional de Tributação e Sefin Nacional.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold">
              <Building2 className="w-4 h-4 text-acqua-600" />
              CNPJ: {companyConfig.cnpj}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Razão Social</span>
              <div className="font-extrabold text-slate-900">{companyConfig.corporate_name}</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Nome Fantasia</span>
              <div className="font-extrabold text-slate-900">{companyConfig.trade_name}</div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Município Prestador</span>
              <div className="font-extrabold text-slate-900">
                São Gonçalo - RJ (Código IBGE: {companyConfig.ibge_city_code})
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Código de Tributação</span>
              <div className="font-extrabold text-acqua-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-acqua-600" />
                {companyConfig.default_ctribnac} — Natação, Ginástica e Atividades Físicas
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1 md:col-span-2">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Descrição Padrão</span>
              <div className="font-medium text-slate-800">{companyConfig.default_service_desc}</div>
            </div>
          </div>

          {/* Status do Certificado e Recomendações */}
          <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50 to-acqua-50/50 border border-acqua-100 space-y-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-acqua-600" />
              <h4 className="text-xs font-bold text-slate-900">Diretrizes de Autenticação e Certificado Digital ICP-Brasil</h4>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              O Sistema Nacional da NFS-e exige conexão com <strong>mTLS</strong> e assinatura digital da DPS via certificado digital padrão ICP-Brasil (tipo A1 em arquivo PKCS#12 <code>.pfx</code>).
              Enquanto o responsável pela empresa não disponibilizar o arquivo seguro no servidor, a emissão opera em <strong>Modo Seguro Homologação</strong>, permitindo validar o fluxo completo sem risco tributário ou fiscal.
            </p>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: REVISÃO DETALHADA DO LOTE (SNAPSHOT & ITENS)      */}
      {/* ======================================================== */}
      {viewingBatch && (
        <Modal
          isOpen={!!viewingBatch}
          onClose={() => setViewingBatch(null)}
          title={`Revisão Detalhada: Lote ${viewingBatch.batch_number}`}
        >
          <div className="space-y-5">
            {/* Resumo do Lote */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div>
                <span className="text-slate-400 font-medium">Competência:</span>
                <span className="ml-1 font-bold text-slate-800">{viewingBatch.competence}</span>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Quantidade:</span>
                <span className="ml-1 font-bold text-slate-800">{viewingBatch.total_items} notas</span>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Valor Total:</span>
                <span className="ml-1 font-extrabold text-emerald-600">
                  R$ {viewingBatch.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-slate-400 font-medium">Status:</span>
                <span className="ml-1.5">{getStatusBadge(viewingBatch.status)}</span>
              </div>
            </div>

            {/* Aviso de Imutabilidade Pós-Aprovação */}
            {viewingBatch.status === 'approved' && (
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  <strong>Lote Aprovado por {viewingBatch.approved_by}</strong> em{' '}
                  {new Date(viewingBatch.approved_at || '').toLocaleString('pt-BR')}. Os dados cadastrais estão
                  congelados em snapshot imutável.
                </span>
              </div>
            )}

            {/* Tabela de Itens */}
            <div className="max-h-96 overflow-y-auto border border-slate-100 rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500 font-bold sticky top-0 border-b border-slate-100">
                  <tr>
                    <th className="py-2.5 px-3">Aluno / Tomador</th>
                    <th className="py-2.5 px-3">CPF</th>
                    <th className="py-2.5 px-3">Valor</th>
                    <th className="py-2.5 px-3">Identificador DPS</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {batchItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/60">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900">{item.student_name}</div>
                        <div className="text-[10px] text-slate-400 truncate max-w-xs">{item.service_description}</div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {item.student_cpf_masked || item.student_cpf}
                        {item.cpf_error && (
                          <div className="text-[9px] text-rose-600 font-semibold">{item.cpf_error}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-extrabold text-slate-900">
                        R$ {item.amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[10px] text-slate-500">{item.dps_id}</td>
                      <td className="py-2.5 px-3">
                        {getStatusBadge(item.status)}
                        {item.nfse_number && (
                          <div className="text-[10px] text-emerald-700 font-mono font-bold mt-0.5">
                            NFS-e Nº {item.nfse_number}
                          </div>
                        )}
                        {item.error_message && (
                          <div className="text-[10px] text-rose-600 font-semibold mt-0.5 max-w-xs truncate">
                            {item.error_message}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenXml(item.id)}
                            title="Visualizar XML da DPS"
                            className="p-1 rounded hover:bg-slate-100 text-slate-500"
                          >
                            <FileCode className="w-3.5 h-3.5" />
                          </button>

                          {item.status === 'in_review' && (
                            <button
                              onClick={() => handleOpenEditItem(item)}
                              title="Retificar dados antes da aprovação"
                              className="p-1 rounded hover:bg-slate-100 text-acqua-600"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          {item.status === 'to_confirm' && (
                            <button
                              onClick={() => handleReconcileItem(item.id)}
                              className="px-2 py-1 rounded bg-amber-500 hover:bg-amber-600 text-white font-bold text-[10px]"
                            >
                              Reconciliar
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Rodapé de Ações do Lote */}
            <div className="pt-2 flex items-center justify-between border-t border-slate-100">
              <button
                onClick={() => setViewingBatch(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Fechar
              </button>

              <div className="flex items-center gap-2">
                {viewingBatch.status === 'in_review' && (
                  <button
                    onClick={() => {
                      setApprovingBatch(viewingBatch);
                    }}
                    className="px-4 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Aprovar Lote Formalmente
                  </button>
                )}

                {viewingBatch.status === 'approved' && (
                  <button
                    onClick={() => handleTransmitBatch(viewingBatch.id)}
                    disabled={transmittingBatchId === viewingBatch.id}
                    className="px-4 py-2 rounded-xl bg-vital-600 hover:bg-vital-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    <Send className="w-4 h-4" />
                    {transmittingBatchId === viewingBatch.id ? 'Transmitindo...' : 'Transmitir Lote para Sefin Nacional'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* ======================================================== */}
      {/* MODAL: APROVAÇÃO EXPLÍCITA COM SNAPSHOT                  */}
      {/* ======================================================== */}
      {approvingBatch && (
        <Modal
          isOpen={!!approvingBatch}
          onClose={() => setApprovingBatch(null)}
          title={`Aprovação Formal: Lote ${approvingBatch.batch_number}`}
        >
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <div className="font-extrabold text-amber-950">Atenção: Ação Irreversível de Snapshot Fiscal</div>
                A aprovação formal congela os dados cadastrais (nomes, CPFs, valores e alíquotas) em uma versão imutável
                para envio ao Sistema Nacional da NFS-e. Alterações futuras no cadastro do aluno não afetarão este lote.
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Aprovador Responsável:</span>
                <span className="font-bold text-slate-800">{currentUser.name} (Admin)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Total de Notas do Lote:</span>
                <span className="font-bold text-slate-800">{approvingBatch.total_items} declarações</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500 font-medium">Valor Total Agregado:</span>
                <span className="font-extrabold text-emerald-600">
                  R$ {approvingBatch.total_amount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-700">Observações da Auditoria de Aprovação (Opcional):</label>
              <textarea
                value={approvalNotes}
                onChange={(e) => setApprovalNotes(e.target.value)}
                placeholder="Ex: Dados cadastrais conferidos e aprovados para envio no lote regular."
                className="w-full text-xs p-3 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-acqua-500"
                rows={2}
              />
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setApprovingBatch(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleApproveBatch}
                disabled={isApproving}
                className="px-4 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold flex items-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" />
                {isApproving ? 'Gravando Snapshot...' : 'Confirmar e Aprovar Lote'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ======================================================== */}
      {/* MODAL: EDIÇÃO / RETIFICAÇÃO DE ITEM ANTES DA APROVAÇÃO   */}
      {/* ======================================================== */}
      {editingItem && (
        <Modal
          isOpen={!!editingItem}
          onClose={() => setEditingItem(null)}
          title={`Retificar Item: ${editingItem.student_name}`}
        >
          <form onSubmit={handleSaveEditItem} className="space-y-4 text-xs">
            <div>
              <label className="font-bold text-slate-700">Nome do Tomador:</label>
              <input
                type="text"
                value={editFormData.student_name}
                onChange={(e) => setEditFormData({ ...editFormData, student_name: e.target.value })}
                className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-acqua-500"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-700">CPF do Tomador:</label>
              <input
                type="text"
                value={editFormData.student_cpf}
                onChange={(e) => setEditFormData({ ...editFormData, student_cpf: e.target.value })}
                className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-acqua-500"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-700">Valor do Serviço (R$):</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={editFormData.amount}
                onChange={(e) => setEditFormData({ ...editFormData, amount: parseFloat(e.target.value) || 0 })}
                className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-acqua-500"
                required
              />
            </div>

            <div>
              <label className="font-bold text-slate-700">Descrição do Serviço:</label>
              <textarea
                value={editFormData.service_description}
                onChange={(e) => setEditFormData({ ...editFormData, service_description: e.target.value })}
                className="w-full mt-1 p-2.5 rounded-xl border border-slate-200 focus:ring-2 focus:ring-acqua-500"
                rows={2}
                required
              />
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold"
              >
                Salvar Retificação
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* ======================================================== */}
      {/* MODAL: VISUALIZAÇÃO DO XML DA DPS                        */}
      {/* ======================================================== */}
      {viewingXml && (
        <Modal
          isOpen={!!viewingXml}
          onClose={() => setViewingXml(null)}
          title={`XML da DPS: ${viewingXml.dps_id}`}
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-500">
              Arquivo estruturado conforme o leiaute oficial do Sistema Nacional da NFS-e (SNNFSE):
            </p>
            <pre className="p-4 rounded-2xl bg-slate-900 text-emerald-400 font-mono text-[11px] overflow-x-auto max-h-96">
              {viewingXml.xml_content}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setViewingXml(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
              >
                Fechar
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
};
