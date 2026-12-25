import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeftRight,
  Calendar,
  Search,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import { UserAvatar } from '../ui';

/**
 * Shared dotted academic/campus network SVG with curved golden route arcs.
 * Used both in the bottom of the slate-teal sidebar and inside the right insight card.
 */
export function AcademicNetworkMap({
  fromLabel = 'PROPOSAL',
  toLabel = 'DEFENSE',
  compact = false,
  className = '',
}) {
  const dotRows = compact ? 7 : 10;
  const dotCols = compact ? 15 : 22;

  // Pseudo-continental/campus cluster mask so the dot matrix reads cleanly like the reference graphic
  const isLit = (r, c) => {
    const nx = c / dotCols;
    const ny = r / dotRows;
    const leftCluster = Math.hypot((nx - 0.24) * 1.4, (ny - 0.48) * 1.3) < 0.33;
    const midCluster = Math.hypot((nx - 0.56) * 1.6, (ny - 0.38) * 1.4) < 0.26;
    const rightCluster = Math.hypot((nx - 0.78) * 1.5, (ny - 0.58) * 1.25) < 0.31;
    const bridge = ny > 0.42 && ny < 0.62 && nx > 0.35 && nx < 0.68 && (r + c) % 2 === 0;
    return leftCluster || midCluster || rightCluster || bridge;
  };

  return (
    <svg
      viewBox={compact ? '0 0 220 96' : '0 0 320 156'}
      className={`w-full h-auto select-none ${className}`}
      aria-hidden="true"
    >
      {/* Subtle dotted ecosystem matrix */}
      {Array.from({ length: dotRows }).map((_, r) =>
        Array.from({ length: dotCols }).map((__, c) => {
          if (!isLit(r, c)) return null;
          const x = (compact ? 12 : 16) + c * (compact ? 13.5 : 13.5);
          const y = (compact ? 10 : 14) + r * (compact ? 11.5 : 12.5);
          return (
            <circle
              key={`${r}-${c}`}
              cx={x}
              cy={y}
              r={compact ? 1.5 : 1.9}
              fill="rgba(186, 224, 255, 0.25)"
            />
          );
        })
      )}

      {/* Golden curved arc routes */}
      {compact ? (
        <>
          <path
            d="M 42 52 Q 108 8 176 58"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="1.5"
            strokeDasharray="3 3"
            opacity="0.9"
          />
          <path
            d="M 56 72 Q 124 38 188 42"
            fill="none"
            stroke="#ea5853"
            strokeWidth="1.2"
            strokeDasharray="2 3"
            opacity="0.72"
          />
          <circle cx="42" cy="52" r="3.2" fill="#38bdf8" />
          <circle cx="176" cy="58" r="3.2" fill="#ea5853" />
          <circle cx="109" cy="30" r="2.2" fill="#ffffff" />
          <circle cx="188" cy="42" r="2.5" fill="#38bdf8" opacity="0.85" />
        </>
      ) : (
        <>
          <path
            d="M 58 84 Q 160 12 262 94"
            fill="none"
            stroke="#38bdf8"
            strokeWidth="2.2"
            strokeDasharray="4 4"
          />
          <path
            d="M 102 108 Q 178 58 262 94"
            fill="none"
            stroke="rgba(234, 88, 83, 0.58)"
            strokeWidth="1.4"
            strokeDasharray="3 4"
          />
          <circle cx="58" cy="84" r="10" fill="rgba(56, 189, 248, 0.22)" />
          <circle cx="58" cy="84" r="4.5" fill="#38bdf8" />
          <circle cx="262" cy="94" r="10" fill="rgba(234, 88, 83, 0.24)" />
          <circle cx="262" cy="94" r="4.5" fill="#ea5853" />
          <circle cx="160" cy="48" r="4" fill="#ffffff" />
          <text
            x="58"
            y="108"
            textAnchor="middle"
            fill="rgba(255,255,255,0.88)"
            fontSize="9"
            fontWeight="600"
            letterSpacing="0.06em"
          >
            {fromLabel}
          </text>
          <text
            x="262"
            y="118"
            textAnchor="middle"
            fill="rgba(255,255,255,0.88)"
            fontSize="9"
            fontWeight="600"
            letterSpacing="0.06em"
          >
            {toLabel}
          </text>
        </>
      )}
    </svg>
  );
}

