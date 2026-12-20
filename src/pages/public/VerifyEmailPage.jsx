import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, MailCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { AlertBanner } from '../../components/ui';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { MagneticButton } from '../../components/motion/Primitives';
import { validateDbuInstitutionalEmail } from '../../utils/domainRules';

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const initialEmail = searchParams.get('email') ?? '';

  const [tokenInput, setTokenInput] = useState(initialToken);
  const [resendEmail, setResendEmail] = useState(initialEmail);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [verifiedUser, setVerifiedUser] = useState(null);
  const [resendResponse, setResendResponse] = useState(null);
  const [error, setError] = useState(null);
  const autoVerifiedTokenRef = useRef('');

  const runVerification = async (rawToken) => {
    const clean = String(rawToken ?? '').trim();
    if (!clean) {
      setError('Enter the verification token sent to your institutional account.');
      return;
    }
    setVerifying(true);
    setError(null);
    try {
      const res = await apiClient.post('/auth/verify-email', { token: clean });
      setVerifiedUser(res.data.user);
    } catch (err) {
      setError(extractApiError(err, 'Unable to verify email token.'));
    } finally {
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (initialToken && autoVerifiedTokenRef.current !== initialToken) {
      autoVerifiedTokenRef.current = initialToken;
      runVerification(initialToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  const handleResend = async (e) => {
    e.preventDefault();
    setError(null);
    const check = validateDbuInstitutionalEmail(resendEmail);
    if (!check.valid) {
      setError(check.reason);
      return;
    }

    setResending(true);
    try {
      const res = await apiClient.post('/auth/resend-verification', {
        email: check.normalizedEmail,
      });
      setResendResponse(res.data);
      if (res.data.demoVerification?.token) {
        setTokenInput(res.data.demoVerification.token);
      }
    } catch (err) {
      setError(extractApiError(err, 'Unable to resend verification link.'));
    } finally {
      setResending(false);
    }
  };

  return (
    <AuthSplitShell
      headerAction={{ to: '/login', label: 'Sign In' }}
      visualBadge="Debre Berhan University · Email Verification"
      visualTitle="Confirm Your Institutional @dbu.edu.et Identity"
    >
      <div className="card-floating p-7 sm:p-8 bg-white/96 dark:bg-[#0e1f34]/96 backdrop-blur-md space-y-5">
        {verifiedUser ? (
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Email Verified Successfully</span>
            </div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
              Your account is ready
            </h1>
            <p className="text-xs sm:text-sm text-[#425c75] dark:text-slate-300 leading-relaxed">
              <span className="font-mono-tabular font-semibold">{verifiedUser.email}</span> has been
              verified for role <strong>{verifiedUser.role.replace(/_/g, ' ')}</strong>. You can now
              sign in and access your role dashboard.
            </p>
            <MagneticButton className="w-full">
              <Link to="/login" className="btn-primary w-full py-2.5 text-sm">
                Continue to Sign In
              </Link>
            </MagneticButton>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
                Verify Institutional Email
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-[#425c75] dark:text-slate-400">
                Paste your verification token below or request a fresh verification link.
              </p>
            </div>

            {error && (
              <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runVerification(tokenInput);
              }}
              className="space-y-3"
            >
              <div>
                <label
                  htmlFor="verify-token"
                  className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                >
                  Verification Token
                </label>
                <input
                  id="verify-token"
                  type="text"
                  value={tokenInput}
                  onChange={(e) => setTokenInput(e.target.value)}
                  placeholder="Paste verification token"
                  className="input-field mt-1 py-2 font-mono-tabular text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="btn-primary w-full py-2.5 text-sm"
              >
                <MailCheck className="w-4 h-4" aria-hidden="true" />
                <span>{verifying ? 'Verifying...' : 'Verify Email'}</span>
              </button>
            </form>

            <div className="border-t border-slate-200/80 dark:border-slate-800 pt-4 space-y-3">
              <div className="text-xs font-semibold text-[#0f2537] dark:text-slate-200">
                {initialEmail && !initialToken
                  ? 'Generate your Demonstration Mode verification token:'
                  : 'Need a new verification link?'}
              </div>
              <form onSubmit={handleResend} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  value={resendEmail}
                  onChange={(e) => setResendEmail(e.target.value)}
                  placeholder="name@dbu.edu.et"
                  aria-label="Institutional email for verification resend"
                  className="input-field flex-1 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={resending}
                  className="btn-secondary text-xs py-2 px-3 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{resending ? 'Sending...' : 'Resend Link'}</span>
                </button>
              </form>

              {resendResponse?.demoVerification && (
                <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/35 p-3.5 space-y-2 text-xs">
                  <div className="font-semibold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" aria-hidden="true" />
                    <span>Demonstration Mode — Verification Link Ready</span>
                  </div>
                  <p className="text-amber-900/90 dark:text-amber-200/90">
                    The token field above has been filled. Click Verify Email to complete verification.
                  </p>
                </div>
              )}

              {resendResponse && !resendResponse.demoVerification && (
                <AlertBanner kind="info" message={resendResponse.message} />
              )}
            </div>
          </>
        )}
      </div>
    </AuthSplitShell>
  );
}
