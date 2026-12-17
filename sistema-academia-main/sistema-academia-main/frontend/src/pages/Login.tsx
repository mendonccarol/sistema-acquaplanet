import React, { useState } from 'react';
import {
  WavesIcon as Waves,
  MailIcon as Mail,
  LockIcon as Lock,
  AlertCircleIcon as AlertCircle,
  CheckCircle2Icon as CheckCircle2,
  ArrowRightIcon as ArrowRight,
  KeyRoundIcon as KeyRound,
  SettingsIcon as Settings,
  ShieldCheckIcon as ShieldCheck,
  FlaskConicalIcon as FlaskConical,
  EyeIcon as Eye,
} from '../components/icons/src';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, isLocalDevPreview } from '../services/supabase';

export const Login: React.FC = () => {
  const { signIn, resetPassword, authError, enterLocalPreview } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signIn(email.trim(), password);
      } else {
        await resetPassword(email.trim());
        setSuccessMsg('Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.');
      }
    } catch (err: any) {
      setError(err?.message || 'Não foi possível concluir a autenticação.');
    } finally {
      setSubmitting(false);
    }
  };

  const feedback = error || authError;

  return (
    <main className="min-h-screen bg-white lg:grid lg:grid-cols-[1.02fr_0.98fr]">
      <section className="relative hidden min-h-screen overflow-hidden bg-[#062c43] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_18%_18%,rgba(14,165,233,0.22),transparent_42%),radial-gradient(ellipse_at_82%_78%,rgba(16,185,129,0.16),transparent_38%)]" />
        <div className="absolute -bottom-44 -left-28 h-[32rem] w-[48rem] rotate-[-12deg] rounded-[48%] border border-white/[0.08]" />
        <div className="absolute -bottom-56 -left-20 h-[32rem] w-[48rem] rotate-[-12deg] rounded-[48%] border border-white/[0.07]" />
        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-[#087ca6] shadow-lg shadow-black/10">
            <Waves className="h-6 w-6" />
          </div>
          <span className="text-lg font-extrabold tracking-tight">Acqua<span className="text-sky-300">Planet</span></span>
        </div>

        <div className="relative z-10 max-w-xl pb-10">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.07] px-3.5 py-2 text-xs font-semibold text-sky-100">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-300" />
            Gestão feita para acompanhar seu ritmo
          </div>
          <h1 className="max-w-lg text-4xl font-extrabold leading-[1.12] tracking-tight xl:text-5xl">
            Mais tempo para cuidar de quem está na água.
          </h1>
          <p className="mt-5 max-w-md text-base leading-7 text-sky-100/75">
            Acompanhe a rotina da academia em um só lugar, com clareza e tranquilidade.
          </p>
          <div className="mt-10 flex items-center gap-3 text-sm text-white/70">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"><ShieldCheck className="h-4 w-4 text-sky-200" /></span>
            Acesso seguro para administradores
          </div>
        </div>
        <p className="relative z-10 text-xs text-white/45">Acqua Planet · Gestão da academia</p>
      </section>

      <section className="flex min-h-screen flex-col px-5 py-7 sm:px-10 lg:justify-center lg:px-14 xl:px-24">
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center lg:flex-none">
          <div className="mb-9 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-acqua-600 text-white shadow-md shadow-acqua-600/20"><Waves className="h-5 w-5" /></div>
            <span className="text-lg font-extrabold tracking-tight text-slate-900">Acqua<span className="text-acqua-600">Planet</span></span>
          </div>

          <div className="mb-8">
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-acqua-700">Área administrativa</p>
            <h2 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-[2.1rem]">
              {mode === 'login' ? 'Boas-vindas de volta' : 'Recuperar acesso'}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {mode === 'login' ? 'Entre com suas credenciais para acessar o sistema.' : 'Informe seu e-mail e enviaremos as instruções para redefinir sua senha.'}
            </p>
          </div>

          {isLocalDevPreview && enterLocalPreview ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-2xl border border-acqua-200 bg-acqua-50 p-4 text-acqua-950">
                <FlaskConical className="mt-0.5 h-5 w-5 shrink-0 text-acqua-600" />
                <div className="text-sm leading-6">
                  <p className="font-bold">Preview local de desenvolvimento</p>
                  <p className="mt-1 text-slate-600">Use os dados locais para testar a interface sem conectar ao Supabase. Esse modo não está disponível em produção.</p>
                </div>
              </div>
              {feedback && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{feedback}</span></div>}
              <button type="button" onClick={() => enterLocalPreview()} className="flex w-full items-center justify-between gap-3 rounded-xl bg-acqua-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-acqua-600/20 transition hover:bg-acqua-700 focus:outline-none focus:ring-4 focus:ring-acqua-500/25">
                <span className="flex items-center gap-2.5"><ShieldCheck className="h-4 w-4" />Entrar como administrador</span><ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : !isSupabaseConfigured ? (
            <div className="space-y-4">
              <div role="status" className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950">
                <Settings className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div className="text-sm leading-6">
                  <p className="font-bold">Supabase não configurado</p>
                  <p className="mt-1">Defina <code className="rounded bg-amber-100 px-1 font-mono text-xs">VITE_SUPABASE_URL</code> e <code className="rounded bg-amber-100 px-1 font-mono text-xs">VITE_SUPABASE_ANON_KEY</code> nas variáveis do Cloudflare Pages.</p>
                </div>
              </div>
              <p className="text-center text-xs text-slate-500">Consulte o guia <code className="font-mono">DEPLOY.md</code> na raiz do repositório.</p>
            </div>
          ) : (
            <>
              {feedback && <div role="alert" className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm leading-5 text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{feedback}</span></div>}
              {successMsg && <div role="status" className="mb-5 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm leading-5 text-emerald-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /><span>{successMsg}</span></div>}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="login-email" className="mb-2 block text-sm font-semibold text-slate-700">E-mail</label>
                  <div className="relative">
                    <Mail aria-hidden="true" className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                    <input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@acquaplanet.com.br" className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-acqua-500 focus:ring-4 focus:ring-acqua-500/10" />
                  </div>
                </div>

                {mode === 'login' && <div>
                  <div className="mb-2 flex items-center justify-between"><label htmlFor="login-password" className="block text-sm font-semibold text-slate-700">Senha</label></div>
                  <div className="relative">
                    <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                    <input id="login-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Digite sua senha" className="w-full rounded-xl border border-slate-200 bg-white py-3.5 pl-11 pr-12 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-acqua-500 focus:ring-4 focus:ring-acqua-500/10" />
                    <button type="button" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-acqua-500/30"><Eye className="h-[18px] w-[18px]" /></button>
                  </div>
                </div>}

                <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-xl bg-acqua-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-acqua-600/20 transition hover:bg-acqua-700 focus:outline-none focus:ring-4 focus:ring-acqua-500/25 disabled:cursor-wait disabled:opacity-60">
                  {submitting ? <span>Processando...</span> : mode === 'login' ? <><span>Entrar no sistema</span><ArrowRight className="h-4 w-4" /></> : <><KeyRound className="h-4 w-4" /><span>Enviar link de recuperação</span></>}
                </button>
              </form>

              <div className="mt-6 text-center">
                {mode === 'login' ? <button type="button" onClick={() => { setMode('reset'); setError(null); setSuccessMsg(null); }} className="text-sm font-semibold text-acqua-700 underline-offset-4 transition hover:text-acqua-800 hover:underline">Esqueci minha senha</button> : <button type="button" onClick={() => { setMode('login'); setError(null); setSuccessMsg(null); }} className="text-sm font-semibold text-acqua-700 underline-offset-4 transition hover:text-acqua-800 hover:underline">Voltar para o login</button>}
              </div>
            </>
          )}
        </div>
        <footer className="mx-auto mt-8 w-full max-w-md text-center text-xs text-slate-400 lg:mt-12">© {new Date().getFullYear()} Acqua Planet <span className="mx-1.5">·</span> Acesso restrito à administração</footer>
      </section>
    </main>
  );
};
