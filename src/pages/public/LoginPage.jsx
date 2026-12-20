import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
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
      <div className="card-floating p-7 sm:p-9 bg-white/96 dark:bg-[#0e1f34]/96 backdrop-blur-md">
        <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
          Sign in to your account
        </h1>
        <p className="mt-1.5 text-xs sm:text-sm text-[#425c75] dark:text-slate-400">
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
              <div className="rounded-xl border border-[#229ae6]/35 bg-[#eef6fc] dark:bg-[#0e2640]/70 p-3.5 space-y-2.5 text-xs">
                <p className="text-[#0f2537] dark:text-sky-100 leading-relaxed">
                  Your account (<span className="font-mono-tabular font-semibold">{unverifiedEmail}</span>) is registered,
                  but email verification hasn&apos;t been completed yet.
                </p>
                <Link
                  to={`/verify-email?email=${encodeURIComponent(unverifiedEmail)}`}
                  className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5"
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
              className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
            >
              University Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onBlur={() => setTouchedEmail(true)}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@dbu.edu.et"
              className={`input-field mt-1.5 py-2.5 ${
                emailInvalid ? 'border-rose-500 focus:border-rose-500' : ''
              }`}
            />
            {emailInvalid && (
              <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                Enter a valid institutional email address.
              </p>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
              >
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-medium text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <div className="relative mt-1.5">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="input-field pr-10 py-2.5"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Keep me routed to my assigned portal</span>
          </label>

          <MagneticButton className="w-full">
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 text-sm"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </MagneticButton>
        </form>

        <div className="relative my-5">
          <div className="absolute inset-0 flex items-center" aria-hidden="true">
            <div className="w-full border-t border-slate-200 dark:border-slate-800" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="bg-white dark:bg-[#0e1f34] px-3 text-slate-400">
              Or sign in with
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={googleSubmitting}
          onClick={handleGoogleSignIn}
          className="btn-secondary w-full py-2.5 text-sm"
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
        <p className="mt-2 text-center text-[11px] text-slate-500 dark:text-slate-400">
          Only institutional <code className="font-mono-tabular font-semibold">name@dbu.edu.et</code>{' '}
          Google accounts are accepted.
        </p>

        {localhostUrl && (
          <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200/90 dark:border-amber-800/70 bg-amber-50/85 dark:bg-amber-950/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
            <span>
              Google SSO requires <code className="font-semibold">localhost</code> instead of{' '}
              <code className="font-semibold">0.0.0.0</code>.
            </span>
            <a
              href={localhostUrl}
              className="shrink-0 font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
            >
              Switch to localhost
            </a>
          </div>
        )}

        <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <span>New DBU user?</span>
          <Link
            to="/register"
            className="font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
          >
            Create @dbu.edu.et account →
          </Link>
        </div>
      </div>
    </AuthSplitShell>
  );
}
