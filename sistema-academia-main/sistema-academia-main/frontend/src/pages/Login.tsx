import React, { useState } from 'react';
import {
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
import { ThemeToggle } from '../components/layout/ThemeToggle';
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
    <main className="min-h-screen bg-white dark:bg-slate-950 lg:grid lg:grid-cols-[1.02fr_0.98fr] transition-colors">
      <section className="relative isolate hidden min-h-screen overflow-hidden bg-acqua-900 px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-16 2xl:px-24">
        <div className="relative z-10 flex items-center">
          <img
            src="/logo-acqua-planet-dark.png"
            alt="Acqua Planet"
            className="h-20 w-auto object-contain"
          />
        </div>

        <div className="relative z-10 max-w-xl pb-28 xl:pb-32">
          <h1 className="max-w-lg text-balance text-4xl font-extrabold leading-[1.1] tracking-tight xl:text-5xl 2xl:text-[3.5rem]">

            Toda a rotina da Acqua Planet, com mais clareza.
          </h1>
          <p className="mt-5 max-w-md text-pretty text-base leading-7 text-sky-100/80">
            Acompanhe a operação da academia e mantenha tudo em movimento, dentro e fora da água.
          </p>
          <div className="mt-8 flex items-center gap-2.5 text-sm font-medium text-sky-100/85">
            <ShieldCheck className="h-4 w-4 text-sky-300" />
            Ambiente seguro para administradores
          </div>
        </div>

        <svg aria-hidden="true" viewBox="0 0 560 330" fill="none" className="pointer-events-none absolute bottom-20 right-[-3.5rem] z-0 w-[min(68%,34rem)] opacity-90 xl:bottom-24 xl:right-[-2rem]">
          <rect x="34" y="24" width="478" height="276" rx="22" fill="#075985" stroke="#7dd3fc" strokeOpacity=".48" strokeWidth="2" />
          <path d="M58 92C118 74 177 110 237 92C297 74 356 110 416 92C452 81 482 84 498 90" stroke="#bae6fd" strokeOpacity=".72" strokeWidth="8" strokeLinecap="round" />
          <path d="M58 151C118 133 177 169 237 151C297 133 356 169 416 151C452 140 482 143 498 149" stroke="#e0f2fe" strokeOpacity=".8" strokeWidth="8" strokeLinecap="round" />
          <path d="M58 210C118 192 177 228 237 210C297 192 356 228 416 210C452 199 482 202 498 208" stroke="#7dd3fc" strokeOpacity=".68" strokeWidth="8" strokeLinecap="round" />
          <path d="M58 269C118 251 177 287 237 269C297 251 356 287 416 269C452 258 482 261 498 267" stroke="#bae6fd" strokeOpacity=".52" strokeWidth="8" strokeLinecap="round" />
          <path d="M169 24V300M289 24V300M409 24V300" stroke="#e0f2fe" strokeOpacity=".14" strokeWidth="2" />
          <circle cx="462" cy="54" r="5" fill="#34d399" />
        </svg>
        <p className="relative z-10 text-xs text-sky-100/55">© {new Date().getFullYear()} Acqua Planet</p>
      </section>

      <section className="relative flex min-h-screen flex-col justify-center bg-slate-50 dark:bg-slate-950 px-5 py-8 sm:px-10 lg:px-12 xl:px-20 transition-colors">
        <div className="absolute right-5 top-5 sm:right-8 sm:top-6">
          <ThemeToggle />
        </div>
        <div className="mx-auto w-full max-w-[27rem]">
          <div className="mb-8 flex items-center lg:hidden">
            <img
              src="/logo-acqua-planet.png"
              alt="Acqua Planet"
              className="h-16 w-auto object-contain dark:hidden"
            />
            <img
              src="/logo-acqua-planet-dark.png"
              alt="Acqua Planet"
              className="hidden h-16 w-auto object-contain dark:block"
            />
          </div>

          <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 sm:p-9 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-8">
            <h2 className="text-balance text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 sm:text-[2.1rem]">
              {mode === 'login' ? (isLocalDevPreview ? 'Preview local' : 'Entrar no sistema') : 'Recuperar acesso'}
            </h2>
            <p className="mt-2 text-pretty text-sm leading-6 text-slate-500 dark:text-slate-400">
              {mode === 'login' ? (isLocalDevPreview ? 'Veja o sistema com a base local de desenvolvimento.' : 'Acesse a gestão da academia com seu e-mail e senha.') : 'Informe seu e-mail para receber as instruções de redefinição.'}
            </p>
          </div>

          {isLocalDevPreview && enterLocalPreview ? (
            <div className="space-y-5">
              <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">Este acesso é exclusivo ao ambiente de desenvolvimento.</p>
              {feedback && <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-700"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /><span>{feedback}</span></div>}
              <button type="button" onClick={() => enterLocalPreview()} className="flex w-full items-center justify-between gap-3 rounded-lg bg-acqua-700 px-5 py-4 text-sm font-bold text-white transition-colors hover:bg-acqua-800 focus:outline-none focus:ring-4 focus:ring-acqua-500/25">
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
                  <label htmlFor="login-email" className="mb-2 block text-sm font-semibold text-slate-700 dark:text-slate-300">E-mail</label>
                  <div className="relative">
                    <Mail aria-hidden="true" className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                    <input id="login-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="voce@acquaplanet.com.br" className="w-full rounded-lg border border-slate-200 bg-white py-3.5 dark:border-slate-700 dark:bg-slate-950 pl-11 pr-4 text-sm text-slate-900 outline-none dark:text-slate-100 transition placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 focus:border-acqua-600 focus:ring-4 focus:ring-acqua-500/10" />
                  </div>
                </div>

                {mode === 'login' && <div>
                  <div className="mb-2 flex items-center justify-between"><label htmlFor="login-password" className="block text-sm font-semibold text-slate-700 dark:text-slate-300">Senha</label></div>
                  <div className="relative">
                    <Lock aria-hidden="true" className="absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-slate-400" />
                    <input id="login-password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Digite sua senha" className="w-full rounded-lg border border-slate-200 bg-white py-3.5 dark:border-slate-700 dark:bg-slate-950 pl-11 pr-12 text-sm text-slate-900 outline-none dark:text-slate-100 transition placeholder:text-slate-400 dark:placeholder:text-slate-500 hover:border-slate-300 focus:border-acqua-600 focus:ring-4 focus:ring-acqua-500/10" />
                    <button type="button" aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'} aria-pressed={showPassword} onClick={() => setShowPassword((shown) => !shown)} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-slate-400 transition hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-acqua-500/30"><Eye className="h-[18px] w-[18px]" /></button>
                  </div>
                </div>}

                <button type="submit" disabled={submitting} className="flex w-full items-center justify-center gap-2 rounded-lg bg-acqua-700 px-4 py-3.5 text-sm font-bold text-white transition-colors hover:bg-acqua-800 focus:outline-none focus:ring-4 focus:ring-acqua-500/25 disabled:cursor-wait disabled:opacity-60">
                  {submitting ? <span>Processando...</span> : mode === 'login' ? <><span>Entrar no sistema</span><ArrowRight className="h-4 w-4" /></> : <><KeyRound className="h-4 w-4" /><span>Enviar link de recuperação</span></>}
                </button>
              </form>

              <div className="mt-6 border-t border-slate-100 pt-5 text-center dark:border-slate-800">
                {mode === 'login' ? <button type="button" onClick={() => { setMode('reset'); setError(null); setSuccessMsg(null); }} className="text-sm font-semibold text-acqua-700 underline-offset-4 transition hover:text-acqua-800 hover:underline">Esqueci minha senha</button> : <button type="button" onClick={() => { setMode('login'); setError(null); setSuccessMsg(null); }} className="text-sm font-semibold text-acqua-700 underline-offset-4 transition hover:text-acqua-800 hover:underline">Voltar para o login</button>}
              </div>
            </>
          )}
          </div>
          <p className="mt-6 text-center text-xs text-slate-400 dark:text-slate-500">Acesso restrito à equipe administrativa</p>
        </div>
      </section>
    </main>
  );
};