/**
 * Pure-white 2-row pill control bar matching the reference image header panel.
 */
export function DashboardControlBar({
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search projects, teams, or milestones...',
  onSwapOrReset,
  contextLabel = 'School of Computing',
  dateLabel,
  countLabel,
  modeTabs = [],
  activeMode,
  onModeChange,
  secondaryPillLabel,
  secondaryPillTo,
  ctaLabel,
  ctaTo,
  onCtaClick,
}) {
  const termLabel = dateLabel || `${new Date().getFullYear()} TERM`;

  return (
    <div className="bg-[var(--surface-elevated)] rounded-[22px] p-4 sm:p-5 border border-[var(--border-hairline)] shadow-[var(--shadow-card)] space-y-3.5">
      {/* Row 1: Search route pill + reset circle + date pill + count pill */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
        <div className="lg:col-span-6 flex items-center gap-2 rounded-full bg-[var(--surface-muted)] pl-4 pr-2 py-2 min-w-0">
          <Search className="w-4 h-4 text-[#11173b] dark:text-[#38bdf8] shrink-0" aria-hidden="true" />
          <input
            type="search"
            value={searchValue}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="flex-1 min-w-0 bg-transparent! border-0! shadow-none! px-1 py-0.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-ink)] placeholder:text-[var(--text-secondary)] placeholder:normal-case placeholder:font-normal focus:outline-hidden"
          />
          <button
            type="button"
            onClick={onSwapOrReset}
            title="Clear filter / refresh view"
            aria-label="Clear filter"
            className="w-8 h-8 rounded-full bg-[#11173b] hover:bg-[#192254] dark:bg-[#38bdf8] dark:hover:bg-[#7dd3fc] text-white dark:text-[#080d28] flex items-center justify-center shrink-0 transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <span className="hidden sm:inline-block pr-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] whitespace-nowrap">
            {contextLabel}
          </span>
        </div>

        <div className="lg:col-span-3 flex items-center gap-2.5 rounded-full bg-[var(--surface-muted)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-ink)]">
          <Calendar className="w-4 h-4 text-[#11173b] dark:text-[#38bdf8] shrink-0" aria-hidden="true" />
          <span className="truncate">{termLabel}</span>
        </div>

        <div className="lg:col-span-3 flex items-center gap-2.5 rounded-full bg-[var(--surface-muted)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-ink)]">
          <Users className="w-4 h-4 text-[#11173b] dark:text-[#38bdf8] shrink-0" aria-hidden="true" />
          <span className="truncate">{countLabel}</span>
        </div>
      </div>

      {/* Row 2: Segmented midnight-navy pills + secondary pill + coral primary CTA pill */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-full bg-[var(--surface-muted)] p-1">
          {modeTabs.map((tab) => {
            const active = activeMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onModeChange?.(tab.id)}
                className={`px-4 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all ${
                  active
                    ? 'bg-[#11173b] text-white shadow-xs dark:bg-[#38bdf8] dark:text-[#080d28]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 ml-auto">
          {secondaryPillLabel && secondaryPillTo && (
            <Link
              to={secondaryPillTo}
              className="inline-flex items-center gap-2 rounded-full bg-[var(--surface-muted)] hover:bg-[#d6e2f2] dark:hover:bg-[#1f2b63] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-ink)] transition-colors"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#11173b] dark:text-[#38bdf8]" aria-hidden="true" />
              <span>{secondaryPillLabel}</span>
            </Link>
          )}

          {ctaLabel && ctaTo && (
            <Link to={ctaTo} className="btn-gold-pill px-6 py-2.5 text-[11px]">
              {ctaLabel}
            </Link>
          )}

          {ctaLabel && !ctaTo && onCtaClick && (
            <button type="button" onClick={onCtaClick} className="btn-gold-pill px-6 py-2.5 text-[11px]">
              {ctaLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Section label header row matching "RESULT (25)   [FILTER]  [SORT]" in reference image.
 */
export function DashboardSectionHeader({
  title,
  count,
  rightActions,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-display text-sm sm:text-[15px] font-bold uppercase tracking-[0.06em] text-[var(--text-ink)]">
        {title}
        {typeof count === 'number' && (
          <span className="ml-1.5 font-mono-tabular text-[var(--text-secondary)]">
            ({count})
          </span>
        )}
      </h2>
      {rightActions && <div className="flex flex-wrap items-center gap-2">{rightActions}</div>}
    </div>
  );
}

/**
 * Signature white ticket-style horizontal card with side notches and dashed divider.
 * Consumes real project / meeting / proposal / defense / evaluation fields.
 */
export function DashboardTicketCard({
  avatarName,
  avatarSrc = null,
  icon: Icon,
  badgeText,
  leftCode,
  leftSub,
  middleTop,
  middleMain,
  middleSub,
  rightCode,
  rightSub,
  highlightValue,
  highlightTone = 'default',
  actionLabel = 'VIEW DETAILS',
  actionTo,
  onAction,
  footerLeft,
  footerRight,
  members = [],
}) {
  const toneClass =
    highlightTone === 'positive'
      ? 'text-emerald-600 dark:text-emerald-400'
      : highlightTone === 'danger'
      ? 'text-rose-600 dark:text-rose-400'
      : highlightTone === 'warning'
      ? 'text-[#0b639c] dark:text-[#38bdf8]'
      : 'text-[var(--text-ink)]';

  return (
    <div className="ticket-card-row px-5 sm:px-7 py-4">
      <div className="flex flex-col md:flex-row md:items-center gap-4">
        {/* Left emblem / logo slot */}
        <div className="flex items-center gap-3.5 md:w-[175px] shrink-0">
          {avatarName ? (
            <UserAvatar name={avatarName} src={avatarSrc} size="lg" tone="blue" />
          ) : Icon ? (
            <span className="w-11 h-11 rounded-full bg-[var(--surface-muted)] ring-1 ring-[var(--border-hairline)] text-[#11173b] dark:text-[#38bdf8] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" aria-hidden="true" />
            </span>
          ) : null}
          <div className="min-w-0">
            <div className="text-xs font-bold uppercase tracking-wide text-[var(--text-ink)] truncate">
              {badgeText || leftCode}
            </div>
            {leftSub && (
              <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                {leftSub}
              </div>
            )}
          </div>
        </div>

        {/* Center journey readout: FROM → DURATION / STAGE → TO */}
        <div className="flex-1 min-w-0 grid grid-cols-3 items-center gap-2 sm:gap-4">
          <div className="min-w-0">
            <div className="font-display text-base sm:text-lg font-bold text-[var(--text-ink)] leading-tight truncate">
              {leftCode}
            </div>
            {leftSub && (
              <div className="text-[11px] font-mono-tabular text-[var(--text-secondary)] truncate mt-0.5">
                {footerLeft || leftSub}
              </div>
            )}
          </div>

          <div className="text-center min-w-0">
            {middleTop && (
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-secondary)] truncate">
                {middleTop}
              </div>
            )}
            <div className="text-xs font-bold text-[#ea5853] dark:text-[#38bdf8] truncate mt-0.5">
              {middleMain}
            </div>
            {middleSub && (
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-secondary)] truncate mt-0.5">
                {middleSub}
              </div>
            )}
          </div>

          <div className="text-right md:text-left min-w-0">
            <div className="font-display text-base sm:text-lg font-bold text-[var(--text-ink)] leading-tight truncate">
              {rightCode}
            </div>
            {rightSub && (
              <div className="text-[11px] text-[var(--text-secondary)] truncate mt-0.5">
                {rightSub}
              </div>
            )}
          </div>
        </div>

        {/* Right figure + gold pill CTA */}
        <div className="flex md:flex-col items-center md:items-end justify-between gap-2 shrink-0 md:min-w-[116px]">
          <div className={`font-display text-base sm:text-lg font-bold font-mono-tabular ${toneClass}`}>
            {highlightValue}
          </div>
          {actionTo ? (
            <Link to={actionTo} className="btn-gold-pill px-4 py-2 text-[10px]">
              {actionLabel}
            </Link>
          ) : onAction ? (
            <button type="button" onClick={onAction} className="btn-gold-pill px-4 py-2 text-[10px]">
              {actionLabel}
            </button>
          ) : null}
        </div>
      </div>

      {/* Subtle dashed ticket bottom strip when footer metadata or team avatars exist */}
      {(members.length > 0 || footerRight) && (
        <div className="mt-3 pt-2.5 border-t border-dashed border-[var(--border-strong)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-secondary)]">
          <div className="flex items-center gap-2 min-w-0">
            {members.length > 0 && (
              <div className="flex items-center -space-x-1.5">
                {members.slice(0, 4).map((m, idx) => (
                  <span key={`${m}-${idx}`} className="rounded-full ring-2 ring-[var(--surface-elevated)]" title={m}>
                    <UserAvatar name={m} size="sm" tone="emerald" />
                  </span>
                ))}
                {members.length > 4 && (
                  <span className="ml-2 text-[10px] font-bold text-[#ea5853] dark:text-[#38bdf8]">
                    +{members.length - 4}
                  </span>
                )}
              </div>
            )}
            <span className="truncate">{members.length > 0 ? `${members.length} team member${members.length === 1 ? '' : 's'}` : ''}</span>
          </div>
          {footerRight && <span className="font-medium truncate">{footerRight}</span>}
        </div>
      )}
    </div>
  );
}

/**
 * Tall dark slate-teal right insight panel matching the reference image right column.
 */
export function DashboardInsightPanel({
  fromTopLabel = 'FROM',
  fromCode = 'PROP',
  middleStatus = 'IN PROGRESS',
  toTopLabel = 'TO',
  toCode = 'DEFENSE',
  filterPills = [],
  activePill,
  onPillChange,
  gaugeLabel = 'COMPLETION',
  gaugeValue = 0,
  gaugeMinLabel = '0%',
  gaugeMaxLabel = '100%',
  onGaugeChange,
  footerNote,
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(gaugeValue)));

  return (
    <div className="rounded-[22px] overflow-hidden bg-[var(--sidebar-bg)] text-white shadow-[var(--shadow-floating)] flex flex-col justify-between h-full">
      {/* Top Route Header + Dotted Ecosystem Map */}
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-white/60">
              {fromTopLabel}
            </div>
            <div className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
              {fromCode}
            </div>
          </div>

          <div className="pt-4 text-[10px] font-semibold uppercase tracking-widest text-[#38bdf8] text-center whitespace-nowrap">
            {middleStatus}
          </div>

          <div className="text-right">
            <div className="text-[10px] font-semibold uppercase tracking-widest text-white/60">
              {toTopLabel}
            </div>
            <div className="font-display text-2xl font-bold tracking-tight text-white mt-0.5">
              {toCode}
            </div>
          </div>
        </div>

        <AcademicNetworkMap fromLabel={fromCode} toLabel={toCode} />
      </div>

      {/* Recessed Lower Controls Band */}
      <div className="bg-[var(--sidebar-deep)] p-6 space-y-5">
        {filterPills.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            {filterPills.map((pill) => {
              const active = activePill === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => onPillChange?.(pill.id)}
                  className={`px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-wider transition-all ${
                    active
                      ? 'bg-[#ea5853] text-white shadow-xs'
                      : 'text-white/75 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-white/70">
            <span>{gaugeLabel}</span>
            <span className="font-mono-tabular text-[#38bdf8]">{clamped}%</span>
          </div>

          {onGaugeChange ? (
            <input
              type="range"
              min={0}
              max={100}
              value={clamped}
              onChange={(e) => onGaugeChange(Number(e.target.value))}
              aria-label={gaugeLabel}
              className="portal-range w-full"
            />
          ) : (
            <div className="relative h-1.5 w-full rounded-full bg-white/20">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#38bdf8] to-[#ea5853] transition-all duration-500"
                style={{ width: `${clamped}%` }}
              />
              <span
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#38bdf8] ring-2 ring-white shadow-md transition-all duration-500"
                style={{ left: `${clamped}%` }}
                aria-hidden="true"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="px-3 py-1 rounded-full bg-[#ea5853] text-white text-[10px] font-bold font-mono-tabular">
              {gaugeMinLabel}
            </span>
            <span className="px-3 py-1 rounded-full bg-[#38bdf8] text-[#080d28] text-[10px] font-bold font-mono-tabular">
              {gaugeMaxLabel}
            </span>
          </div>
        </div>

        {footerNote && (
          <p className="text-[11px] text-white/65 leading-relaxed pt-1 border-t border-white/10">
            {footerNote}
          </p>
        )}
      </div>
    </div>
  );
}
