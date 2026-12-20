import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { AlertBanner } from '../../components/ui';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { MagneticButton } from '../../components/motion/Primitives';
import { validateDbuInstitutionalEmail } from '../../utils/domainRules';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    const check = validateDbuInstitutionalEmail(email);
    if (!check.valid) {
      setError(check.reason);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiClient.post('/auth/forgot-password', {
        email: check.normalizedEmail,
      });
      setResult(res.data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to request password reset.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      headerAction={{ to: '/login', label: 'Sign In' }}
      visualBadge="Debre Berhan University · Password Recovery"
      visualTitle="Secure One-Time Institutional Password Reset"
    >
      <div className="card-floating p-7 sm:p-8 bg-white/96 dark:bg-[#0e1f34]/96 backdrop-blur-md space-y-5">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
            Forgot your password?
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#425c75] dark:text-slate-400">
            Enter your <code className="font-semibold">name@dbu.edu.et</code> email to prepare a
            one-time password reset token.
          </p>
        </div>

        {error && <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />}

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="forgot-email"
              className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
            >
              Institutional Email
            </label>
            <input
              id="forgot-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@dbu.edu.et"
              className="input-field mt-1 py-2.5"
            />
          </div>

          <MagneticButton className="w-full">
            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full py-2.5 text-sm"
            >
              <KeyRound className="w-4 h-4" aria-hidden="true" />
              <span>{submitting ? 'Preparing Reset...' : 'Send Password Reset Link'}</span>
            </button>
          </MagneticButton>
        </form>

        {result && result.demoReset && (
          <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/35 p-4 space-y-3 text-xs">
            <div className="flex items-start gap-2 font-semibold text-amber-900 dark:text-amber-200">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>Demonstration Mode — Password Reset</span>
            </div>
            <p className="text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
              {result.demoReset.notice}
            </p>
            <Link to={result.demoReset.resetPath} className="btn-primary text-xs py-2 px-4">
              Reset Password Now
            </Link>
          </div>
        )}

        {result && !result.demoReset && (
          <AlertBanner kind="info" message={result.message} />
        )}

        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
          <Link to="/login" className="font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline">
            ← Back to Sign In
          </Link>
          <Link to="/register" className="font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline">
            Create account
          </Link>
        </div>
      </div>
    </AuthSplitShell>
  );
}
