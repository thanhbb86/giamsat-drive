import React, { useState } from 'react';
import { Eye, EyeOff, Lock, Mail, Shield, AlertTriangle, LogOut, Play } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { isSupabaseConfigured } from '../lib/supabase';

export function LoginPage() {
  const { user, signIn, signOut, authError, enterDemoMode } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!email.trim() || !password) {
      setFormError('Vui lòng nhập đầy đủ Email và Mật khẩu.');
      return;
    }

    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Invalid login credentials')) {
        setFormError('Email hoặc mật khẩu không chính xác.');
      } else if (msg.includes('rate limit')) {
        setFormError('Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ít phút.');
      } else {
        setFormError(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--color-background)] px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-[var(--color-border)]/70 bg-[var(--color-card)] p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--color-accent)]/60 bg-[var(--color-background)]">
            <Shield className="h-6 w-6 text-[var(--color-accent)]" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-mono-tech text-xl font-bold text-white">DriveGuard</h1>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Hệ thống Giám sát Google Drive & Cảnh báo khẩn
            </p>
          </div>
        </div>

        {!isSupabaseConfigured && (
          <div
            role="status"
            className="mt-5 rounded-xl border border-amber-500/60 bg-amber-500/10 p-4 text-xs text-amber-200"
          >
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Chưa kết nối Supabase (Có thể vào xem thử Demo ngay)</span>
            </div>
            <p className="mt-1.5 leading-relaxed">
              Anh có thể bấm nút bên dưới để trải nghiệm đầy đủ giao diện Dashboard, giả lập cảnh báo khẩn + còi báo, quản lý File ID trước khi điền khóa Supabase thật.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => enterDemoMode('admin')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[var(--color-accent)] px-3 text-xs font-bold text-[var(--color-on-accent)] transition-opacity hover:opacity-90"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>Xem thử (Admin)</span>
              </button>
              <button
                type="button"
                onClick={() => enterDemoMode('viewer')}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-primary)] px-3 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-secondary)]"
              >
                <Play className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
                <span>Xem thử (Viewer)</span>
              </button>
            </div>
          </div>
        )}

        {authError && (
          <div
            role="alert"
            className="mt-5 rounded-xl border border-[var(--color-destructive)]/70 bg-[#EF4444]/15 p-3.5 text-xs text-red-200"
          >
            <p className="font-semibold text-white">Không thể truy cập hệ thống</p>
            <p className="mt-1">{authError}</p>
            {user && (
              <button
                type="button"
                onClick={() => void signOut()}
                className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-red-400/50 bg-[var(--color-primary)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--color-secondary)]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng xuất tài khoản này</span>
              </button>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
              Email đăng nhập
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@congty.vn"
                className="min-h-[46px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] pl-10 pr-3 text-sm text-white placeholder:text-[var(--color-muted-foreground)]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-[var(--color-foreground)]">
              Mật khẩu
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-muted-foreground)]"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu tài khoản"
                className="min-h-[46px] w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] pl-10 pr-12 text-sm text-white placeholder:text-[var(--color-muted-foreground)]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-[var(--color-muted-foreground)] hover:text-white"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {formError && (
            <p role="alert" className="rounded-lg border border-[#EF4444]/60 bg-[#EF4444]/15 px-3 py-2 text-xs text-red-200">
              {formError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || !isSupabaseConfigured}
            className="flex min-h-[48px] w-full items-center justify-center rounded-lg bg-[var(--color-accent)] px-4 text-sm font-bold text-[var(--color-on-accent)] transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? 'Đang xác thực...' : 'Đăng nhập vào Dashboard'}
          </button>
        </form>

        <p className="mt-6 text-center text-xs text-[var(--color-muted-foreground)]">
          Hỗ trợ cài đặt trực tiếp trên Windows Desktop & Android (PWA)
        </p>
      </div>
    </div>
  );
}
