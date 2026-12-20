import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowDown, ArrowRight, CircleDot, Star } from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { useTheme } from '../../context/ThemeContext';
import { DBU_MEDIA } from '../../constants/media';
import { LiquidReveal } from '../motion/LiquidReveal';
import { LineReveal, PillButton } from '../motion/Primitives';
import { ProjectNetwork } from '../3d/ProjectNetwork';
import { BrandMark } from '../ui';

const CAROUSEL_PILLARS = [
  { caption: 'Team Formation', title: '3–4 student groups.' },
  { caption: 'Weekly Advising', title: 'Structured supervision.' },
  { caption: 'Defense Panels', title: 'Conflict-free scheduling.' },
];

const DEPARTMENTS_AND_ACTORS = [
  'SE',
  'CS',
  'IS',
  'IT',
  'DS',
  'Students',
  'Advisors',
  'Coordinators',
  'Examiners',
];

export function HeroSection({ metrics }) {
  const { user } = useAuth();
  const { theme } = useTheme();
  const { introReady, scrollToElement } = useSmoothScroll();
  const [cardIdx, setCardIdx] = useState(0);
  const [direction, setDirection] = useState(1);

  const cycleCard = (step) => {
    setDirection(step);
    setCardIdx((prev) => (prev + step + CAROUSEL_PILLARS.length) % CAROUSEL_PILLARS.length);
  };

  const activeCard = CAROUSEL_PILLARS[cardIdx];

  return (
    <section
      id="home"
      className="relative isolate overflow-hidden rounded-b-[2rem] bg-[#eef2f8] dark:bg-[#070b14] text-[#0f172a] dark:text-white border-b border-slate-200/90 dark:border-white/10 transition-colors duration-200"
    >
      {/* Signature Liquid Cursor Reveal Canvas over Full-Bleed University Photos */}
      <LiquidReveal
        baseSrc={DBU_MEDIA.heroWorkspace.src}
        revealSrc={DBU_MEDIA.studentTeam.src}
        alt={DBU_MEDIA.heroWorkspace.alt}
        className="absolute inset-0 z-0"
      />

      {/* Atmospheric Legibility Scrim + Radial Accent Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-b from-[#f3f7fb]/92 via-[#eaf2fa]/84 to-[#e2edf8]/95 dark:from-[#081321]/88 dark:via-[#081321]/72 dark:to-[#081321]/95"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/4 w-[620px] h-[420px] rounded-full bg-[#229ae6]/16 dark:bg-[#29a8f0]/18 blur-3xl z-[1]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 right-1/6 w-[480px] h-[360px] rounded-full bg-[#1f4e78]/10 dark:bg-[#1a6fb3]/16 blur-3xl z-[1]"
      />

      {/* Giant Watermark */}
      <motion.div
        aria-hidden="true"
        initial={{ opacity: 0, y: 20 }}
        animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
        transition={{ duration: 1, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-x-0 bottom-20 sm:bottom-24 z-[1] text-center select-none font-display font-bold leading-none tracking-tight text-[clamp(4.25rem,14vw,13rem)] text-[#1f4e78]/[0.05] dark:text-white/[0.055]"
      >
        PROJECTFLOW
      </motion.div>

      {/* Main Content Grid */}
      <div className="relative z-20 max-w-[88rem] mx-auto px-5 sm:px-8 pt-14 pb-16 sm:pt-20 lg:pt-20 lg:pb-24 lg:min-h-[84vh] grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Column */}
        <div className="lg:col-span-7 flex flex-col gap-6 sm:gap-7">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.65, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#1f4e78] dark:text-white/90"
          >
            <img
              src="/dbu-logo.png"
              alt="Debre Berhan University logo"
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-full object-contain ring-1 ring-[#229ae6]/40 dark:ring-white/25 bg-white dark:bg-white/10 shrink-0"
            />
            <span>Debre Berhan University · School of Computing</span>
          </motion.div>

          <LineReveal
            as="h1"
            whenReady={introReady}
            delay={0.25}
            lineStagger={0.12}
            lines={['Final-year projects,', 'guided with', 'structured precision.']}
            className="max-w-[18ch] font-display text-4xl sm:text-5xl lg:text-[3.75rem] font-semibold leading-[0.98] tracking-[-0.025em] text-[#0f2537] dark:text-white"
          />

          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
            transition={{ duration: 0.65, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
            className="max-w-xl text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed"
          >
            Sign in with your university account to manage student project teams, proposals, weekly
            supervision logs, originality checks, and final defense evaluations.
          </motion.p>

          {/* Rating / Live Academic Signal */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.6, delay: 0.65, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-3"
          >
            <span className="inline-flex items-center gap-1 text-[#229ae6] dark:text-[#38bdf8]" aria-hidden="true">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-current" />
              ))}
            </span>
            <span className="text-sm font-medium text-slate-700 dark:text-white/80">
              {metrics.finalYearProjects} active projects · {metrics.departments} departments ·{' '}
              {metrics.activeTeams} verified teams
            </span>
          </motion.div>

          {/* Pill CTAs */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
            transition={{ duration: 0.6, delay: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-wrap items-center gap-3 pt-1"
          >
            <PillButton
              variant="primary"
              to={user ? getRoleHomePath(user.role) : '/login'}
              arrow="right"
            >
              {user ? 'Open My Portal' : 'Sign In to Portal'}
            </PillButton>
            <PillButton
              variant={theme === 'dark' ? 'dark' : 'outline'}
              arrow="right"
              onClick={() => scrollToElement('portals')}
            >
              Explore Role Portals
            </PillButton>
          </motion.div>
        </div>

        {/* Right Column: Hero Carousel Card + 3D Network + Partners */}
        <div className="lg:col-span-5 flex flex-col items-start lg:items-end gap-8">
          {/* Interactive HeroCard */}
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={introReady ? { opacity: 1, y: 0, scale: 1 } : { opacity: 0, y: 16, scale: 0.96 }}
            transition={{ duration: 0.75, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[24rem] lg:w-[21rem] rounded-[1.25rem] bg-white/85 dark:bg-[#0d1321]/78 p-2 border border-slate-200/90 dark:border-white/15 backdrop-blur-xl shadow-[0_22px_50px_-14px_rgba(15,23,42,0.14)] dark:shadow-2xl"
          >
            <div
              onClick={() => cycleCard(1)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  cycleCard(1);
                }
              }}
              aria-label="Cycle supervision pillar highlight"
              className="flex gap-2 cursor-pointer rounded-[0.875rem] outline-none"
            >
              {/* Left 3D Orbital Tile */}
              <div className="aspect-square w-24 rounded-[0.875rem] bg-[#1f4e78] dark:bg-[#081321] border border-[#2d6394]/45 dark:border-white/10 grid place-items-center overflow-hidden shrink-0 relative">
                <ProjectNetwork size={86} />
                <span className="absolute bottom-1.5 right-1.5">
                  <BrandMark dark size="sm" />
                </span>
              </div>

              {/* Right Swapping Text + Controls */}
              <div className="flex-1 rounded-[0.875rem] bg-slate-100/90 dark:bg-[#111a2e]/90 p-3 flex flex-col justify-between min-w-0">
                <div className="relative min-h-[3.4rem] overflow-hidden">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={cardIdx}
                      initial={{ opacity: 0, y: direction * 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: direction * -12 }}
                      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="text-[10px] font-medium uppercase tracking-wider text-[#0b639c] dark:text-[#38bdf8]">
                        {activeCard.caption}
                      </div>
                      <div className="mt-1 text-sm font-medium text-[#0f2537] dark:text-white leading-snug">
                        {activeCard.title}
                      </div>
                    </motion.div>
                  </AnimatePresence>
                </div>

                <div
                  className="flex items-center justify-between gap-2 pt-2"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center gap-1.5">
                    {CAROUSEL_PILLARS.map((_, i) => (
                      <button
                        key={i}
                        type="button"
                        aria-label={`Highlight ${i + 1}`}
                        onClick={() => {
                          setDirection(i >= cardIdx ? 1 : -1);
                          setCardIdx(i);
                        }}
                        className={`h-1 rounded-full transition-all duration-300 ${
                          i === cardIdx ? 'w-4 bg-[#229ae6] dark:bg-[#38bdf8]' : 'w-1.5 bg-[#bfd4e8] dark:bg-white/25'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Previous highlight"
                      onClick={() => cycleCard(-1)}
                      className="w-7 h-7 rounded-full bg-white dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-[#0f172a] dark:text-white border border-slate-200/80 dark:border-transparent grid place-items-center transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5 rotate-180" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next highlight"
                      onClick={() => cycleCard(1)}
                      className="w-7 h-7 rounded-full bg-white dark:bg-white/10 hover:bg-[#229ae6] hover:text-white text-[#1f4e78] dark:text-white border border-[#bfd4e8] dark:border-transparent grid place-items-center transition-colors"
                    >
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Participating Departments & Actors Grid */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
            transition={{ duration: 0.7, delay: 0.55, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-[24rem] lg:w-[21rem]"
          >
            <div className="mb-3 text-xs font-medium text-slate-500 dark:text-white/45 lg:text-right">
              Academic ecosystem
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-x-4 gap-y-2.5">
              {DEPARTMENTS_AND_ACTORS.map((name) => (
                <span
                  key={name}
                  className="inline-flex items-center gap-1.5 text-xs text-slate-700 hover:text-[#0f172a] dark:text-white/70 dark:hover:text-white hover:-translate-y-0.5 transition-all duration-200 cursor-default"
                >
                  <CircleDot className="w-3.5 h-3.5 text-[#229ae6] dark:text-[#38bdf8] shrink-0" aria-hidden="true" />
                  <span className="truncate">{name}</span>
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      {/* Bottom Status Bar */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={introReady ? { opacity: 1 } : { opacity: 0 }}
        transition={{ duration: 0.6, delay: 0.9 }}
        className="relative z-20 max-w-[88rem] mx-auto px-5 sm:px-8 py-5 border-t border-slate-300/70 dark:border-white/10 flex items-center justify-between gap-3 text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-white/60"
      >
        <span>School of Computing</span>
        <span className="hidden sm:inline">Debre Berhan University</span>
        <button
          type="button"
          onClick={() => scrollToElement('studio')}
          className="inline-flex items-center gap-2 hover:text-[#0b639c] dark:hover:text-[#38bdf8] transition-colors"
        >
          <span>Scroll to explore</span>
          <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </motion.div>
    </section>
  );
}
