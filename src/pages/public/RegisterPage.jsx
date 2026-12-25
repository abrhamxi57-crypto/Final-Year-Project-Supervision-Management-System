import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  MailCheck,
  ShieldAlert,
  UserCheck,
} from 'lucide-react';
import { apiClient, extractApiError } from '../../services/apiClient';
import { AlertBanner } from '../../components/ui';
import { AuthSplitShell } from '../../components/auth/AuthSplitShell';
import { MagneticButton } from '../../components/motion/Primitives';
import {
  validateDbuActorId,
  validateDbuInstitutionalEmail,
  validateRegistrationPassword,
} from '../../utils/domainRules';

const ROLE_OPTIONS = [
  {
    value: 'STUDENT',
    label: 'Student',
    hint: 'Undergraduate project team member',
  },
  {
    value: 'ADVISOR',
    label: 'Advisor',
    hint: 'Faculty supervision & review',
  },
  {
    value: 'EXAMINER',
    label: 'Examiner',
    hint: 'Defense panel evaluation',
  },
  {
    value: 'DEPARTMENT_HEAD',
    label: 'Department Head',
    hint: 'Coordination, assignments & reports',
  },
];

export function RegisterPage() {
  const [departments, setDepartments] = useState([]);
  const [role, setRole] = useState('STUDENT');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [staffNumber, setStaffNumber] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [touchedEmail, setTouchedEmail] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [registrationResult, setRegistrationResult] = useState(null);

  useEffect(() => {
    let active = true;
    apiClient
      .get('/public/departments')
      .then((res) => {
        if (!active) return;
        const list = res.data.departments ?? [];
        setDepartments(list);
        if (list.length > 0) {
          setDepartmentId((prev) => prev || String(list[0].id));
        }
      })
      .catch(() => {
        // Fallback safely if backend temporarily unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  const emailValidation = validateDbuInstitutionalEmail(email);
  const showEmailError = touchedEmail && email.trim().length > 0 && !emailValidation.valid;

  const passwordMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setTouchedEmail(true);

    if (fullName.trim().length < 2) {
      setError('Please enter your full name (at least 2 characters).');
      return;
    }

    if (!emailValidation.valid) {
      setError(emailValidation.reason);
      return;
    }

    const passCheck = validateRegistrationPassword(password, confirmPassword);
    if (!passCheck.valid) {
      setError(passCheck.reason);
      return;
    }

    if (role === 'STUDENT' || studentNumber.trim().length > 0 || staffNumber.trim().length > 0) {
      const candidateId = role === 'STUDENT' ? studentNumber.trim() : staffNumber.trim();
      if (role === 'STUDENT' || candidateId) {
        const idCheck = validateDbuActorId(candidateId);
        if (!idCheck.valid) {
          setError(idCheck.reason);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const explicitId =
        role === 'STUDENT' ? studentNumber.trim().toUpperCase() : staffNumber.trim().toUpperCase();
      const payload = {
        fullName: fullName.trim(),
        email: emailValidation.normalizedEmail,
        password,
        confirmPassword,
        role,
        ...(departmentId ? { departmentId: Number(departmentId) } : {}),
        ...(explicitId ? { institutionalId: explicitId } : {}),
        ...(role === 'STUDENT' ? { studentNumber: explicitId } : {}),
        ...(role === 'ADVISOR' || role === 'EXAMINER'
          ? {
              staffNumber: explicitId || null,
              specialization: specialization.trim() || null,
            }
          : {}),
      };

      const res = await apiClient.post('/auth/register', payload);
      setRegistrationResult(res.data);
      // Clear sensitive credentials from component state immediately
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(extractApiError(err, 'Unable to register account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthSplitShell
      headerAction={{ to: '/login', label: 'Sign In' }}
      visualBadge="Debre Berhan University · Self-Registration"
      visualTitle="Verified Role Onboarding for the School of Computing"
    >
      <div className="card-floating p-7 sm:p-8 bg-white/96 dark:bg-[#0e1f34]/96 backdrop-blur-md">
        {registrationResult ? (
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>Account Created · Verification Required</span>
            </div>

            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
                Verify your institutional email
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-[#425c75] dark:text-slate-300 leading-relaxed">
                Your <strong>{registrationResult.user.role.replace(/_/g, ' ')}</strong> account for{' '}
                <span className="font-mono-tabular font-semibold text-[#0f2537] dark:text-white">
                  {registrationResult.user.email}
                </span>{' '}
                has been registered. Verify ownership of this address before signing in.
              </p>
            </div>

            {registrationResult.verificationMode === 'DEMO' && registrationResult.demoVerification ? (
              <div className="rounded-xl border border-amber-300/80 dark:border-amber-700/60 bg-amber-50/90 dark:bg-amber-950/35 p-4 space-y-3 text-xs">
                <div className="flex items-start gap-2 text-amber-900 dark:text-amber-200 font-semibold">
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>Demonstration Mode — Email Verification</span>
                </div>
                <p className="text-amber-900/90 dark:text-amber-200/90 leading-relaxed">
                  {registrationResult.demoVerification.notice}
                </p>
                <div className="rounded-lg bg-white/90 dark:bg-[#081321] border border-amber-200 dark:border-amber-800/60 px-3 py-2 font-mono-tabular text-[11px] break-all text-[#0f2537] dark:text-sky-200">
                  {registrationResult.demoVerification.token}
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-1">
                  <Link
                    to={registrationResult.demoVerification.verificationPath}
                    className="btn-primary text-xs py-2 px-4"
                  >
                    <MailCheck className="w-4 h-4" aria-hidden="true" />
                    <span>Verify Institutional Email Now</span>
                  </Link>
                  <span className="text-[11px] text-amber-900/80 dark:text-amber-200/80">
                    Required before your first sign-in.
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-[#b9dcf5] dark:border-sky-800/60 bg-[#eef6fc] dark:bg-[#0e2640]/70 p-4 space-y-3 text-xs text-[#0f2537] dark:text-sky-100">
                <div className="font-semibold flex items-center gap-2">
                  <MailCheck className="w-4 h-4 text-[#0b639c] dark:text-[#38bdf8]" aria-hidden="true" />
                  <span>Check your @dbu.edu.et inbox</span>
                </div>
                <p className="leading-relaxed">{registrationResult.message}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    to={`/verify-email?email=${encodeURIComponent(registrationResult.user.email)}`}
                    className="btn-primary text-xs py-2 px-4"
                  >
                    Open Verification Page
                  </Link>
                  <Link to="/login" className="btn-secondary text-xs py-2 px-3">
                    Back to Sign In
                  </Link>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#0b639c] dark:text-white">
              Create your account
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#425c75] dark:text-slate-400">
              Self-register with a verified <code className="font-semibold">name@dbu.edu.et</code>{' '}
              institutional email address.
            </p>

            {error && (
              <div className="mt-4">
                <AlertBanner kind="error" message={error} onDismiss={() => setError(null)} />
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {/* Role Selection */}
              <div>
                <span className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200 mb-1.5">
                  Account Role
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {ROLE_OPTIONS.map((opt) => {
                    const selected = role === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setRole(opt.value);
                          setError(null);
                        }}
                        className={`p-2.5 rounded-xl border text-left transition-all ${
                          selected
                            ? 'border-[#229ae6] bg-[#e8f4fc] dark:bg-sky-950/60 ring-1 ring-[#229ae6]/40'
                            : 'border-slate-200 dark:border-slate-700/80 hover:border-[#229ae6]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold text-[#0f2537] dark:text-white">
                            {opt.label}
                          </span>
                          {selected && (
                            <UserCheck className="w-3.5 h-3.5 text-[#0b639c] dark:text-[#38bdf8]" aria-hidden="true" />
                          )}
                        </div>
                        <div className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Full Name */}
              <div>
                <label
                  htmlFor="reg-full-name"
                  className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                >
                  Full Name
                </label>
                <input
                  id="reg-full-name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Abebe Bikila Tadesse"
                  className="input-field mt-1 py-2"
                />
              </div>

              {/* Institutional Email */}
              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                >
                  Institutional Email (<code className="font-mono-tabular">name@dbu.edu.et</code>)
                </label>
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onBlur={() => setTouchedEmail(true)}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@dbu.edu.et"
                  className={`input-field mt-1 py-2 ${
                    showEmailError ? 'border-rose-500 focus:border-rose-500' : ''
                  }`}
                />
                {showEmailError && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {emailValidation.reason}
                  </p>
                )}
              </div>

              {/* Department */}
              {departments.length > 0 && (
                <div>
                  <label
                    htmlFor="reg-department"
                    className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                  >
                    Department (School of Computing)
                  </label>
                  <select
                    id="reg-department"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className="input-field mt-1 py-2"
                  >
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name} ({dept.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Student ID (Required for Students — DBU170xxxx format) */}
              {role === 'STUDENT' && (
                <div>
                  <label
                    htmlFor="reg-student-id"
                    className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                  >
                    Institutional Student ID (<code className="font-mono-tabular">DBU170xxxx</code>){' '}
                    <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="reg-student-id"
                    type="text"
                    required
                    value={studentNumber}
                    onChange={(e) => setStudentNumber(e.target.value)}
                    placeholder="DBU1700610"
                    className="input-field mt-1 py-2 font-mono-tabular uppercase"
                  />
                </div>
              )}

              {/* Optional Institutional ID & Specialization (Advisors, Examiners & Department Heads) */}
              {role !== 'STUDENT' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="reg-staff-id"
                      className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                    >
                      Institutional ID (<code className="font-mono-tabular">DBU170xxxx</code>){' '}
                      <span className="text-slate-400 font-normal">(Optional)</span>
                    </label>
                    <input
                      id="reg-staff-id"
                      type="text"
                      value={staffNumber}
                      onChange={(e) => setStaffNumber(e.target.value)}
                      placeholder="DBU1700105"
                      className="input-field mt-1 py-2 font-mono-tabular uppercase"
                    />
                    <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                      Leave blank to auto-assign a unique DBU170xxxx ID.
                    </p>
                  </div>
                  {(role === 'ADVISOR' || role === 'EXAMINER') && (
                    <div>
                      <label
                        htmlFor="reg-specialization"
                        className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                      >
                        Specialization <span className="text-slate-400 font-normal">(Optional)</span>
                      </label>
                      <input
                        id="reg-specialization"
                        type="text"
                        value={specialization}
                        onChange={(e) => setSpecialization(e.target.value)}
                        placeholder="Distributed Systems"
                        className="input-field mt-1 py-2"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                  >
                    Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min 8 chars (Aa1)"
                      className="input-field pr-9 py-2"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-semibold text-[#0f2537] dark:text-slate-200"
                  >
                    Confirm Password
                  </label>
                  <div className="relative mt-1">
                    <input
                      id="reg-confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repeat password"
                      className={`input-field pr-9 py-2 ${
                        passwordMismatch ? 'border-rose-500 focus:border-rose-500' : ''
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {passwordMismatch ? (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Password and confirm password do not match.
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Use at least 8 characters including uppercase, lowercase, and numeric characters.
                </p>
              )}

              <MagneticButton className="w-full">
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full py-2.5 text-sm"
                >
                  {submitting ? 'Creating Account...' : 'Register Institutional Account'}
                </button>
              </MagneticButton>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
              <span>Already have an account?</span>
              <Link
                to="/login"
                className="font-semibold text-[#0b639c] dark:text-[#38bdf8] hover:underline"
              >
                Sign in to portal →
              </Link>
            </div>
          </>
        )}
      </div>
    </AuthSplitShell>
  );
}
