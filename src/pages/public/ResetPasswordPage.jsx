import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { AlertBanner } from '../../components/ui';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { MagneticButton } from '../../components/motion/Primitives';
import { validateRegistrationPassword } from '../../utils/domainRules';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') ?? '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [completed, setCompleted] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!token.trim()) {
      setError('A valid password reset token is required.');
      return;
    }

    const passCheck = validateRegistrationPassword(password, confirmPassword);
    if (!passCheck.valid) {
      setError(passCheck.reason);
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.post('/auth/reset-password', {
        token: token.trim(),
        password,
        confirmPassword,
      });
      setCompleted(true);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to reset password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      headerAction={{ to: '/login', label: 'Sign In' }}
      visualBadge="Debre Berhan University · Password Recovery"
      visualTitle="Choose a New Institutional Account Password"
    >
      <div className="card-floating p-7 sm:p-8 bg-white/96 dark:bg-[#0e1f34]/96 backdrop-blur-md space-y-5">
        {completed ? (
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Password Updated</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
              Ready to sign in
            </h1>
            <p className="text-xs sm:text-sm text-[#425c75] dark:text-slate-300">
              Your new password is saved cleanly using secure BCrypt hashing.
            </p>
            <Link to="/login" className="btn-primary w-full py-2.5 text-sm">
              Sign In to Portal
            </Link>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
                Reset Password
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#425c75] dark:text-slate-400">
                Enter your one-time reset token and choose a new password.
              </p>
            </div>

            {error && (
              <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="reset-token"
                  className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                >
                  Reset Token
                </label>
                <input
                  id="reset-token"
                  type="text"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="input-field mt-1 py-2 font-mono-tabular text-xs"
                />
              </div>

              <div>
                <label
                  htmlFor="reset-password"
                  className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                >
                  New Password
                </label>
                <div className="relative mt-1">
                  <input
                    id="reset-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 8 chars (upper, lower, digit)"
                    className="input-field pr-10 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reset-confirm-password"
                  className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                >
                  Confirm New Password
                </label>
                <input
                  id="reset-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="input-field mt-1 py-2"
                />
              </div>

              <MagneticButton className="w-full">
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full py-2.5 text-sm"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>{submitting ? 'Updating Password...' : 'Update Password'}</span>
                </button>
              </MagneticButton>
            </form>
          </>
        )}
      </div>
    </AuthSplitShell>
  );
}
