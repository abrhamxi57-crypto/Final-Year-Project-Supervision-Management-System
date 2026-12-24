import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, Mail, MailCheck } from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { AlertBanner } from '../../components/ui';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { MagneticButton } from '../../components/motion/Primitives';

export function LoginPage() {
  const { loginWithPassword, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [unverifiedEmail, setUnverifiedEmail] = useState(null);

  const emailInvalid =
    touchedEmail && email.trim().length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const localhostUrl =
    typeof window !== 'undefined' && window.location.hostname === '0.0.0.0'
      ? `${window.location.protocol}//localhost${window.location.port ? `:${window.location.port}` : ''}${window.location.pathname}${window.location.search}`
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setUnverifiedEmail(null);
    if (!email.trim() || !password) {
      setError('Please enter both your university email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const user = await loginWithPassword(email.trim(), password);
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
      if (err && typeof err === 'object' && err.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(err.email || email.trim());
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setUnverifiedEmail(null);
    setGoogleSubmitting(true);
    try {
      const user = await loginWithGoogle();
      navigate(getRoleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <AuthSplitShell headerAction={{ to: '/register', label: 'Register' }}>
      <div className="bg-[var(--surface-elevated)] rounded-[24px] p-7 sm:p-9 border border-[var(--border-hairline)] shadow-[var(--shadow-card)]">
        <div className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#c6911e] dark:text-[#dfb044] mb-2">
          <span className="w-1.5 h-1.5 rounded-full bg-[#d49e2a]" aria-hidden="true" />
          <span>Portal Access</span>
        </div>

        <h1 className="font-display text-2xl font-bold tracking-tight text-[var(--text-ink)]">
          Sign in to your account
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-[var(--text-secondary)]">
          Debre Berhan University · Undergraduate Final-Year Project Portal
        </p>

        {error && (
          <div className="mt-5 space-y-2.5">
            <AlertBanner
              kind="error"
              message={error}
              onDismiss={() => {
                setError(null);
                setUnverifiedEmail(null);
              }}
            />
            {unverifiedEmail && (
              <div className="rounded-2xl border border-[#d49e2a]/40 bg-[#faf4e4] dark:bg-[#2a2719] p-3.5 space-y-2.5 text-xs">
                <p className="text-[var(--text-ink)] leading-relaxed">
                  Your account (<span className="font-mono-tabular font-semibold">{unverifiedEmail}</span>) is registered,
                  but email verification hasn&apos;t been completed yet.
                </p>
                <Link
                  to={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
                  className="btn-gold-pill text-[10px] py-2 px-4 inline-flex items-center gap-1.5"
                >
                  <MailCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Complete Email Verification →</span>
                </Link>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          <div>
            <label
              htmlFor="login-email"
              className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5"
            >
              University Email
            </label>
            <div className="relative flex items-center">
              <Mail
                className="w-4 h-4 text-[#3f5a5a] dark:text-[#dfb044] absolute left-4 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onBlur={() => setTouchedEmail(true)}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@dbu.edu.et"
                className={`block w-full rounded-full bg-[var(--surface-muted)] pl-11 pr-4 py-3 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-secondary)] border focus:border-[#d49e2a] focus:outline-hidden transition-colors ${
                  emailInvalid ? 'border-rose-500' : 'border-transparent'
                }`}
              />
            </div>
            {emailInvalid && (
              <p className="mt-1.5 pl-4 text-xs text-rose-600 dark:text-rose-400">
                Enter a valid institutional email address.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="login-password"
                className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)]"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-[#3f5a5a] dark:text-[#dfb044] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative flex items-center">
              <Lock
                className="w-4 h-4 text-[#3f5a5a] dark:text-[#dfb044] absolute left-4 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="block w-full rounded-full bg-[var(--surface-muted)] pl-11 pr-11 py-3 text-sm text-[var(--text-ink)] placeholder:text-[var(--text-secondary)] border border-transparent focus:border-[#d49e2a] focus:outline-hidden transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3.5 p-1 text-[var(--text-secondary)] hover:text-[var(--text-ink)] rounded-full"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 pl-1 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="rounded border-[var(--border-strong)] accent-[#3f5a5a]"
            />
            <span>Keep me routed to my assigned portal</span>
          </label>

          <MagneticButton className="w-full pt-1">
            <button
              type="submit"
              disabled={submitting}
              className="btn-gold-pill w-full py-3 text-xs"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </MagneticButton>
        </form>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-dashed border-[var(--border-strong)]" />
          </div>
          <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
            <span className="bg-[var(--surface-elevated)] px-3 text-[var(--text-secondary)]">
              Or continue with
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={googleSubmitting}
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center gap-2.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-muted)] hover:border-[#d49e2a] py-2.5 text-xs font-bold uppercase tracking-wider text-[var(--text-ink)] transition-colors disabled:opacity-55"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>{googleSubmitting ? 'Connecting...' : 'Google University SSO'}</span>
        </button>
        <p className="mt-2.5 text-center text-[11px] text-[var(--text-secondary)]">
          Only institutional <code className="font-mono-tabular font-semibold text-[var(--text-ink)]">name@dbu.edu.et</code>{' '}
          Google accounts are accepted.
        </p>

        {localhostUrl && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-2xl border border-[#d49e2a]/40 bg-[#faf4e4] dark:bg-[#2a2719] px-3.5 py-2.5 text-xs text-[var(--text-ink)]">
            <span>
              Google SSO requires <code className="font-semibold">localhost</code> instead of{' '}
              <code className="font-semibold">0.0.0.0</code>.
            </span>
            <a
              href={localhostUrl}
              className="shrink-0 font-bold text-[#c6911e] dark:text-[#dfb044] hover:underline"
            >
              Switch to localhost
            </a>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-dashed border-[var(--border-strong)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
          <span>New DBU user?</span>
          <Link
            to="/register"
            className="font-bold text-[#3f5a5a] dark:text-[#dfb044] hover:underline"
          >
            Create @dbu.edu.et account →
          </Link>
        </div>
      </div>
    </AuthSplitShell>
  );
}
