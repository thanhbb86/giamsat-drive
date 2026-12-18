import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { UserProfileRecord } from '../types/drive';
import { alertSound } from '../lib/alertSound';

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  loading: boolean;
  isAdmin: boolean;
  isActiveUser: boolean;
  isDemoMode: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  enterDemoMode: (role: 'admin' | 'viewer') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapProfileRow(row: Record<string, unknown>, fallbackEmail: string): UserProfileRecord {
  return {
    uid: String(row.id || ''),
    email: String(row.email || fallbackEmail),
    displayName: String(row.display_name || fallbackEmail),
    role: row.role === 'admin' ? 'admin' : 'viewer',
    active: Boolean(row.active),
    createdAt: String(row.created_at || ''),
    updatedAt: String(row.updated_at || ''),
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [authError, setAuthError] = useState<string | null>(null);
  const [demoRole, setDemoRole] = useState<'admin' | 'viewer' | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    const loadProfile = async (supaUser: User | null) => {
      if (!mounted) return;
      setUser(supaUser);
      setAuthError(null);

      if (!supaUser) {
        setProfile(null);
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const { data, error } = await supabase!
          .from('profiles')
          .select('*')
          .eq('id', supaUser.id)
          .maybeSingle();

        if (!mounted) return;
        if (error) {
          setProfile(null);
          setAuthError(`Không thể xác minh hồ sơ người dùng: ${error.message}`);
        } else if (!data) {
          setProfile(null);
          setAuthError(
            'Tài khoản chưa được cấp quyền trong bảng profiles của Supabase. Hãy chạy bootstrap:admin hoặc liên hệ Quản trị viên.'
          );
        } else {
          const mapped = mapProfileRow(data as Record<string, unknown>, supaUser.email || '');
          setProfile(mapped);
          if (!mapped.active) {
            setAuthError('Tài khoản của bạn đã bị tạm khóa. Vui lòng liên hệ Quản trị viên.');
          } else {
            setAuthError(null);
          }
        }
      } catch (err: unknown) {
        if (!mounted) return;
        setProfile(null);
        setAuthError(err instanceof Error ? err.message : 'Lỗi xác minh tài khoản.');
      } finally {
        if (mounted) setLoading(false);
      }
    };

    void supabase.auth.getSession().then(({ data }) => {
      void loadProfile(data.session?.user ?? null);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      void loadProfile(session?.user ?? null);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      throw new Error('Supabase chưa được cấu hình trong tệp .env hoặc driveguard-config.json.');
    }
    alertSound.unlock();
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const enterDemoMode = useCallback((role: 'admin' | 'viewer') => {
    if (isSupabaseConfigured) return;
    alertSound.unlock();
    const now = new Date().toISOString();
    setDemoRole(role);
    setProfile({
      uid: role === 'admin' ? 'demo-admin' : 'demo-viewer',
      email: role === 'admin' ? 'admin@demo.driveguard.local' : 'viewer@demo.driveguard.local',
      displayName: role === 'admin' ? 'Quản trị viên (Demo)' : 'Người xem (Demo)',
      role,
      active: true,
      createdAt: now,
      updatedAt: now,
    });
    setAuthError(null);
  }, []);

  const signOut = useCallback(async () => {
    alertSound.stopAlarm();
    setDemoRole(null);
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
  }, []);

  const isDemoMode = !isSupabaseConfigured && demoRole !== null;
  const isActiveUser = isDemoMode || Boolean(user && profile && profile.active);
  const isAdmin = isDemoMode
    ? demoRole === 'admin'
    : Boolean(isActiveUser && profile?.role === 'admin');

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        isAdmin,
        isActiveUser,
        isDemoMode,
        authError,
        signIn,
        signOut,
        enterDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
