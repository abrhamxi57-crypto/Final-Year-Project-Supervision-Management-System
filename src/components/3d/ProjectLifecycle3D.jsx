import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  CheckCircle2,
  Code2,
  FileText,
  ShieldCheck,
  Users,
} from 'lucide-react';

const DEFAULT_STAGES = [
  { id: 'proposal', label: 'Proposal', caption: 'Team & title approval', icon: FileText },
  { id: 'supervision', label: 'Supervision', caption: 'Weekly advisor sessions', icon: Users },
  { id: 'development', label: 'Development', caption: 'Implementation & milestones', icon: Code2 },
  { id: 'submission', label: 'Submission', caption: 'Final report & originality', icon: BookOpen },
  { id: 'defense', label: 'Defense', caption: 'Panel evaluation & grading', icon: ShieldCheck },
];

export function ProjectLifecycle3D({
  activeIndex = 2,
  counts,
  title = 'Project Lifecycle Pipeline',
}) {
  const [selected, setSelected] = useState(activeIndex);

  const stages = DEFAULT_STAGES.map((stage, idx) => ({
    ...stage,
    count: counts?.[idx],
  }));

  const currentStage = stages[selected] ?? stages[0];

  return (
    <div className="card-surface p-5 sm:p-6 overflow-hidden relative">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0b639c] dark:text-[#38bdf8]">
            Connected Academic Flow
          </div>
          <h3 className="text-base sm:text-lg font-bold text-[#0f2537] dark:text-white tracking-tight">
            {title}
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#e8f4fc] dark:bg-[#132945] border border-[#b9dcf5] dark:border-[#29a8f0]/35 text-[11px] font-semibold text-[#0b639c] dark:text-[#38bdf8]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#ea580c] dark:bg-[#fb923c] animate-pulse" aria-hidden="true" />
          <span>{currentStage.label} Stage</span>
        </span>
      </div>

      {/* 3D Perspective Stage Nodes */}
      <div className="relative" style={{ perspective: 1100 }}>
        {/* Connecting luminescent track line behind nodes on desktop */}
        <div
          aria-hidden="true"
          className="hidden md:block absolute left-10 right-10 top-8 h-[2px] bg-gradient-to-r from-[#229ae6]/35 via-[#1f4e78]/50 to-[#38bdf8]/45"
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-3">
          {stages.map((stage, idx) => {
            const Icon = stage.icon;
            const isActive = selected === idx;
            const isCompleted = idx < activeIndex;
            const isCurrent = idx === activeIndex;

            return (
              <motion.button
                key={stage.id}
                type="button"
                onClick={() => setSelected(idx)}
                whileHover={{ y: -4, scale: 1.02 }}
                transition={{ duration: 0.18 }}
                className={`relative text-left rounded-xl p-3.5 border transition-all ${
                  isActive
                    ? 'bg-gradient-to-b from-[#e8f4fc]/95 to-white dark:from-[#173355] dark:to-[#0e1f34] border-[#229ae6]/55 dark:border-[#29a8f0]/60 shadow-[0_12px_28px_-8px_rgba(34,154,230,0.28)]'
                    : 'bg-[#f4f8fc]/90 dark:bg-[#0b192b]/90 border-[#d6e4f0] dark:border-sky-900/40 hover:border-[#229ae6]/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                      isActive || isCurrent
                        ? 'bg-gradient-to-br from-[#229ae6] to-[#1f4e78] text-white shadow-[0_6px_16px_rgba(34,154,230,0.38)]'
                        : isCompleted
                        ? 'bg-emerald-500/15 text-emerald-500 border border-emerald-500/30'
                        : 'bg-white dark:bg-[#111a2e] text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700/70'
                    }`}
                  >
                    {isCompleted && !isActive ? (
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>

                  {typeof stage.count === 'number' ? (
                    <span className="font-mono-tabular text-sm font-bold text-[#0f172a] dark:text-white">
                      {stage.count}
                    </span>
                  ) : (
                    <span className="font-mono-tabular text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                      0{idx + 1}
                    </span>
                  )}
                </div>

                <div className="mt-3 text-xs font-bold text-[#0f172a] dark:text-white">
                  {stage.label}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {stage.caption}
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
