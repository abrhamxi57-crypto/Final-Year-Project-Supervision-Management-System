import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft, ShieldCheck, Users } from 'lucide-react';
import { BrandMark } from '../ui';
import {
  CursorSpotlight,
  LiveClockChip,
  ThemeToggle,
} from '../motion/Primitives';
import { PhotoFrame } from '../motion/Scene3D';
import { AcademicNetworkMap } from '../shared/UnifiedDashboardShell';
import { DBU_MEDIA } from '../../constants/media';

export function AuthSplitShell({
  children,
  headerAction = { to: '/register', label: 'Create Account' },
  visualBadge = 'Debre Berhan University · School of Computing',
  visualTitle = 'Unified Final-Year Project Supervision & Defense Workspace',
}) {
  return (
    <div className="portal-theme relative min-h-screen overflow-x-clip bg-[var(--surface-outer)] text-[var(--text-ink)] flex flex-col p-2 sm:p-4 lg:p-6">
      <CursorSpotlight />

      {/* Organic Backdrop Shapes + Peeking Warm Gold Circle (matches PortalLayout) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden z-0">
        <div className="absolute -top-20 -left-16 w-64 h-64 sm:w-80 sm:h-80 rounded-full bg-[#d49e2a] opacity-90 dark:opacity-55" />
        <div className="absolute -bottom-32 -right-24 w-[480px] h-[480px] rounded-full bg-[#c6d9dc]/80 dark:bg-[#1a2f32]/65" />
        <div className="hidden lg:block absolute top-1/3 -right-12 w-56 h-56 rounded-full bg-[#e4efef]/70 dark:bg-[#1c3235]/50" />
      </div>

      {/* Main Floating Rounded Auth Shell */}
      <div className="relative z-10 max-w-[1280px] w-full mx-auto flex-1 rounded-[24px] lg:rounded-[30px] bg-[var(--surface-canvas)] border border-white/55 dark:border-white/10 shadow-[0_28px_72px_-20px_rgba(24,44,44,0.28)] dark:shadow-[0_28px_72px_-20px_rgba(0,0,0,0.72)] flex flex-col overflow-hidden">
        {/* Clean Minimal Workspace Header */}
        <header className="px-5 sm:px-8 h-[68px] flex items-center justify-between gap-4 border-b border-[var(--border-hairline)]">
          <Link to="/" className="inline-flex items-center gap-2.5 group min-w-0">
            <BrandMark size="sm" />
            <span className="font-display text-xs sm:text-sm font-bold uppercase tracking-[0.08em] text-[var(--text-ink)] truncate">
              DBU ProjectFlow
            </span>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <LiveClockChip className="hidden md:inline-flex py-1.5 px-3" />
            {headerAction && (
              <Link
                to={headerAction.to}
                className="inline-flex items-center justify-center rounded-full bg-[#3f5a5a] hover:bg-[#324a4a] dark:bg-[#d49e2a] dark:hover:bg-[#bc891e] px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-white dark:text-[#152426] transition-colors"
              >
                {headerAction.label}
              </Link>
            )}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] hover:border-[#d49e2a] px-3.5 py-2 text-[10px] font-bold uppercase tracking-wider text-[var(--text-ink)] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#d49e2a]" aria-hidden="true" />
              <span className="hidden sm:inline">Overview</span>
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Split Form + Slate-Teal/Gold Visual Panel */}
        <main className="flex-1 flex items-center justify-center p-5 sm:p-8 lg:p-10">
          <div className="w-full max-w-[1040px] grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-8 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 flex items-center justify-center"
            >
              <div className="w-full max-w-[460px] space-y-5">
                {children}
              </div>
            </motion.div>

            {/* Right Slate-Teal Panel matching DashboardInsightPanel & Sidebar */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="hidden lg:flex lg:col-span-6 rounded-[24px] overflow-hidden bg-[var(--sidebar-bg)] text-white shadow-[var(--shadow-floating)] flex-col justify-between"
            >
              {/* Top Campus Visual with Soft Slate-Teal Overlay */}
              <div className="relative flex-1 min-h-[260px] p-6 flex flex-col justify-between overflow-hidden">
                <PhotoFrame
                  src={DBU_MEDIA.campusBuilding.src}
                  alt={DBU_MEDIA.campusBuilding.alt}
                  priority
                  className="absolute inset-0 w-full h-full opacity-35"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#324a4a]/65 via-[#3f5a5a]/70 to-[#3f5a5a]" />

                <div className="relative z-10 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#324a4a]/80 border border-white/15 px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#f0c75e]">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#d49e2a]" aria-hidden="true" />
                    <span>{visualBadge}</span>
                  </span>
                </div>

                <div className="relative z-10 pt-8 space-y-3">
                  <h2 className="font-display text-2xl font-bold leading-snug tracking-tight text-white">
                    {visualTitle}
                  </h2>
                  <p className="text-xs text-white/75 leading-relaxed max-w-md">
                    Coordinating undergraduate project teams, faculty advisors, department coordinators, and panel examiners across all five School of Computing departments.
                  </p>
                </div>
              </div>

              {/* Dotted Golden Academic Route Graphic */}
              <div className="px-6 pb-4">
                <AcademicNetworkMap fromLabel="PROP" toLabel="DEFENSE" />
              </div>

              {/* Recessed Darker Teal Footer Strip */}
              <div className="bg-[var(--sidebar-deep)] px-6 py-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3 flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#d49e2a] text-white flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-white truncate">
                      3–4 Members
                    </div>
                    <div className="text-[10.5px] text-white/65 truncate">
                      Teams &amp; Proposals
                    </div>
                  </div>
                </div>

                <div className="rounded-2xl bg-white/[0.06] border border-white/10 p-3 flex items-center gap-3">
                  <span className="w-9 h-9 rounded-full bg-[#d49e2a] text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-white truncate">
                      BR-06 Policy
                    </div>
                    <div className="text-[10.5px] text-white/65 truncate">
                      Anonymous Panels
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </main>
      </div>
    </div>
  );
}
