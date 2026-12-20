import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FolderOpen,
  Info,
  X,
  XCircle,
} from 'lucide-react';
import { PROJECT_STATUS_LABELS } from '../utils/domainRules';
import { EmptyState3DVisual } from './3d/StateVisuals';
import { Spatial3DCard } from './motion/Scene3D';
import { AnimatedCounter } from './motion/Primitives';

export function BrandMark({
  dark = false,
  size = 'md',
}) {
  const dims =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full shrink-0 overflow-hidden ${dims} ${
        dark
          ? 'ring-1 ring-white/35 shadow-sm shadow-[#0f2942]/30 bg-white/15'
          : 'ring-1 ring-slate-200/80 dark:ring-white/20 shadow-xs bg-white'
      }`}
      aria-hidden="true"
    >
      <img
        src="/dbu-logo.png"
        alt=""
        className="w-full h-full object-contain"
        decoding="async"
      />
    </span>
  );
}

export function UserAvatar({
  name = 'User',
  src = null,
  size = 'md',
  tone = 'slate',
}) {
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const initials =
    String(name ?? '')
      .replace(/^(Dr\.|Prof\.|Mr\.|Ms\.)\s+/i, '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join('') || 'U';

  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[11px]'
      : size === 'lg'
      ? 'w-10 h-10 text-sm'
      : size === 'xl'
      ? 'w-24 h-24 text-2xl'
      : 'w-8 h-8 text-xs';

  const toneClass =
    tone === 'blue'
      ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 ring-sky-200 dark:ring-sky-800/60'
      : tone === 'emerald'
      ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 ring-emerald-200 dark:ring-emerald-800/60'
      : tone === 'amber'
      ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 ring-amber-200 dark:ring-amber-800/60'
      : tone === 'indigo'
      ? 'bg-sky-100 dark:bg-sky-950/70 text-[#0b639c] dark:text-sky-300 ring-sky-200 dark:ring-sky-800/60'
      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ring-slate-300/70 dark:ring-slate-700';

  if (src && !imgFailed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full ring-1 overflow-hidden shrink-0 bg-slate-100 dark:bg-slate-800 ring-slate-200/80 dark:ring-white/20 ${sizeClass}`}
      >
        <img
          src={src}
          alt={name || 'User avatar'}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full font-display font-semibold ring-1 shrink-0 ${sizeClass} ${toneClass}`}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
}

// Refined semantic status badge for clean scanning across tables and cards
export function StatusLabel({ status }) {
  const normalized = status.toUpperCase();
  const display =
    (PROJECT_STATUS_LABELS)[normalized] ||
    normalized
      .split('_')
      .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
      .join(' ');

  let badgeClass =
    'bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 ring-slate-300/80 dark:ring-slate-700';
  let dotClass = 'bg-slate-400';

  if (
    [
      'APPROVED',
      'PROPOSAL_APPROVED',
      'QUALIFIED',
      'QUALIFIED_FOR_DEFENSE',
      'PASSED',
      'PASS',
      'COMPLETED',
      'DEFENSE_COMPLETED',
      'ACTIVE',
    ].includes(normalized)
  ) {
    badgeClass =
      'bg-emerald-50 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 ring-emerald-600/20 dark:ring-emerald-400/25';
    dotClass = 'bg-emerald-500';
  } else if (
    [
      'REJECTED',
      'PROPOSAL_REJECTED',
      'NOT_QUALIFIED',
      'FAILED',
      'FAIL',
      'CANCELLED',
      'OVERLOADED',
      'REVOKED',
    ].includes(normalized)
  ) {
    badgeClass =
      'bg-rose-50 dark:bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-rose-600/20 dark:ring-rose-400/25';
    dotClass = 'bg-rose-500';
  } else if (
    [
      'UNDER_REVIEW',
      'PROPOSAL_UNDER_REVIEW',
      'REVISION_REQUIRED',
      'REVIEW_REQUIRED',
      'PENDING',
      'AWAITING_DEFENSE_QUALIFICATION',
      'PASS_WITH_MINOR_REVISIONS',
      'PASS_WITH_MAJOR_REVISIONS',
      'RESCHEDULED',
      'EXPIRED',
    ].includes(normalized)
  ) {
    badgeClass =
      'bg-amber-50 dark:bg-amber-500/12 text-amber-700 dark:text-amber-300 ring-amber-600/25 dark:ring-amber-400/25';
    dotClass = 'bg-amber-500';
  } else if (
    [
      'DEFENSE_SCHEDULED',
      'SCHEDULED',
      'ADVISOR_ASSIGNED',
      'IN_PROGRESS',
      'SUBMITTED',
      'PROPOSAL_SUBMITTED',
    ].includes(normalized)
  ) {
    badgeClass =
      'bg-[#e8f4fc] dark:bg-[#229ae6]/16 text-[#0b639c] dark:text-[#7cc4f8] ring-[#229ae6]/25 dark:ring-[#29a8f0]/35';
    dotClass = 'bg-[#229ae6]';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ring-1 ring-inset whitespace-nowrap ${badgeClass}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
      <span>{display}</span>
    </span>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
  eyebrow,
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
      <div className="min-w-0">
        {eyebrow && (
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#229ae6] dark:text-[#38bdf8] mb-0.5">
            {eyebrow}
          </div>
        )}
        <h1 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-[#0b639c] dark:text-[#7cc4f8] text-balance">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-3xl leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2.5">{action}</div>}
    </div>
  );
}

export function SummaryMetricStrip({ items }) {
  const colsClass =
    items.length === 4
      ? 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4'
      : items.length === 2
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 md:grid-cols-3';

  return (
    <div className={`card-surface surface-3d grid ${colsClass} divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-800/80 overflow-hidden`}>
      {items.map((item) => {
        const Icon = item.icon;
        const valTone =
          item.tone === 'positive'
            ? 'text-emerald-600 dark:text-emerald-400'
            : item.tone === 'warning'
            ? 'text-amber-600 dark:text-amber-400'
            : item.tone === 'danger'
            ? 'text-rose-600 dark:text-rose-400'
            : item.tone === 'accent'
            ? 'text-[#1a7cf2] dark:text-blue-400'
            : 'text-slate-800 dark:text-white';

        const content = (
          <div className="flex items-center gap-4 px-6 py-5">
            <span
              className="w-14 h-14 rounded-full bg-gradient-to-b from-white to-[#edf0f5] dark:from-slate-800 dark:to-slate-900 ring-1 ring-slate-200/70 dark:ring-slate-700/70 shadow-[0_6px_14px_rgba(15,23,42,0.06)] text-slate-500 dark:text-slate-300 flex items-center justify-center shrink-0"
              aria-hidden="true"
            >
              <Icon className="w-6 h-6 stroke-[1.75]" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {item.label}
              </div>
              <div className="mt-1 flex items-baseline gap-2 flex-wrap">
                <span className={`font-display text-3xl sm:text-[34px] font-bold tracking-tight font-mono-tabular leading-none ${valTone}`}>
                  {typeof item.value === 'number' ? <AnimatedCounter value={item.value} /> : item.value}
                </span>
                {item.suffix && (
                  <span className="text-xs font-normal text-slate-400 dark:text-slate-500">
                    {item.suffix}
                  </span>
                )}
              </div>
            </div>
          </div>
        );

        if (item.onClick) {
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`text-left transition-colors hover:bg-slate-50/80 dark:hover:bg-slate-800/40 ${
                item.active ? 'bg-blue-50/60 dark:bg-blue-950/25' : ''
              }`}
            >
              {content}
            </button>
          );
        }

        return <div key={item.label}>{content}</div>;
      })}
    </div>
  );
}

export function AvatarStack({
  names,
  maxVisible = 4,
  tone = 'blue',
}) {
  if (names.length === 0) return null;
  const visible = names.slice(0, maxVisible);
  const extra = names.length - visible.length;

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center -space-x-2">
        {visible.map((name, idx) => (
          <span
            key={`${name}-${idx}`}
            className="rounded-full ring-2 ring-white dark:ring-[#111827]"
            title={name}
          >
            <UserAvatar name={name} size="sm" tone={tone} />
          </span>
        ))}
      </div>
      {extra > 0 ? (
        <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
          +{extra} More
        </span>
      ) : (
        <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
          {names.length} Member{names.length === 1 ? '' : 's'}
        </span>
      )}
    </div>
  );
}

export function DashboardEntityCard({
  title,
  subtitle,
  meta,
  avatarName,
  avatarSrc = null,
  icon: Icon,
  avatarTone = 'blue',
  badge,
  leftStat,
  rightStat,
  members = [],
  actionLabel = 'View Details',
  onAction,
  actionTo,
  children,
}) {
  const statColor = (t) => {
    if (t === 'blue') return 'text-[#1a7cf2] dark:text-blue-400';
    if (t === 'emerald') return 'text-emerald-600 dark:text-emerald-400';
    if (t === 'amber') return 'text-amber-600 dark:text-amber-400';
    if (t === 'rose') return 'text-rose-500 dark:text-rose-400';
    return 'text-slate-600 dark:text-slate-300';
  };

  return (
    <Spatial3DCard tiltMax={3.4} glare className="group h-full">
      <div className="card-surface surface-3d h-full flex flex-col justify-between overflow-hidden">
        <div className="p-6 space-y-5 flex-1">
          <div className="flex items-start gap-4">
            {avatarName ? (
              <UserAvatar name={avatarName} src={avatarSrc} size="lg" tone={avatarTone} />
            ) : Icon ? (
              <span
                className="w-14 h-14 rounded-full bg-gradient-to-b from-white to-[#eaf2fa] dark:from-[#173355] dark:to-[#0e1f34] ring-1 ring-[#c8dcf0] dark:ring-sky-900/60 shadow-[0_6px_14px_rgba(31,78,120,0.08)] text-[#1f4e78] dark:text-[#38bdf8] flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Icon className="w-6 h-6" />
              </span>
            ) : null}

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm sm:text-[15px] font-bold text-[#0f172a] dark:text-white leading-snug line-clamp-2">
                  {title}
                </h3>
                {badge && <div className="shrink-0">{badge}</div>}
              </div>
              {subtitle && (
                <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">
                  {subtitle}
                </div>
              )}
              {meta && (
                <div className="mt-1.5 text-xs font-medium font-mono-tabular text-slate-600 dark:text-slate-300">
                  {meta}
                </div>
              )}
            </div>
          </div>

          {children && <div className="text-xs text-slate-600 dark:text-slate-300">{children}</div>}

          {(leftStat || rightStat) && (
            <div className="flex items-center justify-between gap-3 text-xs font-medium pt-1">
              {leftStat ? (
                <span className={statColor(leftStat.tone)}>{leftStat.label}</span>
              ) : (
                <span />
              )}
              {rightStat && <span className={statColor(rightStat.tone)}>{rightStat.label}</span>}
            </div>
          )}

          {members.length > 0 && <AvatarStack names={members} />}
        </div>

        {(onAction || actionTo) && (
          <div className="border-t border-slate-100 dark:border-slate-800/80">
            {actionTo ? (
              <Link
                to={actionTo}
                className="block w-full py-3.5 text-center text-xs font-semibold text-[#425c75] dark:text-slate-400 hover:text-[#0b639c] dark:hover:text-[#38bdf8] hover:bg-[#f0f7fd] dark:hover:bg-[#132945]/80 transition-colors"
              >
                {actionLabel}
              </Link>
            ) : (
              <button
                type="button"
                onClick={onAction}
                className="block w-full py-3.5 text-center text-xs font-semibold text-[#425c75] dark:text-slate-400 hover:text-[#0b639c] dark:hover:text-[#38bdf8] hover:bg-[#f0f7fd] dark:hover:bg-[#132945]/80 transition-colors"
              >
                {actionLabel}
              </button>
            )}
          </div>
        )}
      </div>
    </Spatial3DCard>
  );
}

export function StatMetric({
  label,
  value,
  note,
  tone = 'default',
  icon: Icon,
}) {
  const toneConfig = {
    positive: {
      value: 'text-emerald-700 dark:text-emerald-400',
      iconBg:
        'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 ring-emerald-200/70 dark:ring-emerald-800/50',
      bar: 'bg-emerald-500',
    },
    warning: {
      value: 'text-amber-700 dark:text-amber-400',
      iconBg:
        'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 ring-amber-200/70 dark:ring-amber-800/50',
      bar: 'bg-amber-500',
    },
    danger: {
      value: 'text-rose-700 dark:text-rose-400',
      iconBg:
        'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 ring-rose-200/70 dark:ring-rose-800/50',
      bar: 'bg-rose-500',
    },
    accent: {
      value: 'text-[#0b639c] dark:text-[#38bdf8]',
      iconBg:
        'bg-sky-50 dark:bg-sky-950/60 text-[#0b639c] dark:text-sky-300 ring-sky-200/70 dark:ring-sky-800/50',
      bar: 'bg-[#229ae6]',
    },
    default: {
      value: 'text-[#0a2540] dark:text-white',
      iconBg:
        'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 ring-slate-200/70 dark:ring-slate-700',
      bar: 'bg-slate-400 dark:bg-slate-600',
    },
  }[tone];

  const strVal = String(value);
  const isLongText = typeof value === 'string' && strVal.length > 9 && !/^\d/.test(strVal);

  return (
    <div className="card-surface surface-3d p-5 relative overflow-hidden">
      <div className={`absolute inset-x-0 top-0 h-[3px] ${toneConfig.bar} opacity-80`} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{label}</div>
          <div
            className={`mt-2 font-bold tracking-tight ${toneConfig.value} ${
              isLongText ? 'text-lg sm:text-xl leading-snug' : 'text-2xl sm:text-[26px] font-mono-tabular'
            }`}
          >
            {value}
          </div>
        </div>
        {Icon && (
          <span
            className={`inline-flex items-center justify-center w-9 h-9 rounded-lg ring-1 shrink-0 ${toneConfig.iconBg}`}
            aria-hidden="true"
          >
            <Icon className="w-4 h-4" />
          </span>
        )}
      </div>
      {note && <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 truncate">{note}</div>}
    </div>
  );
}

export function ProgressBar({
  value,
  tone = 'blue',
  size = 'md',
}) {
  const clamped = Math.min(100, Math.max(0, value));
  const fillClass =
    tone === 'emerald'
      ? 'bg-emerald-600 dark:bg-emerald-500'
      : tone === 'amber'
      ? 'bg-amber-500'
      : 'bg-gradient-to-r from-[#1f4e78] via-[#229ae6] to-[#38bdf8]';
  const heightClass = size === 'sm' ? 'h-1.5' : 'h-2';

  return (
    <div
      className={`${heightClass} w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden ring-1 ring-inset ring-slate-200/70 dark:ring-slate-700/70`}
    >
      <motion.div
        initial={{ width: 0 }}
        animate={{ width: `${clamped}%` }}
        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        className={`h-full rounded-full ${fillClass}`}
      />
    </div>
  );
}

export function AlertBanner({
  kind = 'info',
  message,
  onDismiss,
}) {
  const styles =
    kind === 'success'
      ? 'bg-emerald-50/90 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-200'
      : kind === 'warning'
      ? 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200'
      : kind === 'error'
      ? 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-900 dark:text-rose-200'
      : 'bg-[#eef6fc] dark:bg-[#0e2640]/70 border-[#b9dcf5] dark:border-[#229ae6]/40 text-[#0f2537] dark:text-sky-100';

  const iconColor =
    kind === 'success'
      ? 'text-emerald-600 dark:text-emerald-400'
      : kind === 'warning'
      ? 'text-amber-600 dark:text-amber-400'
      : kind === 'error'
      ? 'text-rose-600 dark:text-rose-400'
      : 'text-[#0b639c] dark:text-[#38bdf8]';

  const Icon =
    kind === 'success'
      ? CheckCircle2
      : kind === 'error'
      ? XCircle
      : kind === 'warning'
      ? AlertCircle
      : Info;

  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      role={kind === 'error' ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-3 px-4 py-3 text-sm border rounded-xl shadow-xs ${styles}`}
    >
      <div className="flex items-start gap-2.5">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
        <span className="leading-relaxed">{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="text-current opacity-60 hover:opacity-100 p-1 -mr-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </motion.div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}) {
  return (
    <div className="card-surface px-6 py-12 text-center">
      <EmptyState3DVisual />
      <h3 className="text-base font-bold text-[#0f172a] dark:text-white">{title}</h3>
      <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function LoadingRows({ rows = 4 }) {
  return (
    <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-5 py-4 flex items-center justify-between gap-4">
          <div className="space-y-2.5 flex-1">
            <div className="h-3.5 rounded-md w-1/3 skeleton-shimmer" />
            <div className="h-2.5 rounded-md w-1/2 skeleton-shimmer" />
          </div>
          <div className="h-6 rounded-full w-24 shrink-0 skeleton-shimmer" />
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  title,
  subtitle,
  onClose,
  children,
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="bg-white dark:bg-[#0d1321] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-xl max-h-[90vh] overflow-y-auto"
          >
            <div className="sticky top-0 z-10 bg-white/95 dark:bg-[#0d1321]/95 backdrop-blur-md flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 id="modal-title" className="text-lg font-bold text-[#0a2540] dark:text-white">
                  {title}
                </h2>
                {subtitle && (
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {subtitle}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label={`Close ${title} dialog`}
                className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDate(iso) {
  if (!iso) return '—';
  return iso.slice(0, 10);
}

export function formatProjectStatus(status) {
  return (PROJECT_STATUS_LABELS)[status] ?? status;
}
