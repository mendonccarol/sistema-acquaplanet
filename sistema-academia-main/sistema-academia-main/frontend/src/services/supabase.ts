import { createClient, SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('SEU-PROJETO') &&
    !supabaseAnonKey.includes('sua-chave')
);

/**
 * Modo de preview local: ativo EXCLUSIVAMENTE em `npm run dev` quando o Supabase
 * ainda não foi configurado. No build de produção (`vite build`), `import.meta.env.DEV`
 * é `false` e este caminho é removido estaticamente pelo bundler.
 */
export const isLocalDevPreview = Boolean(import.meta.env.DEV && !isSupabaseConfigured);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function requireSupabase(): SupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase não configurado. Defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no ambiente.'
    );
  }
  return supabase;
}
