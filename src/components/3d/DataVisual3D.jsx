import React, { useId } from 'react';
import { motion } from 'motion/react';

export function ProgressRing3D({
  value,
  label,
  sublabel,
  size = 112,
  strokeWidth = 9,
}) {
  const gradId = useId().replace(/:/g, '');
  const clamped = Math.min(100, Math.max(0, Math.round(value)));
  const r = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex items-center gap-4">
      <div
        className="relative flex items-center justify-center shrink-0"
        style={{ width: size, height: size }}
      >
        {/* Subtle depth halo */}
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-full bg-[#229ae6]/14 dark:bg-[#29a8f0]/18 blur-md"
        />

        <svg width={size} height={size} className="-rotate-90 relative">
          <defs>
            <linearGradient id={`ring-${gradId}`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1f4e78" />
              <stop offset="55%" stopColor="#229ae6" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
          </defs>

          {/* Recessed 3D track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200/80 dark:text-slate-800"
          />

          {/* Glowing progress arc */}
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#ring-${gradId})`}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>

        {/* Glass center readout */}
        <div className="absolute inset-4 rounded-full bg-white/85 dark:bg-[#0d1321]/90 border border-slate-200/70 dark:border-slate-800 shadow-inner flex flex-col items-center justify-center">
          <span className="font-mono-tabular text-lg sm:text-xl font-bold tracking-tight text-[#0f172a] dark:text-white">
            {clamped}%
          </span>
        </div>
      </div>

      <div className="min-w-0">
        <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {label}
        </div>
        {sublabel && (
          <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {sublabel}
          </div>
        )}
      </div>
    </div>
  );
}
