import React, { useRef, useState } from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from 'motion/react';
import { GraduationCap } from 'lucide-react';
import { DBU_MEDIA } from '../../constants/media';
import { ProjectNetwork } from '../3d/ProjectNetwork';
import { LineReveal } from './Primitives';

export function getTimeGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function PhotoFrame({
  src,
  alt,
  className = '',
  imgClassName = '',
  priority = false,
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);

  return (
    <div
      className={`relative overflow-hidden bg-slate-200 dark:bg-[#0d1321] ${className}`}
    >
      {!errored ? (
        <img
          src={src}
          alt={alt}
          loading={priority ? 'eager' : 'lazy'}
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setErrored(true)}
          className={`w-full h-full object-cover transition-opacity duration-500 ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName}`}
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0f2942] via-[#1f4e78] to-[#229ae6]/50 text-white/85">
          <GraduationCap className="w-8 h-8" aria-hidden="true" />
        </div>
      )}
    </div>
  );
}

export function Spatial3DCard({
  children,
  className = '',
  tiltMax = 7,
  glare = true,
  restingRotateX = 0,
  restingRotateY = 0,
}) {
  const ref = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);

  const springConfig = { stiffness: 220, damping: 24, mass: 0.7 };
  const smoothX = useSpring(pointerX, springConfig);
  const smoothY = useSpring(pointerY, springConfig);

  const rotateY = useTransform(
    smoothX,
    [0, 1],
    [restingRotateY - tiltMax, restingRotateY + tiltMax]
  );
  const rotateX = useTransform(
    smoothY,
    [0, 1],
    [restingRotateX + tiltMax, restingRotateX - tiltMax]
  );

  const glareX = useTransform(smoothX, [0, 1], [0, 100]);
  const glareY = useTransform(smoothY, [0, 1], [0, 100]);
  const glareGradient = useMotionTemplate`radial-gradient(circle at ${glareX}% ${glareY}%, rgba(34,154,230,0.22), transparent 60%)`;

  const handleMouseMove = (e) => {
    if (prefersReducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1);
    const y = Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1);
    pointerX.set(x);
    pointerY.set(y);
  };

  const handleMouseLeave = () => {
    pointerX.set(0.5);
    pointerY.set(0.5);
  };

  return (
    <div style={{ perspective: 1100 }} className="w-full h-full">
      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={
          prefersReducedMotion
            ? undefined
            : {
                rotateX,
                rotateY,
                transformStyle: 'preserve-3d',
              }
        }
        whileHover={prefersReducedMotion ? undefined : { scale: 1.012 }}
        transition={{ duration: 0.22 }}
        className={`relative will-change-transform ${className}`}
      >
        {children}
        {glare && !prefersReducedMotion && (
          <motion.div
            aria-hidden="true"
            style={{ background: glareGradient }}
            className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 group-hover:opacity-100 transition-opacity duration-300 z-20"
          />
        )}
      </motion.div>
    </div>
  );
}

export function DepthLayer({
  depth = 26,
  className = '',
  children,
}) {
  const prefersReducedMotion = useReducedMotion();
  return (
    <div
      style={
        prefersReducedMotion
          ? undefined
          : {
              transform: `translateZ(${depth}px)`,
              transformStyle: 'preserve-3d',
            }
      }
      className={className}
    >
      {children}
    </div>
  );
}

