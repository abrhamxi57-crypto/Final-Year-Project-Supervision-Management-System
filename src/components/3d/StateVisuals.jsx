import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export function EmptyState3DVisual() {
  return (
    <div className="relative w-16 h-16 mx-auto mb-4 flex items-center justify-center" aria-hidden="true">
      <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#229ae6]/22 via-[#1f4e78]/18 to-[#38bdf8]/20 blur-md" />
      <svg viewBox="0 0 64 64" fill="none" className="relative w-14 h-14">
        <path
          d="M32 8L54 20.5V43.5L32 56L10 43.5V20.5L32 8Z"
          className="fill-white/95 dark:fill-[#132945]/95 stroke-[#229ae6]/70"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M32 8V32M32 32L54 20.5M32 32L10 20.5M32 32V56"
          className="stroke-[#1f4e78]/60 dark:stroke-[#38bdf8]/75"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="32" cy="32" r="3.5" className="fill-[#229ae6]" />
      </svg>
    </div>
  );
}

export function ErrorStateCard({
  title = 'Something went wrong',
  message,
  onRetry,
}) {
  return (
    <div className="card-surface p-8 text-center space-y-3">
      <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-rose-500/15 blur-md" aria-hidden="true" />
        <span className="relative w-12 h-12 rounded-2xl bg-rose-500/12 border border-rose-500/30 text-rose-500 flex items-center justify-center shadow-sm">
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </span>
      </div>
      <h3 className="text-base font-bold text-[#0f172a] dark:text-white">{title}</h3>
      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
        {message}
      </p>
      {onRetry && (
        <div className="pt-2">
          <button type="button" onClick={onRetry} className="btn-secondary text-xs">
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Try Again</span>
          </button>
        </div>
      )}
    </div>
  );
}

export function BrandedLoader({ label = 'Loading DBU ProjectFlow...' }) {
  return (
    <div className="card-surface p-8 space-y-5">
      <div className="flex items-center gap-3.5">
        <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-[#229ae6] to-[#1f4e78] flex items-center justify-center shadow-[0_6px_20px_rgba(34,154,230,0.35)]">
          <span className="w-4 h-4 rounded-sm border-2 border-white/90 animate-spin" />
        </div>
        <div>
          <div className="text-sm font-bold text-[#0f172a] dark:text-white">{label}</div>
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Synchronizing workspace data...
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="h-3 rounded-md w-2/3 skeleton-shimmer" />
        <div className="h-3 rounded-md w-full skeleton-shimmer" />
        <div className="h-3 rounded-md w-4/5 skeleton-shimmer" />
      </div>
    </div>
  );
}
