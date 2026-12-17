import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { Session } from '@supabase/supabase-js';
import { UserProfile, UserRole } from '../types';
import { supabase, isSupabaseConfigured, isLocalDevPreview } from '../services/supabase';
import { getDevDataset } from '../services/devStore';
import { api } from '../services/api';

interface AuthContextType {
  currentUser: UserProfile | null;
  loading: boolean;
  authError: string | null;
  isAdmin: boolean;
  isPreviewMode: boolean;
  role: UserRole;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateCurrentUserProfile: (updates: {
    name?: string;
    avatar_url?: string | null;
  }) => Promise<UserProfile>;
  enterLocalPreview?: () => Promise<void>;
}

const DEV_USER_KEY = 'acqua_planet_dev_preview_user';
const AuthContext = createContext<AuthContextType | undefined>(undefined);

function mapAuthErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Seu e-mail ainda não foi confirmado. Verifique sua caixa de entrada.';
  }
  if (lower.includes('too many requests')) {
    return 'Muitas tentativas. Aguarde alguns instantes e tente novamente.';
  }
  return message;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const loadUserProfile = useCallback(async (session: Session | null) => {
    if (!supabase || !session?.user) {
      setCurrentUser(null);
      setLoading(false);
      return;
    }

    try {
      setAuthError(null);
      const { data: profileData, error: profileErr } = await supabase
        .from('profiles')
        .select('id, name, email, role, specialty, avatar_url')
        .eq('id', session.user.id)
        .maybeSingle();

      if (profileErr) {
        throw profileErr;
      }

      if (!profileData) {
        setAuthError(
          'Sua conta está autenticada, mas não possui perfil vinculado na tabela profiles. Peça ao administrador para verificar.'
        );
        setCurrentUser(null);
        void supabase.auth
          .signOut()
          .catch((err) => console.error('Erro ao encerrar sessão sem perfil:', err));
        setLoading(false);
        return;
      }

      if (profileData.role !== 'admin') {
        setAuthError('Acesso restrito a administradores.');
        setCurrentUser(null);
        void supabase.auth
          .signOut()
          .catch((err) => console.error('Erro ao encerrar sessão sem perfil admin:', err));
        return;
      }

      setCurrentUser(profileData as UserProfile);
    } catch (err: any) {
      console.error('Erro ao carregar perfil:', err);
      setAuthError(err?.message || 'Erro ao carregar dados do perfil.');
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Modo Preview Local (somente em `npm run dev` sem Supabase configurado)
    if (isLocalDevPreview) {
      let active = true;
      (async () => {
        try {
          const ds = await getDevDataset();
          if (!active) return;
          const savedPreview = sessionStorage.getItem(DEV_USER_KEY);
          if (savedPreview) {
            const found = ds.profiles.find((p) => p.role === 'admin') || ds.profiles[0] || null;
            setCurrentUser(found ? { ...found, role: 'admin' } : null);
          }
        } catch (err: any) {
          if (active) setAuthError(err?.message || 'Erro ao carregar dados de preview local.');
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => {
        active = false;
      };
    }

    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let active = true;

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) {
        loadUserProfile(session);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) {
        loadUserProfile(session);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadUserProfile]);

  const enterLocalPreview = async () => {
    if (!isLocalDevPreview) return;
    const ds = await getDevDataset();
    const chosen = ds.profiles.find((p) => p.role === 'admin') || ds.profiles[0] || null;
    if (chosen) {
      sessionStorage.setItem(DEV_USER_KEY, 'admin');
      setCurrentUser({ ...chosen, role: 'admin' });
      setAuthError(null);
    }
  };

  const signIn = async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase não configurado.');
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      throw new Error(mapAuthErrorMessage(error.message));
    }
  };

  const signOut = async () => {
    if (isLocalDevPreview) {
      sessionStorage.removeItem(DEV_USER_KEY);
      setCurrentUser(null);
      return;
    }
    if (!supabase) return;
    await supabase.auth.signOut();
    setCurrentUser(null);
  };

  const resetPassword = async (email: string) => {
    if (!supabase) {
      throw new Error('Supabase não configurado.');
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    if (error) {
      throw new Error(mapAuthErrorMessage(error.message));
    }
  };

  const refreshProfile = async () => {
    if (!supabase) return;
    const {
      data: { session },
    } = await supabase.auth.getSession();
    await loadUserProfile(session);
  };

  const updateCurrentUserProfile = async (updates: {
    name?: string;
    avatar_url?: string | null;
  }): Promise<UserProfile> => {
    if (!currentUser) {
      throw new Error('Nenhum usuário autenticado.');
    }
    const updated = await api.updateProfile(currentUser.id, updates);
    setCurrentUser(updated);
    return updated;
  };

  const role: UserRole = 'admin';
  const isAdmin = role === 'admin';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        authError,
        isAdmin,
        isPreviewMode: isLocalDevPreview,
        role,
        signIn,
        signOut,
        resetPassword,
        refreshProfile,
        updateCurrentUserProfile,
        enterLocalPreview: isLocalDevPreview ? enterLocalPreview : undefined,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return ctx;
};
