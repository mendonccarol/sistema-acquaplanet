import React, { useState } from 'react';
import { WavesIcon as Waves, MailIcon as Mail, LockIcon as Lock, AlertCircleIcon as AlertCircle, CheckCircle2Icon as CheckCircle2, ArrowRightIcon as ArrowRight, KeyRoundIcon as KeyRound, SettingsIcon as Settings, ShieldCheckIcon as ShieldCheck, FlaskConicalIcon as FlaskConical } from '../components/icons/src';
import { useAuth } from '../context/AuthContext';
import { isSupabaseConfigured, isLocalDevPreview } from '../services/supabase';

export const Login: React.FC = () => {
  const { signIn, resetPassword, authError, enterLocalPreview } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
        setSuccessMsg(
          'Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.'
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Não foi possível concluir a autenticação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-acqua-950 to-slate-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Branding */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-acqua-600 via-acqua-500 to-vital-400 flex items-center justify-center text-white shadow-xl shadow-acqua-500/30 mb-4">
            <Waves className="w-9 h-9 " />
          </div>
          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            Acqua<span className="text-acqua-400">Planet</span>
          </h1>
          <p className="text-xs font-medium text-slate-400 uppercase tracking-widest mt-1">
            Gestão da academia
          </p>
        </div>

        {/* Card */}
        <div className="bg-white rounded-3xl shadow-2xl p-6 sm:p-8 border border-slate-100">
          {isLocalDevPreview && enterLocalPreview ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-2xl bg-acqua-50 border border-acqua-200 text-acqua-950">
                <FlaskConical className="w-5 h-5 text-acqua-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold text-sm mb-1">Modo Preview Local (DEV)</p>
                  <p className="text-slate-600">
                    Carregando os dados locais da planilha para testes de UI/UX sem precisar das
                    credenciais do Supabase agora. Em produção este modo é removido automaticamente.
                  </p>
                </div>
              </div>

              {(error || authError) && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error || authError}</span>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => enterLocalPreview()}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl bg-acqua-600 hover:bg-acqua-700 text-white font-bold text-xs shadow-lg shadow-acqua-600/20 transition-all cursor-pointer"
                >
                  <span className="flex items-center gap-2.5">
                    <ShieldCheck className="w-4 h-4" />
                    Entrar como Administrador (Acesso Total)
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

              </div>
            </div>
          ) : !isSupabaseConfigured ? (
            <div className="space-y-4">
              <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
                <Settings className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed">
                  <p className="font-bold text-sm mb-1">Ambiente Supabase não configurado</p>
                  <p>
                    Defina as variáveis de ambiente{' '}
                    <code className="font-mono bg-amber-100 px-1 rounded">VITE_SUPABASE_URL</code> e{' '}
                    <code className="font-mono bg-amber-100 px-1 rounded">
                      VITE_SUPABASE_ANON_KEY
                    </code>{' '}
                    no painel do <strong>Cloudflare Pages</strong>.
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 text-center">
                Consulte o guia <code className="font-mono">DEPLOY.md</code> na raiz do repositório.
              </p>
            </div>
          ) : (
            <>
              <div className="mb-6">
                <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">
                  {mode === 'login' ? 'Entrar' : 'Recuperar senha'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {mode === 'login'
                    ? 'Use seu e-mail e senha cadastrados.'
                    : 'Informe seu e-mail para receber o link de redefinição.'}
                </p>
              </div>

              {(error || authError) && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error || authError}</span>
                </div>
              )}

              {successMsg && (
                <div className="mb-4 flex items-start gap-2.5 p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    E-mail corporativo
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="seu.email@acquaplanet.com.br"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-acqua-500/20 focus:border-acqua-500 text-slate-900"
                    />
                  </div>
                </div>

                {mode === 'login' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Senha
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="password"
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-acqua-500/20 focus:border-acqua-500 text-slate-900"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-acqua-600 hover:bg-acqua-700 disabled:opacity-60 text-white font-bold text-xs shadow-lg shadow-acqua-600/25 transition-all cursor-pointer"
                >
                  {submitting ? (
                    <span>Processando...</span>
                  ) : mode === 'login' ? (
                    <>
                      <span>Entrar no Sistema</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>Enviar Link de Recuperação</span>
                    </>
                  )}
                </button>
              </form>

              <div className="mt-5 pt-4 border-t border-slate-100 text-center">
                {mode === 'login' ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs font-semibold text-acqua-600 hover:text-acqua-700"
                  >
                    Esqueci minha senha
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-700"
                  >
                    Voltar para o login
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        <p className="text-center text-[11px] text-slate-500 mt-6">
          Acqua Planet
        </p>
      </div>
    </div>
  );
};
