import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { FinancialTransaction, FinancialSummary, Student } from '../types';
import { StatCard } from '../components/ui/StatCard';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { Payments } from './Payments';
import { DollarSignIcon as DollarSign, AlertOctagonIcon as AlertOctagon, PlusIcon as Plus, LockIcon as Lock, ShieldAlertIcon as ShieldAlert, ArrowUpRightIcon as ArrowUpRight, ArrowDownRightIcon as ArrowDownRight, ReceiptIcon as Receipt, Table2Icon as Table2, Trash2Icon as Trash2, CheckCircle2Icon as CheckCircle2, WalletIcon as Wallet } from '../components/icons/src';

const MONTHS = [
  { num: 1, label: 'Janeiro' },
  { num: 2, label: 'Fevereiro' },
  { num: 3, label: 'Março' },
  { num: 4, label: 'Abril' },
  { num: 5, label: 'Maio' },
  { num: 6, label: 'Junho' },
  { num: 7, label: 'Julho' },
  { num: 8, label: 'Agosto' },
  { num: 9, label: 'Setembro' },
  { num: 10, label: 'Outubro' },
  { num: 11, label: 'Novembro' },
  { num: 12, label: 'Dezembro' },
];

export const Financial: React.FC = () => {
  const { currentUser, isAdmin, signOut } = useAuth();
  const [activeTab, setActiveTab] = useState<'overview' | 'annual'>('overview');
  const [summary, setSummary] = useState<FinancialSummary | null>(null);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');

  // Modal novo lançamento
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    description: '',
    type: 'income' as 'income' | 'expense',
    category: 'Mensalidade',
    amount: 160.0,
    status: 'paid' as 'paid' | 'pending' | 'overdue',
    due_date: new Date().toISOString().split('T')[0],
    student_id: '',
    month_ref: new Date().getMonth() + 1,
    year_ref: 2026,
    payment_method: 'PIX',
  });

  const loadFinancial = async () => {
    if (!isAdmin || !currentUser) return;
    setLoading(true);
    try {
      const [sum, txs, stds] = await Promise.all([
        api.getFinancialSummary(currentUser.role),
        api.getFinancialTransactions(
          currentUser.role,
          typeFilter !== 'all' ? typeFilter : undefined
        ),
        api.getStudents(),
      ]);
      setSummary(sum);
      setTransactions(txs);
      setStudents(stds);
    } catch (e: any) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFinancial();
  }, [currentUser, typeFilter, activeTab]);

  if (!currentUser) return null;

  if (!isAdmin) {
    return (
      <div className="max-w-xl mx-auto my-12 bg-white rounded-3xl p-8 border border-slate-100 shadow-xl text-center animate-fade-in">
        <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4 border border-rose-100">
          <Lock className="w-8 h-8 " />
        </div>
        <h3 className="text-xl font-extrabold text-slate-900 tracking-tight">
          Acesso restrito
        </h3>
        <p className="mt-2 text-xs text-slate-500 leading-relaxed max-w-md mx-auto">
          Você entrou como {currentUser.name} ({currentUser.specialty || 'Professor'}). O módulo
          financeiro está disponível apenas para administradores.
        </p>

        <div className="mt-6 flex items-center justify-center">
          <button
            onClick={() => signOut()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-all cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            Sair para entrar com conta de Administrador
          </button>
        </div>
      </div>
    );
  }

  const openNewModal = (defaultType: 'income' | 'expense' = 'income') => {
    setFormData({
      description: '',
      type: defaultType,
      category: defaultType === 'income' ? 'Mensalidade' : 'Manutenção das Piscinas',
      amount: defaultType === 'income' ? 160.0 : 0,
      status: 'paid',
      due_date: new Date().toISOString().split('T')[0],
      student_id: '',
      month_ref: 12,
      year_ref: 2026,
      payment_method: 'PIX',
    });
    setIsModalOpen(true);
  };

  const handleSelectStudentForTx = (studentId: string) => {
    const st = students.find((s) => s.id === studentId);
    if (!st) {
      setFormData((prev) => ({ ...prev, student_id: '' }));
      return;
    }
    const mLabel = MONTHS.find((m) => m.num === formData.month_ref)?.label || '';
    setFormData((prev) => ({
      ...prev,
      student_id: st.id,
      amount: Number(st.monthly_fee || 160),
      description: `Mensalidade ${mLabel}/${prev.year_ref} - ${st.name}`,
    }));
  };

  const handleMarkPaid = async (txId: string) => {
    try {
      await api.markTransactionPaid(txId, currentUser.role);
      await loadFinancial();
    } catch (err: any) {
      alert(err.message || 'Erro ao dar baixa na transação');
    }
  };

  const handleDeleteTx = async (tx: FinancialTransaction) => {
    const ok = window.confirm(`Remover o lançamento "${tx.description}"?`);
    if (!ok) return;
    try {
      await api.deleteTransaction(tx.id, currentUser.role);
      await loadFinancial();
    } catch (err: any) {
      alert(err.message || 'Erro ao remover lançamento');
    }
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createTransaction(
        {
          description: formData.description,
          type: formData.type,
          category: formData.category,
          amount: Number(formData.amount),
          status: formData.status,
          due_date: formData.due_date,
          student_id: formData.type === 'income' && formData.student_id ? formData.student_id : null,
          month_ref: formData.month_ref,
          year_ref: formData.year_ref,
          payment_method: formData.payment_method,
        },
        currentUser.role
      );
      setIsModalOpen(false);
      await loadFinancial();
    } catch (err: any) {
      alert(err.message || 'Erro ao registrar transação');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Topo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
            Financeiro
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shadow-xs">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-acqua-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              Fluxo de caixa
            </button>
            <button
              onClick={() => setActiveTab('annual')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'annual'
                  ? 'bg-acqua-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Pagamentos
            </button>
          </div>

          {activeTab === 'overview' && (
            <button
              onClick={() => openNewModal('income')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-vital-600 hover:bg-vital-700 text-white font-bold text-xs shadow-sm shadow-vital-600/20 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4 " />
              Novo lançamento
            </button>
          )}
        </div>
      </div>

      {activeTab === 'annual' && <Payments embedded />}

      {activeTab === 'overview' && (
        <>
          {/* Grid de KPIs Financeiros */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            <StatCard
              title="Recebido no mês"
              value={
                summary
                  ? `R$ ${summary.total_received.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}`
                  : 'R$ 0,00'
              }
              subtitle="Mensalidades e outras receitas"
              icon={ArrowUpRight}
              colorScheme="green"
            />

            <StatCard
              title="Despesas"
              value={
                summary
                  ? `R$ ${summary.total_expenses.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}`
                  : 'R$ 0,00'
              }
              subtitle={
                summary && summary.total_expenses > 0
                  ? `${summary.expense_breakdown.length} categoria(s)`
                  : 'Nenhuma saída lançada'
              }
              icon={ArrowDownRight}
              colorScheme="amber"
            />

            <StatCard
              title="Saldo"
              value={
                summary
                  ? `R$ ${summary.balance.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}`
                  : 'R$ 0,00'
              }
              subtitle="Receitas menos despesas"
              icon={DollarSign}
              trend={summary && summary.balance >= 0 ? 'Positivo' : 'Negativo'}
              trendPositive={summary ? summary.balance >= 0 : true}
              colorScheme="blue"
            />

            <StatCard
              title="Em atraso"
              value={
                summary
                  ? `R$ ${summary.total_overdue.toLocaleString('pt-BR', {
                      minimumFractionDigits: 2,
                    })}`
                  : 'R$ 0,00'
              }
              subtitle="Mensalidades vencidas"
              icon={AlertOctagon}
              colorScheme="teal"
            />
          </div>

          {/* Composição de Despesas (somente reais!) & Extrato */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Composição das Despesas */}
            <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 mb-4">Despesas por categoria</h3>

                {summary && summary.expense_breakdown.length > 0 ? (
                  <div className="space-y-3">
                    {summary.expense_breakdown.map((item) => {
                      const percent = Math.round(
                        (item.amount / (summary.total_expenses || 1)) * 100
                      );
                      return (
                        <div key={item.category} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700">{item.category}</span>
                            <span className="text-slate-500 font-bold">
                              R${' '}
                              {item.amount.toLocaleString('pt-BR', {
                                minimumFractionDigits: 2,
                              })}{' '}
                              ({percent}%)
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                            <div
                              className="bg-rose-500 h-full rounded-full"
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="py-8 px-4 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-2.5">
                    <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center mx-auto">
                      <Wallet className="w-5 h-5" />
                    </div>
                    <div className="text-xs font-bold text-slate-700">
                      Nenhuma saída registrada
                    </div>
                    <p className="text-[11px] text-slate-500 leading-relaxed">
                      As categorias aparecem aqui quando você registrar despesas.
                    </p>
                  </div>
                )}
              </div>

              <button
                onClick={() => openNewModal('expense')}
                className="mt-5 w-full py-2.5 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-slate-700 hover:text-rose-700 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar despesa
              </button>
            </div>

            {/* Tabela de Lançamentos */}
            <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-slate-100 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <h3 className="text-sm font-bold text-slate-900">Lançamentos</h3>

                  <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 text-slate-700 focus:outline-none focus:border-acqua-500"
                  >
                    <option value="all">Todas as Transações</option>
                    <option value="income">Apenas Receitas (+)</option>
                    <option value="expense">Apenas Despesas (-)</option>
                  </select>
                </div>

                <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 bg-white z-10">
                      <tr className="border-b border-slate-100 text-slate-400 font-bold uppercase text-[10px]">
                        <th className="pb-2">Descrição</th>
                        <th className="pb-2">Categoria</th>
                        <th className="pb-2">Vencimento</th>
                        <th className="pb-2">Status</th>
                        <th className="pb-2 text-right">Valor</th>
                        <th className="pb-2 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 font-semibold text-slate-800">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                  tx.type === 'income'
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : 'bg-rose-50 text-rose-600'
                                }`}
                              >
                                {tx.type === 'income' ? '+' : '-'}
                              </span>
                              <span className="truncate max-w-[220px]" title={tx.description}>
                                {tx.description}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 text-slate-500">{tx.category}</td>
                          <td className="py-3 text-slate-500">{tx.due_date}</td>
                          <td className="py-3">
                            <Badge
                              variant={
                                tx.status === 'paid'
                                  ? 'success'
                                  : tx.status === 'overdue'
                                  ? 'danger'
                                  : 'warning'
                              }
                              className="text-[10px]"
                            >
                              {tx.status === 'paid'
                                ? 'Liquidado'
                                : tx.status === 'overdue'
                                ? 'Vencido'
                                : 'Pendente'}
                            </Badge>
                          </td>
                          <td
                            className={`py-3 text-right font-bold ${
                              tx.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'} R$ {tx.amount.toFixed(2)}
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {tx.status !== 'paid' && (
                                <button
                                  onClick={() => handleMarkPaid(tx.id)}
                                  className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold text-[10px] transition-colors cursor-pointer"
                                  title="Marcar como pago"
                                >
                                  Dar baixa
                                </button>
                              )}
                              <button
                                onClick={() => handleDeleteTx(tx)}
                                className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                title="Excluir lançamento"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                      {!loading && transactions.length === 0 && (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-slate-400">
                            Nenhum lançamento encontrado para este filtro.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Modal Novo Lançamento */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Novo lançamento"
        subtitle="Entrada ou saída financeira"
      >
        <form onSubmit={handleCreateTransaction} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">Tipo de Lançamento</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setFormData({ ...formData, type: 'income', category: 'Mensalidade' })
                }
                className={`py-2.5 rounded-xl font-bold border transition-all cursor-pointer ${
                  formData.type === 'income'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                + Receita (Entrada)
              </button>
              <button
                type="button"
                onClick={() =>
                  setFormData({
                    ...formData,
                    type: 'expense',
                    category: 'Manutenção das Piscinas',
                    student_id: '',
                  })
                }
                className={`py-2.5 rounded-xl font-bold border transition-all cursor-pointer ${
                  formData.type === 'expense'
                    ? 'bg-rose-50 text-rose-700 border-rose-300'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                - Despesa (Saída)
              </button>
            </div>
          </div>

          {formData.type === 'income' && formData.category === 'Mensalidade' && (
            <div className="p-3.5 rounded-2xl bg-acqua-50/70 border border-acqua-100 space-y-3">
              <div>
                <label className="block text-acqua-900 font-bold mb-1">
                  Vincular ao Aluno (opcional)
                </label>
                <select
                  value={formData.student_id}
                  onChange={(e) => handleSelectStudentForTx(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-acqua-200 bg-white focus:outline-none focus:border-acqua-500"
                >
                  <option value="">Selecione um aluno</option>
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      #{st.registration_number || st.ficha} • {st.name} ({st.modality})
                    </option>
                  ))}
                </select>
              </div>

              {formData.student_id && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Mês Ref.</label>
                    <select
                      value={formData.month_ref}
                      onChange={(e) =>
                        setFormData({ ...formData, month_ref: parseInt(e.target.value, 10) })
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      {MONTHS.map((m) => (
                        <option key={m.num} value={m.num}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Ano Ref.</label>
                    <input
                      type="number"
                      value={formData.year_ref}
                      onChange={(e) =>
                        setFormData({ ...formData, year_ref: parseInt(e.target.value, 10) })
                      }
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1">Forma</label>
                    <select
                      value={formData.payment_method}
                      onChange={(e) => setFormData({ ...formData, payment_method: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-xl border border-slate-200 bg-white"
                    >
                      <option value="PIX">PIX</option>
                      <option value="Dinheiro">Dinheiro</option>
                      <option value="Cartão de Débito">Débito</option>
                      <option value="Cartão de Crédito">Crédito</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Descrição *</label>
            <input
              type="text"
              required
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder={
                formData.type === 'income'
                  ? 'Ex: Mensalidade Dez/2026 - Maria'
                  : 'Ex: Cloro granulado piscina, Conta de luz...'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Categoria *</label>
              <select
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
              >
                {formData.type === 'income' ? (
                  <>
                    <option value="Mensalidade">Mensalidade</option>
                    <option value="Matrícula">Taxa de Matrícula</option>
                    <option value="Produtos">Venda de Toucas / Óculos</option>
                    <option value="Outros">Outras Receitas</option>
                  </>
                ) : (
                  <>
                    <option value="Manutenção das Piscinas">Manutenção das Piscinas</option>
                    <option value="Contas de Consumo">Energia / Água / Internet</option>
                    <option value="Folha de Pagamento">Folha / Professores</option>
                    <option value="Equipamentos">Equipamentos / Pilates</option>
                    <option value="Outros">Outras Despesas</option>
                  </>
                )}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Valor (R$) *</label>
              <input
                type="number"
                step="0.01"
                required
                value={formData.amount}
                onChange={(e) =>
                  setFormData({ ...formData, amount: parseFloat(e.target.value || '0') })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Data *</label>
              <input
                type="date"
                required
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              />
            </div>
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
              >
                <option value="paid">Liquidado (Pago)</option>
                <option value="pending">Pendente (A Vencer)</option>
                <option value="overdue">Vencido</option>
              </select>
            </div>
          </div>

          {formData.type === 'income' && formData.student_id && formData.status === 'paid' && (
            <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>O mês selecionado será marcado como pago na grade de pagamentos.</span>
            </div>
          )}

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
              className="px-5 py-2 rounded-xl bg-vital-600 hover:bg-vital-700 text-white font-bold shadow-sm shadow-vital-600/20 cursor-pointer"
            >
              Salvar Lançamento
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