export function HeroSpatialStage() {
  const prefersReducedMotion = useReducedMotion();
  const stageRef = useRef(null);
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);

  const spring = { stiffness: 170, damping: 22, mass: 0.8 };
  const smoothX = useSpring(pointerX, spring);
  const smoothY = useSpring(pointerY, spring);

  const stageRotateY = useTransform(smoothX, [0, 1], [-8, 4]);
  const stageRotateX = useTransform(smoothY, [0, 1], [6, -3]);

  const handleMove = (e) => {
    if (prefersReducedMotion || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    pointerX.set(Math.min(Math.max((e.clientX - rect.left) / rect.width, 0), 1));
    pointerY.set(Math.min(Math.max((e.clientY - rect.top) / rect.height, 0), 1));
  };

  const handleLeave = () => {
    pointerX.set(0.5);
    pointerY.set(0.5);
  };

  return (
    <div
      ref={stageRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{ perspective: 1350 }}
      className="relative py-6 select-none"
    >
      {/* Ambient volumetric halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-3xl bg-gradient-to-tr from-[#229ae6]/24 via-[#1f4e78]/18 to-[#38bdf8]/18 blur-3xl"
      />

      <motion.div
        style={
          prefersReducedMotion
            ? undefined
            : {
                rotateX: stageRotateX,
                rotateY: stageRotateY,
                transformStyle: 'preserve-3d',
              }
        }
        className="relative w-full max-w-[540px] mx-auto"
      >
        {/* Back architectural depth plate */}
        <div
          aria-hidden="true"
          style={prefersReducedMotion ? undefined : { transform: 'translateZ(-28px)' }}
          className="hidden sm:block absolute inset-4 rounded-3xl bg-gradient-to-br from-[#229ae6]/25 to-[#1f4e78]/30 border border-white/25 shadow-2xl"
        />

        {/* Primary 3D Centerpiece Photo with Dark Gradient Overlay */}
        <div
          style={prefersReducedMotion ? undefined : { transform: 'translateZ(24px)' }}
          className="relative rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/15 bg-white dark:bg-[#0d1321] shadow-[0_28px_65px_-14px_rgba(7,11,20,0.55)]"
        >
          <PhotoFrame
            src={DBU_MEDIA.heroWorkspace.src}
            alt={DBU_MEDIA.heroWorkspace.alt}
            priority
            className="aspect-[16/10] w-full"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070b14]/92 via-[#070b14]/35 to-[#070b14]/10" />
          <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 text-white">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#22d3ee]">
                Debre Berhan University
              </div>
              <div className="text-sm font-bold leading-snug">
                Connected Final-Year Project Ecosystem
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-[#0d1321]/75 backdrop-blur-md border border-white/15 text-[11px] font-semibold shrink-0">
              Project Lab
            </span>
          </div>
        </div>

        {/* Floating Upper-Left Z-Layer Card: 3D Orbital Project Globe */}
        <div
          style={prefersReducedMotion ? undefined : { transform: 'translateZ(70px)' }}
          className="hidden sm:flex flex-col items-center -top-7 -left-6 absolute rounded-2xl border border-slate-200/80 dark:border-white/15 bg-white/90 dark:bg-[#0d1321]/90 backdrop-blur-xl p-2 shadow-[0_24px_48px_-12px_rgba(0,0,0,0.45)] animate-float-3d"
        >
          <ProjectNetwork size={118} />
          <div className="w-full px-2 pb-1 flex items-center justify-between gap-2 text-[10px] font-semibold text-[#0f172a] dark:text-slate-200">
            <span>Project Network</span>
            <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee]" aria-hidden="true" />
          </div>
        </div>

        {/* Floating Lower-Right Z-Layer Card: Student Teams & Defense */}
        <div
          style={prefersReducedMotion ? undefined : { transform: 'translateZ(88px)' }}
          className="hidden sm:block absolute -bottom-6 -right-4 w-52 rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/15 bg-white/95 dark:bg-[#111a2e]/95 backdrop-blur-xl shadow-[0_24px_50px_-10px_rgba(0,0,0,0.5)]"
        >
          <PhotoFrame
            src={DBU_MEDIA.defensePresentation.src}
            alt={DBU_MEDIA.defensePresentation.alt}
            className="h-24 w-full"
          />
          <div className="px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#0f172a] dark:text-white truncate">
              Defense &amp; Evaluation
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#229ae6]/15 text-[#0b639c] dark:text-[#38bdf8] text-[10px] font-semibold">
              Live
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function RoleHeroBanner({
  eyebrow,
  title,
  subtitle,
  imageSrc,
  imageAlt,
  imageBadge,
  userName,
  action,
}) {
  const greeting = userName ? `${getTimeGreeting()}, ${userName}.` : null;

  return (
    <div className="relative rounded-[1.75rem] overflow-hidden border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#0d1321] shadow-[0_14px_34px_-12px_rgba(0,0,0,0.16)] dark:shadow-[0_24px_56px_-14px_rgba(0,0,0,0.75)] p-5 sm:p-6">
      {/* Subtle layered gradient atmosphere */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-gradient-to-br from-[#229ae6]/18 via-[#1f4e78]/14 to-[#38bdf8]/12 blur-3xl"
      />

      <div className="relative flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#0b639c] dark:text-[#38bdf8]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#22d3ee]" aria-hidden="true" />
            <span>{eyebrow}</span>
          </div>

          {greeting && (
            <LineReveal
              lines={[greeting]}
              className="font-display text-2xl sm:text-[34px] font-bold tracking-tight text-[#0f172a] dark:text-white leading-tight"
            />
          )}

          <h2
            className={`font-display font-bold tracking-tight ${
              greeting
                ? 'text-base sm:text-lg text-[#475569] dark:text-slate-200'
                : 'text-xl sm:text-2xl text-[#0f172a] dark:text-white'
            }`}
          >
            {title}
          </h2>

          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
            {subtitle}
          </p>

          {action && <div className="pt-2">{action}</div>}
        </div>

        {/* Right Combined 3D Ecosystem + Curated Dark-Treated Photo */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="hidden sm:flex items-center justify-center rounded-2xl bg-slate-50/90 dark:bg-[#111a2e]/85 border border-slate-200/80 dark:border-white/10 p-1.5 shadow-inner">
            <ProjectNetwork size={124} />
          </div>

          <div className="w-full sm:w-56 md:w-64">
            <Spatial3DCard
              tiltMax={7}
              className="group rounded-xl overflow-hidden border border-slate-200/80 dark:border-white/15 shadow-lg"
            >
              <PhotoFrame
                src={imageSrc}
                alt={imageAlt}
                className="h-32 w-full"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#070b14]/90 via-[#070b14]/25 to-transparent" />
              <DepthLayer
                depth={24}
                className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2"
              >
                <span className="text-[11px] font-semibold text-white truncate drop-shadow-xs">
                  {imageBadge}
                </span>
              </DepthLayer>
            </Spatial3DCard>
          </div>
        </div>
      </div>
    </div>
  );
}
