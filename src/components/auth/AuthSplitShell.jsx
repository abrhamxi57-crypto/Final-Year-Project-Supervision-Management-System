import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '../ui';
import {
  CursorSpotlight,
  LiveClockChip,
  ThemeToggle,
} from '../motion/Primitives';
import { LiquidReveal } from '../motion/LiquidReveal';
import { DepthLayer, PhotoFrame, Spatial3DCard } from '../motion/Scene3D';
import { AmbientScene } from '../3d/AmbientScene';
import { ProjectNetwork } from '../3d/ProjectNetwork';
import { DBU_MEDIA } from '../../constants/media';

export function AuthSplitShell({
  children,
  headerAction = { to: '/register', label: 'Create Account' },
  visualBadge = 'Debre Berhan University · Academic Portal',
  visualTitle = 'Unified Final-Year Project Supervision & Defense Workspace',
}) {
  return (
    <div className="min-h-screen relative overflow-hidden bg-[#f3f7fb] dark:bg-[#081321] text-[#0f2537] dark:text-[#f8fafc] flex flex-col">
      <AmbientScene subtle />
      <CursorSpotlight />

      {/* DBU Portal Blue Header */}
      <header className="relative z-10 w-full bg-gradient-to-r from-[#1d8ce0] via-[#26a2ed] to-[#197cc8] dark:from-[#123254] dark:via-[#194470] dark:to-[#0f2944] text-white border-b border-white/20 dark:border-sky-800/60 shadow-[0_4px_20px_rgba(29,140,224,0.25)]">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <BrandMark dark />
            <span className="font-display text-base font-bold tracking-tight text-white group-hover:text-sky-100 transition-colors">
              DBU ProjectFlow
            </span>
          </Link>

          <div className="flex items-center gap-2.5">
            <LiveClockChip onBlue className="hidden sm:inline-flex py-1.5 px-3" />
            {headerAction && (
              <Link
                to={headerAction.to}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-white/12 border border-white/50 backdrop-blur-xs hover:bg-white hover:text-[#1972b6] transition-colors"
              >
                <span>{headerAction.label}</span>
              </Link>
            )}
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white bg-white/12 border border-white/50 backdrop-blur-xs hover:bg-white hover:text-[#1972b6] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden xs:inline">Overview</span>
            </Link>
            <ThemeToggle onBlue />
          </div>
        </div>
      </header>

      {/* Split Form + 3D Campus Visual */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="lg:col-span-6 w-full max-w-[460px] mx-auto lg:mx-0 space-y-5"
          >
            {children}
          </motion.div>

          {/* Right 3D Campus Visual Panel */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="hidden lg:block lg:col-span-6"
          >
            <Spatial3DCard
              tiltMax={8}
              restingRotateY={-5}
              restingRotateX={3}
              className="group relative rounded-3xl overflow-hidden border border-[#cfe0f0] dark:border-white/15 bg-white dark:bg-[#0e1f34] shadow-[0_30px_60px_-15px_rgba(31,78,120,0.32)]"
            >
              <LiquidReveal
                baseSrc={DBU_MEDIA.campusBuilding.src}
                revealSrc={DBU_MEDIA.heroWorkspace.src}
                alt={DBU_MEDIA.campusBuilding.alt}
                className="aspect-[4/4.3] w-full"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#091524]/95 via-[#132945]/45 to-[#1f4e78]/20" />

              {/* Floating 3D Project Network Orb in top-right */}
              <DepthLayer
                depth={54}
                className="absolute top-5 right-5 rounded-2xl bg-[#0e2036]/82 backdrop-blur-xl border border-sky-300/20 p-1.5 shadow-xl"
              >
                <ProjectNetwork size={116} />
              </DepthLayer>

              <DepthLayer depth={46} className="absolute bottom-6 left-6 right-6 space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 backdrop-blur-md border border-white/25 text-xs font-semibold text-white">
                  {visualBadge}
                </div>
                <div className="text-2xl font-display font-bold text-white leading-snug">
                  {visualTitle}
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="rounded-xl overflow-hidden bg-white/12 backdrop-blur-md border border-white/20 p-2 flex items-center gap-2.5">
                    <PhotoFrame
                      src={DBU_MEDIA.studentTeam.src}
                      alt={DBU_MEDIA.studentTeam.alt}
                      className="w-11 h-11 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">Teams &amp; Proposals</div>
                      <div className="text-[11px] text-slate-200/85 truncate">Students &amp; Advisors</div>
                    </div>
                  </div>
                  <div className="rounded-xl overflow-hidden bg-white/12 backdrop-blur-md border border-white/20 p-2 flex items-center gap-2.5">
                    <PhotoFrame
                      src={DBU_MEDIA.defensePresentation.src}
                      alt={DBU_MEDIA.defensePresentation.alt}
                      className="w-11 h-11 rounded-lg shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">Defense Panels</div>
                      <div className="text-[11px] text-slate-200/85 truncate">Coordinators &amp; Examiners</div>
                    </div>
                  </div>
                </div>
              </DepthLayer>
            </Spatial3DCard>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
