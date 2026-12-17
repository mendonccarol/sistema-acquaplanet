import React, { useState, useEffect, useMemo } from 'react';
import { api, computeUniqueStudentStats } from '../services/api';
import { Student, AnnualPaymentRecord, KwColumn } from '../types';
import { Badge } from '../components/ui/Badge';
import { Modal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';
import { CheckCircle2Icon as CheckCircle2, AlertOctagonIcon as AlertOctagon, ClockIcon as Clock, SearchIcon as Search, PlusIcon as Plus, ZapIcon as Zap, Table2Icon as Table2, ListChecksIcon as ListChecks, CalendarIcon as Calendar, CreditCardIcon as CreditCard, Trash2Icon as Trash2, Edit3Icon as Edit3, BanIcon as Ban, MinusIcon as Minus, CheckIcon as Check, LockIcon as Lock } from '../components/icons/src';

const MONTHS = [
  { num: 1, short: 'JAN', label: 'Janeiro' },
  { num: 2, short: 'FEV', label: 'Fevereiro' },
  { num: 3, short: 'MARÇ', label: 'Março' },
  { num: 4, short: 'ABR', label: 'Abril' },
  { num: 5, short: 'MAI', label: 'Maio' },
  { num: 6, short: 'JUN', label: 'Junho' },
  { num: 7, short: 'JUL', label: 'Julho' },
  { num: 8, short: 'AGO', label: 'Agosto' },
  { num: 9, short: 'SET', label: 'Setembro' },
  { num: 10, short: 'OUT', label: 'Outubro' },
  { num: 11, short: 'NOV', label: 'Novembro' },
  { num: 12, short: 'DEZ', label: 'Dezembro' }
];

const DEFAULT_KW_COLUMNS: KwColumn[] = [
  { key: '2026-12', label: 'dez/26', year_ref: 2026, month_ref: 12 },
  ...MONTHS.map((m) => ({
    key: `2027-${String(m.num).padStart(2, '0')}`,
    label: m.short,
    year_ref: 2027,
    month_ref: m.num
  }))
];

const PAYMENT_METHODS = ['PIX', 'Dinheiro', 'Cartão de Débito', 'Cartão de Crédito', 'Transferência'];

interface PaymentsProps {
  embedded?: boolean;
}

export const Payments: React.FC<PaymentsProps> = ({ embedded = false }) => {
  const today = new Date();
  const todayIso = today.toISOString().split('T')[0];
  const todayDay = today.getDate();
  const currentMonth = today.getMonth() + 1;
  const currentYear = today.getFullYear();

  const [viewMode, setViewMode] = useState<'monthly' | 'kw' | 'annual'>('kw');
  const [clickMode, setClickMode] = useState<'edit' | 'quick_check' | 'quick_lock'>('quick_check');

  const [selectedYear, setSelectedYear] = useState<number>(2026);
  const [selectedMonth, setSelectedMonth] = useState<number>(12); // Padrão Dezembro/2026
  const [availableYears, setAvailableYears] = useState<number[]>([2024, 2025, 2026, 2027]);

  const [students, setStudents] = useState<Student[]>([]);
  const [payments, setPayments] = useState<AnnualPaymentRecord[]>([]);
  const [kwColumns, setKwColumns] = useState<KwColumn[]>(DEFAULT_KW_COLUMNS);
  const [kwPayments, setKwPayments] = useState<AnnualPaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Filtros
  const [statusFilter, setStatusFilter] = useState<'all' | 'missing' | 'overdue' | 'upcoming' | 'paid' | 'locked'>('all');
  const [kwStatusFilter, setKwStatusFilter] = useState<'all' | 'paid_dec' | 'missing_dec' | 'locked'>('all');
  const [modalityFilter, setModalityFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3500);
  };

  // Modal Individual
  const [isSingleOpen, setIsSingleOpen] = useState(false);
  const [singleForm, setSingleForm] = useState({
    student_id: '',
    month_ref: 12,
    year_ref: 2026,
    payment_date: todayIso,
    amount_paid: 160,
    payment_method: 'PIX',
    status: 'Pago' as 'Pago' | 'Pendente' | 'Trancado',
    notes: ''
  });
  const [editingExisting, setEditingExisting] = useState(false);
  const [saving, setSaving] = useState(false);

  // Modal Lançamento Rápido (Histórico em Lote)
  const [isBatchOpen, setIsBatchOpen] = useState(false);
  const [batchForm, setBatchForm] = useState({
    student_id: '',
    year_ref: 2025,
    months: [] as number[],
    payment_date: todayIso,
    amount_paid: 160,
    payment_method: 'PIX',
    status: 'Pago' as 'Pago' | 'Pendente' | 'Trancado',
    notes: 'Lançamento rápido de histórico'
  });

  const loadData = async (yearToLoad = selectedYear) => {
    setLoading(true);
    try {
      const [stds, payRes, kwRes] = await Promise.all([
        api.getStudents(),
        api.getAnnualPayments(yearToLoad),
        api.getKwPayments()
      ]);
      setStudents(stds);
      setPayments(payRes.payments || []);
      if (payRes.available_years && payRes.available_years.length > 0) {
        setAvailableYears(payRes.available_years);
      }
      if (kwRes?.columns?.length) setKwColumns(kwRes.columns);
      setKwPayments(kwRes?.payments || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData(selectedYear);
  }, [selectedYear]);

  // Indexar pagamentos por student_id -> month_ref (visão anual/mensal)
  const paymentIndex = useMemo(() => {
    const map: Record<string, Record<number, AnnualPaymentRecord>> = {};
    payments.forEach((p) => {
      if (!map[p.student_id]) map[p.student_id] = {};
      map[p.student_id][p.month_ref] = p;
    });
    return map;
  }, [payments]);

  // Indexar pagamentos K-W por student_id -> "YYYY-MM"
  const kwIndex = useMemo(() => {
    const map: Record<string, Record<string, AnnualPaymentRecord>> = {};
    kwPayments.forEach((p) => {
      const key = `${p.year_ref}-${String(p.month_ref).padStart(2, '0')}`;
      if (!map[p.student_id]) map[p.student_id] = {};
      map[p.student_id][key] = p;
    });
    return map;
  }, [kwPayments]);

  // Formata o dia exibido dentro da célula igual à planilha (ex: "09", "30/11", "15/12")
  const formatCellDay = (rec: AnnualPaymentRecord): string => {
    if (!rec.payment_date) return '✓';
    const m = rec.payment_date.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return '✓';
    const y = parseInt(m[1], 10);
    const mon = parseInt(m[2], 10);
    const day = m[3];
    if (y === rec.year_ref && mon === rec.month_ref) {
      return day; // Mesmo mês/ano da coluna -> mostra só o dia (ex: "09", "15")
    }
    return `${day}/${m[2]}`; // Mês anterior ou adiantamento -> mostra "30/11", "15/12"
  };

  const formatDateBR = (iso?: string | null) => {
    if (!iso) return '—';
    const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[3]}/${m[2]}/${m[1]}`;
    return iso;
  };

  // Classificação do aluno no mês/ano selecionado
  const classifyStudentForMonth = (st: Student) => {
    const rec = paymentIndex[st.id]?.[selectedMonth];
    if (rec && rec.status === 'Trancado') {
      return { kind: 'locked' as const, record: rec };
    }
    if (rec && rec.status === 'Pago') {
      return { kind: 'paid' as const, record: rec };
    }
    if (rec && rec.status === 'Pendente') {
      return { kind: 'upcoming' as const, record: rec };
    }
    const isPastYear = selectedYear < currentYear;
    const isPastMonthInCurrentYear = selectedYear === currentYear && selectedMonth < currentMonth;
    const isCurrentMonthOverdue =
      selectedYear === currentYear &&
      selectedMonth === currentMonth &&
      !st.due_day_missing &&
      st.due_day < todayDay;

    if (isPastYear || isPastMonthInCurrentYear || isCurrentMonthOverdue) {
      return { kind: 'overdue' as const, record: null };
    }
    return { kind: 'upcoming' as const, record: null };
  };

  // KPIs para o mês selecionado
  const monthSummary = useMemo(() => {
    let paidCount = 0;
    let paidAmount = 0;
    let overdueCount = 0;
    let overdueAmount = 0;
    let upcomingCount = 0;
    let upcomingAmount = 0;
    let lockedCount = 0;

    students.forEach((st) => {
      const cls = classifyStudentForMonth(st);
      const val = cls.record ? cls.record.amount_paid : st.monthly_fee || 160;
      if (cls.kind === 'locked') {
        lockedCount += 1;
      } else if (cls.kind === 'paid') {
        paidCount += 1;
        paidAmount += val;
      } else if (cls.kind === 'overdue') {
        overdueCount += 1;
        overdueAmount += val;
      } else {
        upcomingCount += 1;
        upcomingAmount += val;
      }
    });

    return {
      paidCount,
      paidAmount,
      overdueCount,
      overdueAmount,
      upcomingCount,
      upcomingAmount,
      lockedCount,
      missingCount: overdueCount + upcomingCount,
      missingAmount: overdueAmount + upcomingAmount
    };
  }, [students, paymentIndex, selectedMonth, selectedYear]);

  // Resumo K-W
  const kwSummary = useMemo(() => {
    const decPaid = kwPayments.filter((p) => p.year_ref === 2026 && p.month_ref === 12 && p.status === 'Pago').length;
    const jan27Paid = kwPayments.filter((p) => p.year_ref === 2027 && p.month_ref === 1 && p.status === 'Pago').length;
    const lockedStudents = new Set(kwPayments.filter((p) => p.status === 'Trancado').map((p) => p.student_id)).size;
    return { decPaid, jan27Paid, lockedStudents };
  }, [kwPayments]);

  // Totais do ano inteiro (Grade Anual)
  const yearSummary = useMemo(() => {
    const paid = payments.filter((p) => p.status === 'Pago');
    const pending = payments.filter((p) => p.status === 'Pendente');
    const locked = payments.filter((p) => p.status === 'Trancado');
    return {
      paidCount: paid.length,
      paidAmount: paid.reduce((a, b) => a + b.amount_paid, 0),
      pendingCount: pending.length,
      pendingAmount: pending.reduce((a, b) => a + b.amount_paid, 0),
      lockedCount: locked.length
    };
  }, [payments]);

  // Alunos filtrados
  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((st) => {
      if (modalityFilter !== 'all' && st.modality !== modalityFilter) return false;
      if (q) {
        const hit =
          st.name.toLowerCase().includes(q) ||
          (st.registration_number && st.registration_number.toLowerCase().includes(q)) ||
          (st.notes && st.notes.toLowerCase().includes(q));
        if (!hit) return false;
      }
      if (viewMode === 'kw' && kwStatusFilter !== 'all') {
        const decRec = kwIndex[st.id]?.['2026-12'];
        const isLocked = decRec?.status === 'Trancado' || st.status === 'suspended';
        const isPaid = decRec?.status === 'Pago';
        if (kwStatusFilter === 'paid_dec' && !isPaid) return false;
        if (kwStatusFilter === 'locked' && !isLocked) return false;
        if (kwStatusFilter === 'missing_dec' && (isPaid || isLocked)) return false;
      }
      if (viewMode === 'monthly' && statusFilter !== 'all') {
        const cls = classifyStudentForMonth(st);
        if (statusFilter === 'paid' && cls.kind !== 'paid') return false;
        if (statusFilter === 'overdue' && cls.kind !== 'overdue') return false;
        if (statusFilter === 'upcoming' && cls.kind !== 'upcoming') return false;
        if (statusFilter === 'locked' && cls.kind !== 'locked') return false;
        if (statusFilter === 'missing' && (cls.kind === 'paid' || cls.kind === 'locked')) return false;
      }
      return true;
    });
  }, [students, modalityFilter, search, viewMode, statusFilter, kwStatusFilter, paymentIndex, kwIndex, selectedMonth, selectedYear]);

  const openSingleModal = (
    st?: Student,
    monthRef = selectedMonth,
    yearRef = selectedYear,
    existingOverride?: AnnualPaymentRecord
  ) => {
    const targetStudent = st || students[0];
    const key = `${yearRef}-${String(monthRef).padStart(2, '0')}`;
    const existing =
      existingOverride ||
      (targetStudent ? kwIndex[targetStudent.id]?.[key] : undefined) ||
      (targetStudent && yearRef === selectedYear ? paymentIndex[targetStudent.id]?.[monthRef] : undefined);

    setEditingExisting(Boolean(existing));
    setSingleForm({
      student_id: targetStudent?.id || '',
      month_ref: monthRef,
      year_ref: yearRef,
      payment_date: existing?.payment_date || todayIso,
      amount_paid:
        existing && existing.status !== 'Trancado'
          ? existing.amount_paid
          : targetStudent?.monthly_fee ?? 160,
      payment_method:
        existing?.payment_method && existing.payment_method !== 'Trancado'
          ? existing.payment_method
          : targetStudent?.notes?.toLowerCase().includes('pix')
          ? 'PIX'
          : 'Dinheiro',
      status: (existing?.status as 'Pago' | 'Pendente' | 'Trancado') || 'Pago',
      notes: existing?.notes || ''
    });
    setIsSingleOpen(true);
  };

  // Clique em uma célula da grade K-W ou Grade Anual
  const handleGridCellClick = async (
    st: Student,
    yearRef: number,
    monthRef: number,
    existing?: AnnualPaymentRecord
  ) => {
    if (clickMode === 'edit') {
      openSingleModal(st, monthRef, yearRef, existing);
      return;
    }

    if (clickMode === 'quick_check') {
      if (existing) {
        // Já tem marcação -> abre modal para editar dia/valor ou estornar
        openSingleModal(st, monthRef, yearRef, existing);
        return;
      }
      // Célula vazia -> check instantâneo com a data de hoje!
      try {
        await api.saveAnnualPayment({
          student_id: st.id,
          month_ref: monthRef,
          year_ref: yearRef,
          payment_date: todayIso,
          amount_paid: st.monthly_fee || 160,
          payment_method: st.notes?.toLowerCase().includes('pix') ? 'PIX' : 'Dinheiro',
          status: 'Pago',
          notes: `Check rápido em ${formatDateBR(todayIso)}`
        });
        await loadData(selectedYear);
        showToast(`Pagamento de ${st.name} confirmado.`);
      } catch (err: any) {
        alert(err.message || 'Erro ao dar check');
      }
      return;
    }

    if (clickMode === 'quick_lock') {
      if (existing?.status === 'Trancado') {
        // Se já está em vermelho com traço -> abre modal para destrancar/editar
        openSingleModal(st, monthRef, yearRef, existing);
        return;
      }
      // Marca este mês em vermelho com traço (Trancado) imediatamente!
      try {
        await api.saveAnnualPayment({
          student_id: st.id,
          month_ref: monthRef,
          year_ref: yearRef,
          payment_date: todayIso,
          amount_paid: 0,
          payment_method: 'Trancado',
          status: 'Trancado',
          notes: 'Mensalidade trancada'
        });
        await loadData(selectedYear);
      } catch (err: any) {
        alert(err.message || 'Erro ao trancar mês');
      }
    }
  };

  const openBatchModal = () => {
    const targetStudent = students[0];
    setBatchForm({
      student_id: targetStudent?.id || '',
      year_ref: selectedYear === 2026 ? 2025 : selectedYear,
      months: [],
      payment_date: todayIso,
      amount_paid: targetStudent?.monthly_fee ?? 160,
      payment_method: targetStudent?.notes?.toLowerCase().includes('pix') ? 'PIX' : 'Dinheiro',
      status: 'Pago',
      notes: 'Pagamento em lote'
    });
    setIsBatchOpen(true);
  };

  const handleSingleStudentChange = (studentId: string) => {
    const st = students.find((s) => s.id === studentId);
    const key = `${singleForm.year_ref}-${String(singleForm.month_ref).padStart(2, '0')}`;
    const existing = kwIndex[studentId]?.[key] || paymentIndex[studentId]?.[singleForm.month_ref];
    setEditingExisting(Boolean(existing));
    setSingleForm((prev) => ({
      ...prev,
      student_id: studentId,
      amount_paid: existing?.amount_paid ?? st?.monthly_fee ?? prev.amount_paid,
      payment_method:
        existing?.payment_method && existing.payment_method !== 'Trancado'
          ? existing.payment_method
          : st?.notes?.toLowerCase().includes('pix')
          ? 'PIX'
          : prev.payment_method,
      payment_date: existing?.payment_date || prev.payment_date,
      status: (existing?.status as 'Pago' | 'Pendente' | 'Trancado') || 'Pago',
      notes: existing?.notes || ''
    }));
  };

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleForm.student_id) return;
    setSaving(true);
    try {
      const payload =
        singleForm.status === 'Trancado'
          ? {
              ...singleForm,
              amount_paid: 0,
              payment_method: 'Trancado',
              notes: singleForm.notes || 'Mensalidade trancada'
            }
          : singleForm;
      await api.saveAnnualPayment(payload);
      setIsSingleOpen(false);
      await loadData(selectedYear);
      const stName = students.find((s) => s.id === singleForm.student_id)?.name || 'Aluno';
      showToast(
        payload.status === 'Pago'
          ? `Pagamento de ${stName} registrado.`
          : `Status de ${stName} atualizado para ${payload.status}.`
      );
    } catch (err: any) {
      alert(err.message || 'Erro ao salvar');
    } finally {
      setSaving(false);
    }
  };

  const handleLockFollowing = async () => {
    if (!singleForm.student_id) return;
    setSaving(true);
    try {
      await api.lockAnnualPayments({
        student_id: singleForm.student_id,
        year_ref: singleForm.year_ref,
        month_ref: singleForm.month_ref,
        lock_following: true,
        notes: singleForm.notes || 'Mensalidade trancada (sem novas cobranças)'
      });
      setIsSingleOpen(false);
      await loadData(selectedYear);
    } catch (err: any) {
      alert(err.message || 'Erro ao trancar mensalidade');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSingle = async () => {
    if (!singleForm.student_id) return;
    setSaving(true);
    try {
      await api.deleteAnnualPayment(singleForm.student_id, singleForm.year_ref, singleForm.month_ref);
      setIsSingleOpen(false);
      await loadData(selectedYear);
    } catch (err: any) {
      alert(err.message || 'Erro ao remover registro');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchForm.student_id || batchForm.months.length === 0) {
      alert('Selecione o aluno e pelo menos um mês.');
      return;
    }
    setSaving(true);
    try {
      const payload =
        batchForm.status === 'Trancado'
          ? { ...batchForm, amount_paid: 0, payment_method: 'Trancado' }
          : batchForm;
      await api.saveAnnualPaymentsBatch(payload);
      setIsBatchOpen(false);
      if (batchForm.year_ref !== selectedYear) {
        setSelectedYear(batchForm.year_ref);
      } else {
        await loadData(selectedYear);
      }
      showToast(`${batchForm.months.length} mês(es) registrados.`);
    } catch (err: any) {
      alert(err.message || 'Erro no lançamento em lote');
    } finally {
      setSaving(false);
    }
  };

  const toggleBatchMonth = (m: number) => {
    setBatchForm((prev) => ({
      ...prev,
      months: prev.months.includes(m)
        ? prev.months.filter((x) => x !== m)
        : [...prev.months, m].sort((a, b) => a - b)
    }));
  };

  const handleQuickPayMonth = async (st: Student) => {
    try {
      await api.saveAnnualPayment({
        student_id: st.id,
        month_ref: selectedMonth,
        year_ref: selectedYear,
        payment_date: todayIso,
        amount_paid: st.monthly_fee || 160,
        payment_method: st.notes?.toLowerCase().includes('pix') ? 'PIX' : 'Dinheiro',
        status: 'Pago',
        notes: `Confirmado em ${formatDateBR(todayIso)}`,
      });
      await loadData(selectedYear);
      showToast(`Pagamento de ${st.name} (${monthObj.short}/${selectedYear}) confirmado.`);
    } catch (err: any) {
      alert(err.message || 'Erro ao confirmar pagamento');
    }
  };

  const monthObj = MONTHS.find((m) => m.num === selectedMonth) || MONTHS[11];

  const renderGridCellButton = (
    st: Student,
    yearRef: number,
    monthRef: number,
    colLabel: string,
    rec?: AnnualPaymentRecord
  ) => {
    const isPaid = rec?.status === 'Pago';
    const isPend = rec?.status === 'Pendente';
    const isLocked = rec?.status === 'Trancado';

    return (
      <button
        type="button"
        onClick={() => handleGridCellClick(st, yearRef, monthRef, rec)}
        title={
          isLocked
            ? `${st.name} (${colLabel}): trancado. Clique para editar ou destrancar.`
            : rec
            ? `${st.name} (${colLabel}): ${rec.status} em ${formatDateBR(rec.payment_date)}, R$ ${rec.amount_paid.toFixed(2)} (${rec.payment_method})`
            : clickMode === 'quick_check'
            ? `Marcar pago hoje (${String(todayDay).padStart(2, '0')}/${String(currentMonth).padStart(2, '0')})`
            : clickMode === 'quick_lock'
            ? `Trancar ${colLabel}`
            : `Editar ${colLabel}`
        }
        className={`w-14 h-8 rounded-xl font-bold text-[10px] border transition-all inline-flex items-center justify-center gap-0.5 cursor-pointer ${
          isLocked
            ? 'bg-rose-600 text-white border-rose-700 hover:bg-rose-700 shadow-xs'
            : isPaid
            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 hover:bg-emerald-100 shadow-2xs'
            : isPend
            ? 'bg-amber-50 text-amber-800 border-amber-300 hover:bg-amber-100'
            : clickMode === 'quick_lock'
            ? 'bg-white text-slate-300 border-slate-200/90 hover:bg-rose-50 hover:border-rose-400 hover:text-rose-600'
            : 'bg-white text-slate-300 border-slate-200/90 hover:bg-emerald-50 hover:border-emerald-400 hover:text-emerald-700'
        }`}
      >
        {isLocked ? (
          <Minus className="w-4 h-4 " />
        ) : isPaid ? (
          <>
            <Check className="w-3 h-3  text-emerald-700 shrink-0" />
            <span>{formatCellDay(rec)}</span>
          </>
        ) : isPend ? (
          'Pend.'
        ) : (
          ''
        )}
      </button>
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-slate-900 text-white text-xs font-semibold shadow-2xl border border-slate-700 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Cabeçalho e Ações */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {!embedded ? (
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
              Pagamentos
            </h2>
          </div>
        ) : (
          <div />
        )}

        <div className="flex flex-wrap items-center gap-2">
          {/* Sub-abas */}
          <div className="inline-flex p-1 rounded-2xl bg-white border border-slate-200 shadow-xs">
            <button
              onClick={() => setViewMode('kw')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'kw'
                  ? 'bg-acqua-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Dez/26 a Dez/27
            </button>
            <button
              onClick={() => setViewMode('monthly')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'monthly'
                  ? 'bg-acqua-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              Por mês ({monthObj.short})
            </button>
            <button
              onClick={() => setViewMode('annual')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                viewMode === 'annual'
                  ? 'bg-acqua-600 text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Anual ({selectedYear})
            </button>
          </div>

          <button
            onClick={openBatchModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold text-xs transition-all cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />
            Lançar vários meses
          </button>

          <button
            onClick={() => openSingleModal()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-vital-600 hover:bg-vital-700 text-white font-bold text-xs shadow-sm shadow-vital-600/20 transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4 " />
            Novo pagamento
          </button>
        </div>
      </div>

      {/* KPIs */}
      {viewMode === 'monthly' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            title={`Em dia (${monthObj.label}/${selectedYear})`}
            value={`${monthSummary.paidCount} alunos`}
            subtitle={`Recebido: R$ ${monthSummary.paidAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            icon={CheckCircle2}
            colorScheme="green"
          />
          <StatCard
            title={`Em aberto (${monthObj.short})`}
            value={`${monthSummary.missingCount} alunos`}
            subtitle={`Previsto: R$ ${monthSummary.missingAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            icon={Clock}
            colorScheme="amber"
          />
          <StatCard
            title="Em atraso"
            value={`${monthSummary.overdueCount} alunos`}
            subtitle={`R$ ${monthSummary.overdueAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })} vencidos`}
            icon={AlertOctagon}
            colorScheme="teal"
          />
          <StatCard
            title="Trancados"
            value={`${monthSummary.lockedCount} alunos`}
            subtitle="Sem cobrança no mês"
            icon={Ban}
            colorScheme="blue"
          />
        </div>
      ) : viewMode === 'kw' ? (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <StatCard
            title="Pagos em Dez/26"
            value={`${kwSummary.decPaid} alunos`}
            subtitle={`Faltam ${Math.max(0, students.length - kwSummary.decPaid - kwSummary.lockedStudents)} em aberto`}
            icon={CheckCircle2}
            colorScheme="green"
          />
          <StatCard
            title="Adiantados (Jan/27)"
            value={`${kwSummary.jan27Paid} alunos`}
            subtitle="Quitados para 2027"
            icon={Calendar}
            colorScheme="blue"
          />
          <StatCard
            title="Trancados"
            value={`${kwSummary.lockedStudents} alunos`}
            subtitle="Cobranças suspensas"
            icon={Ban}
            colorScheme="amber"
          />
          <StatCard
            title="Total de alunos"
            value={`${computeUniqueStudentStats(students).uniqueStudents} alunos`}
            subtitle={`${students.length} matrículas (${computeUniqueStudentStats(students).multiModalityStudents} com 2 modalidades)`}
            icon={CreditCard}
            colorScheme="teal"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard
            title={`Recebido em ${selectedYear}`}
            value={`R$ ${yearSummary.paidAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            subtitle={`${yearSummary.paidCount} mensalidades pagas`}
            icon={CheckCircle2}
            colorScheme="green"
          />
          <StatCard
            title={`Pendente em ${selectedYear}`}
            value={`R$ ${yearSummary.pendingAmount.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`}
            subtitle={`${yearSummary.pendingCount} lançamentos pendentes`}
            icon={Clock}
            colorScheme="amber"
          />
          <StatCard
            title={`Meses trancados (${selectedYear})`}
            value={`${yearSummary.lockedCount} registros`}
            subtitle="Períodos sem cobrança"
            icon={Ban}
            colorScheme="blue"
          />
        </div>
      )}

      {/* Barra de Filtros + Modo de Clique */}
      <div className="bg-white p-4 rounded-2xl border border-slate-100 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          {viewMode !== 'kw' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">Ano:</span>
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value, 10))}
                className="px-3 py-2 text-xs font-bold rounded-xl border border-acqua-200 bg-acqua-50 text-acqua-900 focus:outline-none focus:border-acqua-500"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          )}

          {viewMode === 'monthly' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-500">Mês:</span>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(parseInt(e.target.value, 10))}
                className="px-3 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-acqua-500"
              >
                {MONTHS.map((m) => (
                  <option key={m.num} value={m.num}>{m.label}</option>
                ))}
              </select>
            </div>
          )}

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por nome, ficha ou observação (ex: PIX)..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
            />
          </div>

          <select
            value={modalityFilter}
            onChange={(e) => setModalityFilter(e.target.value)}
            className="px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white text-slate-700 focus:outline-none focus:border-acqua-500"
          >
            <option value="all">Todas Modalidades</option>
            <option value="Hidroginástica">Hidroginástica</option>
            <option value="Pilates">Pilates</option>
          </select>
        </div>

        {/* Modo de clique + Filtro rápido K-W */}
        {viewMode !== 'monthly' && (
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2.5 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-400 mr-1">Ação ao clicar:</span>
              <button
                type="button"
                onClick={() => setClickMode('quick_check')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  clickMode === 'quick_check'
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300 hover:text-emerald-700'
                }`}
              >
                <Check className="w-3.5 h-3.5 " />
                Marcar pago (dia {String(todayDay).padStart(2, '0')})
              </button>
              <button
                type="button"
                onClick={() => setClickMode('quick_lock')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  clickMode === 'quick_lock'
                    ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300 hover:text-rose-700'
                }`}
              >
                <Minus className="w-3.5 h-3.5 " />
                Trancar mês
              </button>
              <button
                type="button"
                onClick={() => setClickMode('edit')}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                  clickMode === 'edit'
                    ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <Edit3 className="w-3.5 h-3.5" />
                Editar detalhes
              </button>
            </div>

            {viewMode === 'kw' && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setKwStatusFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    kwStatusFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  Todos ({students.length})
                </button>
                <button
                  type="button"
                  onClick={() => setKwStatusFilter('missing_dec')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    kwStatusFilter === 'missing_dec'
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  }`}
                >
                  Faltam dez/26 ({Math.max(0, students.length - kwSummary.decPaid - kwSummary.lockedStudents)})
                </button>
                <button
                  type="button"
                  onClick={() => setKwStatusFilter('paid_dec')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    kwStatusFilter === 'paid_dec'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                  }`}
                >
                  Pagos dez/26 ({kwSummary.decPaid})
                </button>
                <button
                  type="button"
                  onClick={() => setKwStatusFilter('locked')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    kwStatusFilter === 'locked'
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
                  }`}
                >
                  Trancados ({kwSummary.lockedStudents})
                </button>
              </div>
            )}
          </div>
        )}

        {/* Botões rápidos Em Dia / Faltando Pagar */}
        {viewMode === 'monthly' && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === 'all'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              Todos ({students.length})
            </button>
            <button
              onClick={() => setStatusFilter('missing')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === 'missing'
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
              }`}
            >
              Faltando Pagar ({monthSummary.missingCount})
            </button>
            <button
              onClick={() => setStatusFilter('overdue')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === 'overdue'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100'
              }`}
            >
              Vencidos ({monthSummary.overdueCount})
            </button>
            <button
              onClick={() => setStatusFilter('upcoming')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === 'upcoming'
                  ? 'bg-sky-600 text-white border-sky-600'
                  : 'bg-sky-50 text-sky-700 border-sky-200 hover:bg-sky-100'
              }`}
            >
              A Vencer ({monthSummary.upcomingCount})
            </button>
            <button
              onClick={() => setStatusFilter('paid')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === 'paid'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              Pagos ({monthSummary.paidCount})
            </button>
            <button
              onClick={() => setStatusFilter('locked')}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === 'locked'
                  ? 'bg-rose-700 text-white border-rose-700'
                  : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
              }`}
            >
              Trancados ({monthSummary.lockedCount})
            </button>
          </div>
        )}
      </div>

      {/* TABELA 1: PLANILHA K–W (dez/26 + JAN a DEZ 2027) */}
      {viewMode === 'kw' && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th colSpan={4} className="py-2 px-4 border-r border-slate-200 bg-slate-100/70 text-slate-600">
                    Aluno e vencimento
                  </th>
                  <th className="py-2 px-2 text-center border-r border-slate-200 bg-acqua-50/70 text-acqua-800">
                    2026
                  </th>
                  <th colSpan={12} className="py-2 px-2 text-center bg-emerald-50/60 text-emerald-900">
                    Mensalidades 2027
                  </th>
                </tr>
                <tr className="border-b border-slate-200 bg-slate-50/90 text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3 px-3 text-center sticky left-0 z-20 bg-slate-50">Ficha</th>
                  <th className="py-3 px-4 min-w-[210px] sticky left-[58px] z-20 bg-slate-50 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)]">Aluno</th>
                  <th className="py-3 px-3 text-center">Venc.</th>
                  <th className="py-3 px-3 border-r border-slate-200">Obs</th>
                  {kwColumns.map((col, idx) => (
                    <th
                      key={col.key}
                      className={`py-3 px-1 text-center ${
                        idx === 0 ? 'bg-acqua-50/70 text-acqua-900 border-r border-slate-200' : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => {
                  const isRowLocked = st.status === 'suspended' || st.month_status === 'Trancado';
                  return (
                    <tr key={st.id} className={`group hover:bg-slate-50/90 transition-colors ${isRowLocked ? 'bg-rose-50/25' : 'bg-white'}`}>
                      <td className={`py-2.5 px-3 text-center font-mono font-bold text-acqua-700 sticky left-0 z-10 ${isRowLocked ? 'bg-rose-50/80' : 'bg-white group-hover:bg-slate-50'}`}>
                        #{st.registration_number}
                      </td>
                      <td className={`py-2.5 px-4 sticky left-[58px] z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.06)] ${isRowLocked ? 'bg-rose-50/80' : 'bg-white group-hover:bg-slate-50'}`}>
                        <div className="flex items-center gap-1.5">
                          <span className={`font-bold ${isRowLocked ? 'text-rose-800' : 'text-slate-900'}`}>
                            {st.name}
                          </span>
                          {isRowLocked && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-bold">
                              TRANCADO
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {st.modality} • R$ {(st.monthly_fee || 160).toFixed(0)}
                        </div>
                      </td>
                      <td className="py-2 px-3 text-center font-semibold text-slate-700">
                        {st.due_day_missing ? '—' : String(st.due_day).padStart(2, '0')}
                      </td>
                      <td
                        className="py-2 px-3 text-slate-500 max-w-[120px] truncate border-r border-slate-100"
                        title={st.notes || ''}
                      >
                        {st.notes || '—'}
                      </td>
                      {kwColumns.map((col, idx) => {
                        const rec = kwIndex[st.id]?.[col.key];
                        return (
                          <td
                            key={col.key}
                            className={`py-1.5 px-1 text-center ${
                              idx === 0 ? 'bg-acqua-50/20 border-r border-slate-100' : ''
                            }`}
                          >
                            {renderGridCellButton(st, col.year_ref, col.month_ref, col.label, rec)}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABELA 2: VISÃO MENSAL (EM DIA vs FALTANDO PAGAR) */}
      {viewMode === 'monthly' && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3.5 px-4 text-center w-20">Ficha</th>
                  <th className="py-3.5 px-5">Aluno</th>
                  <th className="py-3.5 px-4">Vencimento</th>
                  <th className="py-3.5 px-4">Situação ({monthObj.short}/{selectedYear})</th>
                  <th className="py-3.5 px-4">Data</th>
                  <th className="py-3.5 px-4">Valor e forma</th>
                  <th className="py-3.5 px-4">Observações</th>
                  <th className="py-3.5 px-5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {filteredStudents.map((st) => {
                  const { kind, record } = classifyStudentForMonth(st);
                  return (
                    <tr key={st.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-4 text-center font-mono font-bold text-acqua-700">
                        #{st.registration_number}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-900">{st.name}</div>
                        <div className="text-[11px] text-slate-400">
                          {st.modality} {st.phone ? `• ${st.phone}` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-slate-700">
                        {st.due_day_missing ? 'A definir' : `Dia ${String(st.due_day).padStart(2, '0')}`}
                      </td>
                      <td className="py-3.5 px-4">
                        {kind === 'paid' && <Badge variant="success">Em Dia (Pago)</Badge>}
                        {kind === 'locked' && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white">
                            <Minus className="w-3 h-3 " /> Trancado
                          </span>
                        )}
                        {kind === 'overdue' && <Badge variant="danger">Faltando Pagar (Vencido)</Badge>}
                        {kind === 'upcoming' && (
                          <Badge variant="warning">
                            {record?.status === 'Pendente' ? 'Pendente (Lançado)' : 'Faltando Pagar (A Vencer)'}
                          </Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-slate-700">
                        {record?.payment_date ? formatDateBR(record.payment_date) : '—'}
                      </td>
                      <td className="py-3.5 px-4">
                        {kind === 'locked' ? (
                          <span className="text-rose-700 font-bold text-[11px]">Sem cobrança</span>
                        ) : record ? (
                          <div>
                            <span className="font-bold text-slate-900">
                              R$ {record.amount_paid.toFixed(2)}
                            </span>
                            <span className="ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              {record.payment_method}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Prev: R$ {(st.monthly_fee || 160).toFixed(2)}</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-[11px] text-slate-500 max-w-[180px] truncate" title={record?.notes || st.notes || ''}>
                        {record?.notes || st.notes || '—'}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {kind !== 'paid' && kind !== 'locked' && (
                            <button
                              onClick={() => handleQuickPayMonth(st)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] shadow-xs transition-all inline-flex items-center gap-1 cursor-pointer"
                              title="Marcar pagamento como recebido hoje"
                            >
                              <Check className="w-3.5 h-3.5 " /> Pago
                            </button>
                          )}
                          <button
                            onClick={() => openSingleModal(st, selectedMonth, selectedYear, record || undefined)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-bold text-[11px] transition-all inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" /> {kind === 'paid' || kind === 'locked' ? 'Editar' : 'Detalhes'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredStudents.length === 0 && !loading && (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-400">
                      Nenhum aluno encontrado com os filtros selecionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TABELA 3: HISTÓRICO ANUAL (SELETOR POR ANO 2024..2027) */}
      {viewMode === 'annual' && (
        <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/80 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                  <th className="py-3 px-3 text-center">Ficha</th>
                  <th className="py-3 px-4 min-w-[190px]">Aluno</th>
                  <th className="py-3 px-3">Venc.</th>
                  <th className="py-3 px-3">Obs / Pagador</th>
                  {MONTHS.map((m) => (
                    <th key={m.num} className="py-3 px-1 text-center">{m.short}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3 text-center font-mono font-bold text-acqua-700">
                      #{st.registration_number}
                    </td>
                    <td className="py-2 px-4">
                      <div className="font-bold text-slate-900">{st.name}</div>
                      <div className="text-[10px] text-slate-400">{st.modality}</div>
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-700">
                      {st.due_day_missing ? '—' : `Dia ${String(st.due_day).padStart(2, '0')}`}
                    </td>
                    <td className="py-2 px-3 text-slate-500 max-w-[140px] truncate" title={st.notes || ''}>
                      {st.notes || '—'}
                    </td>
                    {MONTHS.map((m) => {
                      const rec = paymentIndex[st.id]?.[m.num];
                      return (
                        <td key={m.num} className="py-1.5 px-1 text-center">
                          {renderGridCellButton(st, selectedYear, m.num, `${m.short}/${selectedYear}`, rec)}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: REGISTRAR / EDITAR PAGAMENTO OU TRANCAR */}
      <Modal
        isOpen={isSingleOpen}
        onClose={() => setIsSingleOpen(false)}
        title="Registrar pagamento ou trancamento"
        subtitle="Aluno, competência e status"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveSingle} className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-600 font-semibold mb-1">Aluno *</label>
            <select
              required
              value={singleForm.student_id}
              onChange={(e) => handleSingleStudentChange(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500 font-semibold"
            >
              <option value="">Selecione um aluno</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  #{s.registration_number} - {s.name} ({s.modality})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Mês de Referência *</label>
              <select
                value={singleForm.month_ref}
                onChange={(e) => setSingleForm({ ...singleForm, month_ref: parseInt(e.target.value, 10) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
              >
                {MONTHS.map((m) => (
                  <option key={m.num} value={m.num}>{String(m.num).padStart(2, '0')} - {m.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Ano de Referência *</label>
              <input
                type="number"
                min={2020}
                max={2035}
                required
                value={singleForm.year_ref}
                onChange={(e) => setSingleForm({ ...singleForm, year_ref: parseInt(e.target.value, 10) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500 font-bold"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Status *</label>
              <select
                value={singleForm.status}
                onChange={(e) =>
                  setSingleForm({ ...singleForm, status: e.target.value as 'Pago' | 'Pendente' | 'Trancado' })
                }
                className={`w-full px-3 py-2 rounded-xl border focus:outline-none font-bold ${
                  singleForm.status === 'Trancado'
                    ? 'border-rose-400 bg-rose-50 text-rose-800'
                    : singleForm.status === 'Pago'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-amber-300 bg-amber-50 text-amber-800'
                }`}
              >
                <option value="Pago">Pago (Confirmado)</option>
                <option value="Pendente">Pendente</option>
                <option value="Trancado">Trancado (Suspenso)</option>
              </select>
            </div>
          </div>

          {singleForm.status !== 'Trancado' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Data do Pagamento *</label>
                <input
                  type="date"
                  required
                  value={singleForm.payment_date}
                  onChange={(e) => setSingleForm({ ...singleForm, payment_date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Valor Pago (R$) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={singleForm.amount_paid}
                  onChange={(e) => setSingleForm({ ...singleForm, amount_paid: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500 font-bold"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Forma de Pagamento *</label>
                <select
                  value={singleForm.payment_method}
                  onChange={(e) => setSingleForm({ ...singleForm, payment_method: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500"
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>{pm}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Observação (opcional)</label>
            <input
              type="text"
              value={singleForm.notes}
              onChange={(e) => setSingleForm({ ...singleForm, notes: e.target.value })}
              placeholder={
                singleForm.status === 'Trancado'
                  ? 'Ex: Aluno pediu trancamento por viagem / saúde'
                  : 'Ex: PIX Samara / Pago na recepção'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
            />
          </div>

          {/* Atalho destacado para trancar deste mês até o final de 2027 */}
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="text-[11px] text-rose-900">
              <div className="font-bold flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 text-rose-600" />
                Aluno trancou a mensalidade?
              </div>
              <div className="text-rose-700">
                Suspende as cobranças deste mês até dezembro de 2027 e altera a matrícula para <strong>Trancada</strong>.
              </div>
            </div>
            <button
              type="button"
              onClick={handleLockFollowing}
              disabled={saving || !singleForm.student_id}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] shrink-0 cursor-pointer"
            >
              Trancar deste mês em diante
            </button>
          </div>

          <div className="pt-3 flex items-center justify-between gap-2 border-t border-slate-100">
            {editingExisting ? (
              <button
                type="button"
                onClick={handleDeleteSingle}
                disabled={saving}
                className="px-3.5 py-2 rounded-xl bg-slate-100 text-slate-700 border border-slate-300 font-bold hover:bg-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar Mês
              </button>
            ) : (
              <span />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsSingleOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className={`px-5 py-2 rounded-xl text-white font-bold cursor-pointer ${
                  singleForm.status === 'Trancado'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-vital-600 hover:bg-vital-700'
                }`}
              >
                {saving
                  ? 'Salvando...'
                  : singleForm.status === 'Trancado'
                  ? 'Confirmar Trancamento'
                  : 'Salvar Pagamento'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* MODAL 2: LANÇAMENTO RÁPIDO EM LOTE (HISTÓRICO RETROATIVO) */}
      <Modal
        isOpen={isBatchOpen}
        onClose={() => setIsBatchOpen(false)}
        title="Lançar vários meses"
        subtitle="Selecione o aluno e os meses do ano"
        maxWidth="xl"
      >
        <form onSubmit={handleSaveBatch} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-slate-600 font-semibold mb-1">Aluno *</label>
              <select
                required
                value={batchForm.student_id}
                onChange={(e) => {
                  const st = students.find((s) => s.id === e.target.value);
                  setBatchForm({
                    ...batchForm,
                    student_id: e.target.value,
                    amount_paid: st?.monthly_fee ?? batchForm.amount_paid
                  });
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500 font-semibold"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    #{s.registration_number} - {s.name} ({s.modality})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Ano *</label>
              <input
                type="number"
                min={2020}
                max={2035}
                required
                value={batchForm.year_ref}
                onChange={(e) => setBatchForm({ ...batchForm, year_ref: parseInt(e.target.value, 10) })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500 font-bold"
              />
            </div>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label className="text-slate-600 font-semibold">Selecione os Meses *</label>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setBatchForm({ ...batchForm, months: [1, 2, 3, 4, 5, 6] })}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-acqua-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  1º Semestre
                </button>
                <button
                  type="button"
                  onClick={() => setBatchForm({ ...batchForm, months: [7, 8, 9, 10, 11, 12] })}
                  className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-acqua-100 text-[10px] font-bold text-slate-700 cursor-pointer"
                >
                  2º Semestre
                </button>
                <button
                  type="button"
                  onClick={() => setBatchForm({ ...batchForm, months: MONTHS.map((m) => m.num) })}
                  className="px-2 py-1 rounded-lg bg-acqua-100 hover:bg-acqua-200 text-[10px] font-bold text-acqua-800 cursor-pointer"
                >
                  Todos os 12 meses
                </button>
                <button
                  type="button"
                  onClick={() => setBatchForm({ ...batchForm, months: [] })}
                  className="px-2 py-1 rounded-lg bg-slate-50 hover:bg-slate-200 text-[10px] font-bold text-slate-500 cursor-pointer"
                >
                  Limpar
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
              {MONTHS.map((m) => {
                const selected = batchForm.months.includes(m.num);
                return (
                  <button
                    key={m.num}
                    type="button"
                    onClick={() => toggleBatchMonth(m.num)}
                    className={`py-2 rounded-xl font-bold text-xs border transition-all cursor-pointer ${
                      selected
                        ? batchForm.status === 'Trancado'
                          ? 'bg-rose-600 text-white border-rose-600 shadow-xs'
                          : 'bg-acqua-600 text-white border-acqua-600 shadow-xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:border-acqua-400'
                    }`}
                  >
                    {m.short}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-600 font-semibold mb-1">Data Base Pgto</label>
              <input
                type="date"
                required
                value={batchForm.payment_date}
                onChange={(e) => setBatchForm({ ...batchForm, payment_date: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Valor Mensal (R$)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                disabled={batchForm.status === 'Trancado'}
                value={batchForm.status === 'Trancado' ? 0 : batchForm.amount_paid}
                onChange={(e) => setBatchForm({ ...batchForm, amount_paid: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500 font-bold disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Forma Pgto</label>
              <select
                value={batchForm.payment_method}
                disabled={batchForm.status === 'Trancado'}
                onChange={(e) => setBatchForm({ ...batchForm, payment_method: e.target.value })}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500 disabled:bg-slate-100"
              >
                {PAYMENT_METHODS.map((pm) => (
                  <option key={pm} value={pm}>{pm}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-600 font-semibold mb-1">Status</label>
              <select
                value={batchForm.status}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, status: e.target.value as 'Pago' | 'Pendente' | 'Trancado' })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-acqua-500 font-bold"
              >
                <option value="Pago">Pago</option>
                <option value="Pendente">Pendente</option>
                <option value="Trancado">Trancado (Suspenso)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-slate-600 font-semibold mb-1">Observação do lote</label>
            <input
              type="text"
              value={batchForm.notes}
              onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-acqua-500"
            />
          </div>

          <div className="pt-3 flex items-center justify-between border-t border-slate-100">
            <span className="text-[11px] font-bold text-acqua-800">
              {batchForm.months.length} {batchForm.months.length === 1 ? 'mês selecionado' : 'meses selecionados'} ({batchForm.year_ref})
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setIsBatchOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving || batchForm.months.length === 0}
                className={`px-5 py-2 rounded-xl text-white font-bold cursor-pointer disabled:opacity-50 ${
                  batchForm.status === 'Trancado'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-vital-600 hover:bg-vital-700'
                }`}
              >
                {saving ? 'Salvando...' : `Registrar ${batchForm.months.length} Meses`}
              </button>
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
