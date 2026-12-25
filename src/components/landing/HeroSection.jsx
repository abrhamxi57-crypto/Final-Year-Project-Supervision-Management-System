import React, { useRef } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';
import { ArrowRight, CheckCircle2, FileText, ShieldCheck, Users } from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { MagneticButton } from '../motion/Primitives';
import { Link } from 'react-router-dom';

/**
 * Hero section inspired by the 3d.mp4 midnight-navy isometric showcase,
 * featuring scroll-linked 3D floating glass cards and DBU ProjectFlow copy.
 */
export function HeroSection({ metrics }) {
  const { user } = useAuth();
  const { introReady, scrollToElement } = useSmoothScroll();
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  // Scroll-linked 3D isometric glide (echoes 00:00 → 00:01 in 3d.mp4)
  const stageY = useTransform(scrollYProgress, [0, 1], [0, 96]);
  const stageRotateX = useTransform(scrollYProgress, [0, 1], [10, 22]);
  const stageRotateY = useTransform(scrollYProgress, [0, 1], [-18, -6]);
  const floatCardY = useTransform(scrollYProgress, [0, 1], [0, -48]);
  const shardRotate = useTransform(scrollYProgress, [0, 1], [-18, 28]);

  return (
    <section
      id="home"
      ref={sectionRef}
      className="relative isolate overflow-x-clip bg-[#eef3f8] dark:bg-[#080d28] text-[#0f2537] dark:text-white transition-colors duration-200"
    >
      {/* Ambient midnight glow halos */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 right-0 w-[680px] h-[560px] rounded-full bg-gradient-to-br from-[#229ae6]/25 via-[#6366f1]/22 to-[#f0635a]/16 dark:from-[#0ea5e9]/28 dark:via-[#4f46e5]/30 dark:to-[#ef4444]/18 blur-3xl z-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/4 w-[420px] h-[260px] rounded-full bg-[#38bdf8]/12 dark:bg-[#2563eb]/20 blur-3xl z-0"
      />

      <div className="relative z-10 max-w-[88rem] mx-auto px-5 sm:px-8 pt-14 pb-24 sm:pt-20 sm:pb-28 lg:pt-24 lg:pb-32 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center min-h-[78vh]">
        {/* Left Copy Column */}
        <div className="lg:col-span-6 space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.55, delay: 0.15 }}
            className="inline-flex items-center gap-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#0b639c] dark:text-[#7dd3fc]"
          >
            <img
              src="/dbu-logo.png"
              alt="Debre Berhan University logo"
              className="w-7 h-7 rounded-full object-contain bg-white ring-1 ring-white/30 shrink-0"
            />
            <span>Debre Berhan University · School of Computing</span>
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 22 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 22 }}
            transition={{ duration: 0.72, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="font-display text-4xl sm:text-5xl lg:text-[3.85rem] font-bold leading-[1.04] tracking-[-0.025em] text-[#0f2537] dark:text-white"
          >
            The Future of Final-Year Project Supervision
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.65, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-lg text-sm sm:text-base text-slate-600 dark:text-[#b4c2e6] leading-relaxed"
          >
            Track, guide, and evaluate every student project team, proposal, weekly supervision
            log, similarity report, and defense schedule in one unified platform.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.6, delay: 0.5 }}
            className="flex flex-wrap items-center gap-3.5 pt-2"
          >
            <MagneticButton>
              <Link
                to={user ? getRoleHomePath(user.role) : '/login'}
                className="group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#ea5853] to-[#e04850] hover:brightness-110 px-6 py-3 text-xs font-bold uppercase tracking-[0.09em] text-white shadow-[0_12px_30px_-8px_rgba(234,88,83,0.62)] transition-all"
              >
                <span>{user ? 'Open Portal' : 'View Portals'}</span>
                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </MagneticButton>

            <button
              type="button"
              onClick={() => scrollToElement('features')}
              className="inline-flex items-center gap-2 rounded-full border border-slate-300 dark:border-white/30 bg-white/70 dark:bg-white/[0.04] hover:border-[#d49e2a] dark:hover:border-white px-5 py-3 text-xs font-bold uppercase tracking-[0.09em] text-[#0f2537] dark:text-white transition-all"
            >
              <span>Explore Features</span>
            </button>
          </motion.div>

          {/* Compact real database signal row */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={introReady ? { opacity: 1 } : { opacity: 0 }}
            transition={{ duration: 0.6, delay: 0.68 }}
            className="flex flex-wrap items-center gap-5 pt-4 text-xs text-slate-600 dark:text-[#98a8d4]"
          >
            <span>
              <strong className="font-mono-tabular text-[#0f2537] dark:text-white">{metrics.departments}</strong> Departments
            </span>
            <span className="w-1 h-1 rounded-full bg-[#38bdf8]" aria-hidden="true" />
            <span>
              <strong className="font-mono-tabular text-[#0f2537] dark:text-white">{metrics.activeTeams}</strong> Active Teams
            </span>
            <span className="w-1 h-1 rounded-full bg-[#d49e2a]" aria-hidden="true" />
            <span>
              <strong className="font-mono-tabular text-[#0f2537] dark:text-white">{metrics.finalYearProjects}</strong> Tracked Projects
            </span>
          </motion.div>
        </div>

        {/* Right 3D Isometric Glass Dashboard Stage (mirrors 3d.mp4 00:00 → 00:01) */}
        <div
          className="lg:col-span-6 relative flex items-center justify-center min-h-[340px] sm:min-h-[420px]"
          style={{ perspective: 1300 }}
        >
          <motion.div
            style={
              prefersReducedMotion
                ? undefined
                : {
                    y: stageY,
                    rotateX: stageRotateX,
                    rotateY: stageRotateY,
                    transformStyle: 'preserve-3d',
                  }
            }
            initial={{ opacity: 0, scale: 0.9, y: 24 }}
            animate={introReady ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.9, y: 24 }}
            transition={{ duration: 0.9, delay: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="relative w-full max-w-[540px] aspect-[4/3]"
          >
            {/* Glowing Back Isometric Screen */}
            <div
              style={{ transform: 'translateZ(-42px)' }}
              className="absolute -right-3 -top-6 w-[84%] h-[78%] rounded-3xl bg-gradient-to-br from-[#2563eb]/45 via-[#0ea5e9]/35 to-[#ec4899]/25 border border-white/25 backdrop-blur-md shadow-[0_32px_80px_-20px_rgba(37,99,235,0.55)]"
              aria-hidden="true"
            />

            {/* Main Translucent Isometric Supervision Board */}
            <div
              style={{ transform: 'translateZ(20px)' }}
              className="relative w-full h-full rounded-3xl bg-gradient-to-br from-[#132052]/92 via-[#0f1a42]/92 to-[#192862]/90 border border-sky-300/35 p-6 shadow-[0_36px_90px_-18px_rgba(4,8,28,0.85)] backdrop-blur-xl text-white flex flex-col justify-between overflow-hidden"
            >
              {/* Luminous internal sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-20 -right-12 w-60 h-60 rounded-full bg-gradient-to-br from-[#38bdf8]/40 via-[#818cf8]/30 to-[#f97316]/25 blur-2xl"
              />

              <div className="relative flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#ea5853]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#d49e2a]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[#22c55e]" />
                </div>
                <span className="text-[10px] font-mono-tabular uppercase tracking-widest text-sky-200/80">
                  DBU · LIVE PIPELINE
                </span>
              </div>

              {/* Mini Glowing Isometric Workflow Chart Bars */}
              <div className="relative grid grid-cols-5 gap-3 items-end h-32 pt-4">
                {[
                  { label: 'PROP', h: '52%', from: '#38bdf8', to: '#2563eb' },
                  { label: 'TEAM', h: '70%', from: '#60a5fa', to: '#4f46e5' },
                  { label: 'LOGS', h: '88%', from: '#f59e0b', to: '#ea5853' },
                  { label: 'SIM', h: '64%', from: '#22d3ee', to: '#0284c7' },
                  { label: 'DEF', h: '94%', from: '#f97316', to: '#e11d48' },
                ].map((bar, i) => (
                  <div key={bar.label} className="h-full flex flex-col justify-end items-center gap-2">
                    <motion.div
                      initial={{ height: '18%' }}
                      animate={introReady ? { height: bar.h } : { height: '18%' }}
                      transition={{ duration: 0.9, delay: 0.45 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                      className="w-full rounded-t-xl rounded-b-sm shadow-lg"
                      style={{ background: `linear-gradient(to top, ${bar.to}, ${bar.from})` }}
                    />
                    <span className="text-[9px] font-mono-tabular tracking-wider text-sky-100/75">
                      {bar.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Bottom live metrics pills */}
              <div className="relative grid grid-cols-3 gap-2.5 pt-3 border-t border-white/10">
                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5">
                  <div className="text-[9px] uppercase tracking-wider text-sky-200/70">Teams</div>
                  <div className="text-sm font-mono-tabular font-bold text-white mt-0.5">{metrics.activeTeams}</div>
                </div>
                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5">
                  <div className="text-[9px] uppercase tracking-wider text-sky-200/70">Advisors</div>
                  <div className="text-sm font-mono-tabular font-bold text-[#f0c75e] mt-0.5">{metrics.facultyAdvisors}</div>
                </div>
                <div className="rounded-xl bg-white/[0.06] border border-white/10 p-2.5">
                  <div className="text-[9px] uppercase tracking-wider text-sky-200/70">Depts</div>
                  <div className="text-sm font-mono-tabular font-bold text-[#38bdf8] mt-0.5">{metrics.departments}</div>
                </div>
              </div>
            </div>

            {/* Floating Lower-Left Glass Node */}
            <motion.div
              style={
                prefersReducedMotion
                  ? { transform: 'translateZ(68px)' }
                  : { y: floatCardY, transform: 'translateZ(68px)' }
              }
              className="hidden sm:flex items-center gap-3 absolute -bottom-7 -left-8 rounded-2xl bg-[#101c4a]/95 border border-sky-300/35 px-4 py-3 text-white shadow-[0_24px_50px_-10px_rgba(0,0,0,0.75)] backdrop-blur-xl"
            >
              <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#229ae6] to-[#4f46e5] grid place-items-center shrink-0">
                <Users className="w-4 h-4 text-white" aria-hidden="true" />
              </span>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-sky-200/75">Team Rule BR-01</div>
                <div className="text-xs font-bold">3–4 Students / Group</div>
              </div>
            </motion.div>

            {/* Floating Upper-Right Status Chip */}
            <motion.div
              style={
                prefersReducedMotion
                  ? { transform: 'translateZ(84px)' }
                  : { y: floatCardY, transform: 'translateZ(84px)' }
              }
              className="hidden sm:flex items-center gap-2.5 absolute -top-5 -right-4 rounded-2xl bg-gradient-to-r from-[#d49e2a] to-[#ea5853] px-4 py-2.5 text-white shadow-[0_20px_44px_-10px_rgba(234,88,83,0.65)]"
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-[11px] font-bold uppercase tracking-wider">BR-06 Anonymous Panel</span>
            </motion.div>

            {/* Floating Geometric Diamond Shard bridging into Features Band */}
            <motion.div
              aria-hidden="true"
              style={prefersReducedMotion ? undefined : { rotate: shardRotate, transform: 'translateZ(50px)' }}
              className="hidden lg:flex absolute -bottom-16 left-20 w-11 h-11 rounded-lg bg-gradient-to-br from-[#38bdf8] via-[#ffffff] to-[#6366f1] opacity-85 shadow-[0_0_28px_rgba(56,189,248,0.65)] items-center justify-center"
            >
              <CheckCircle2 className="w-5 h-5 text-[#0f172a]" />
            </motion.div>

            <motion.div
              aria-hidden="true"
              style={prefersReducedMotion ? undefined : { y: floatCardY, transform: 'translateZ(40px)' }}
              className="hidden lg:flex absolute top-14 -left-11 w-10 h-10 rounded-xl bg-white/15 border border-white/25 backdrop-blur-md items-center justify-center"
            >
              <FileText className="w-4 h-4 text-[#f0c75e]" />
            </motion.div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
