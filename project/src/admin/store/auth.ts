import { create } from 'zustand';
import { supabase } from '@/lib/supabase';

export type AdminUser = {
  id: string;
  email: string;
};

type AuthState = {
  user: AdminUser | null;
  loading: boolean;
  isAdmin: boolean;
  init: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
};

export const useAuth = create<AuthState>((set) => ({
  user: null,
  loading: true,
  isAdmin: false,
  init: async () => {
    const { data } = await supabase.auth.getSession();
    const sessionUser = data.session?.user ?? null;
    if (sessionUser) {
      const isAdmin = sessionUser.app_metadata?.role === 'admin';
      set({
        user: { id: sessionUser.id, email: sessionUser.email ?? '' },
        isAdmin,
        loading: false,
      });
    } else {
      set({ user: null, isAdmin: false, loading: false });
    }
    supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user ?? null;
      set({
        user: u ? { id: u.id, email: u.email ?? '' } : null,
        isAdmin: u?.app_metadata?.role === 'admin',
        loading: false,
      });
    });
  },
  signIn: async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    const isAdmin = data.user?.app_metadata?.role === 'admin';
    if (!isAdmin) {
      await supabase.auth.signOut();
      return { error: 'This account does not have owner access.' };
    }
    set({ user: { id: data.user.id, email: data.user.email ?? '' }, isAdmin: true });
    return {};
  },
  signOut: async () => {
    await supabase.auth.signOut();
    set({ user: null, isAdmin: false });
  },
}));
