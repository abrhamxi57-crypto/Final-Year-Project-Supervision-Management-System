import React from 'react';
import {
  AlertCircle,
  AlertOctagon,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { ProgressBar } from '../ui';

export function RiskLevelBadge({ riskLevel }) {
  if (riskLevel === 'CRITICAL') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 ring-1 ring-inset ring-rose-600/30 whitespace-nowrap">
        <AlertOctagon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>CRITICAL RISK</span>
      </span>
    );
  }
  if (riskLevel === 'HIGH') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-600/20 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>HIGH RISK</span>
      </span>
    );
  }
  if (riskLevel === 'MEDIUM') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/25 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>ATTENTION</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 whitespace-nowrap">
      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>ON TRACK</span>
    </span>
  );
}

export function DeadlineStatusBadge({
  status,
  daysRemaining,
}) {
  if (status === 'COMPLETED') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 ring-1 ring-inset ring-emerald-600/20 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>COMPLETED</span>
      </span>
    );
  }
  if (status === 'OVERDUE') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 ring-1 ring-inset ring-rose-600/20 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>OVERDUE ({Math.abs(daysRemaining)}d)</span>
      </span>
    );
  }
  if (status === 'DUE_SOON') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 ring-1 ring-inset ring-amber-600/25 whitespace-nowrap">
        <CalendarClock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{daysRemaining === 0 ? 'DUE TODAY' : `DUE SOON (${daysRemaining}d)`}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ring-1 ring-inset ring-slate-300/70 dark:ring-slate-700 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>UPCOMING ({daysRemaining}d)</span>
    </span>
  );
}

export function ProjectHealthCard({
  assessment,
  compact = false,
}) {
  const tone =
    assessment.riskLevel === 'CRITICAL' || assessment.riskLevel === 'HIGH'
      ? 'border-rose-200/90 dark:border-rose-900/60'
      : assessment.riskLevel === 'MEDIUM'
      ? 'border-amber-200/90 dark:border-amber-900/60'
      : 'border-emerald-200/80 dark:border-emerald-900/50';

  return (
    <div className={`card-surface p-5 space-y-4 border ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono-tabular font-semibold text-[#0b639c] dark:text-[#38bdf8]">
              {assessment.projectCode}
            </span>
            <span aria-hidden="true">·</span>
            <span>{assessment.teamName}</span>
            <span aria-hidden="true">·</span>
            <span>{assessment.departmentCode}</span>
          </div>
          <h3 className="mt-1 text-sm font-bold text-[#0a2540] dark:text-white leading-snug">
            {assessment.projectTitle}
          </h3>
        </div>
        <RiskLevelBadge riskLevel={assessment.riskLevel} />
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-2.5">
          <div className="text-slate-500 dark:text-slate-400">Risk Score</div>
          <div className="mt-0.5 font-mono-tabular text-sm font-bold text-[#0a2540] dark:text-white">
            {assessment.riskScore} / 100
          </div>
        </div>
        <div className="rounded-lg bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 p-2.5">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span>Progress</span>
            <span className="font-mono-tabular font-semibold text-[#0a2540] dark:text-white">
              {assessment.progressPercentage}%
            </span>
          </div>
          <ProgressBar
            value={assessment.progressPercentage}
            size="sm"
            tone={
              assessment.riskLevel === 'LOW'
                ? 'emerald'
                : assessment.riskLevel === 'MEDIUM'
                ? 'amber'
                : 'blue'
            }
          />
        </div>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
        {assessment.summary}
      </p>

      {assessment.reasons.length > 0 && (
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
            Detected Risk Factors
          </div>
          <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
            {(compact ? assessment.reasons.slice(0, 3) : assessment.reasons).map((r, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 mt-1.5 shrink-0" />
                <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-lg bg-[#eef6fc] dark:bg-[#0e2640]/50 border border-[#b9dcf5] dark:border-[#229ae6]/40 p-3 flex items-start gap-2.5 text-xs">
        <ShieldCheck className="w-4 h-4 text-[#0b639c] dark:text-[#38bdf8] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <span className="font-semibold text-[#0a2540] dark:text-white">Recommended Action: </span>
          <span className="text-slate-700 dark:text-slate-300">{assessment.recommendedAction}</span>
        </div>
      </div>
    </div>
  );
}
