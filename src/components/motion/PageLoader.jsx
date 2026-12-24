import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { useTheme } from '../../context/ThemeContext';
import { BrandMark } from '../ui';

const FILL_MS = 1300;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function PageLoader() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const { introReady, setIntroReady, stopScroll, startScroll } = useSmoothScroll();
  const [progress, setProgress] = useState(0);
  const [exiting, setExiting] = useState(false);
  const [mounted, setMounted] = useState(!introReady);

  useEffect(() => {
    if (introReady) {
      setMounted(false);
      return;
    }

    stopScroll();
    let rafId = 0;
    let exitTimer = 0;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = Math.min(1, (now - start) / FILL_MS);
      const val = Math.round(easeInOutCubic(elapsed) * 100);
      setProgress(val);
      if (elapsed < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setExiting(true);
        exitTimer = window.setTimeout(() => {
          setIntroReady(true);
          startScroll();
          setMounted(false);
        }, 680);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      if (exitTimer) window.clearTimeout(exitTimer);
      startScroll();
    };
  }, [introReady, setIntroReady, startScroll, stopScroll]);

  if (!mounted) return null;

  const padded = String(progress).padStart(3, '0');

  return (
    <motion.div
      initial={{ y: '0%' }}
      animate={{ y: exiting ? '-100%' : '0%' }}
      transition={{ duration: 0.68, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center gap-8 bg-[#f3f7fb] dark:bg-[#081321] text-[#0f2537] dark:text-white rounded-b-[2rem] border-b border-[#cfe0f0] dark:border-sky-900/40 shadow-2xl"
      aria-label="Loading DBU ProjectFlow"
    >
      <motion.div
        animate={{ opacity: exiting ? 0 : 1, y: exiting ? -12 : 0 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center gap-5 text-center px-6"
      >
        <div className="inline-flex items-center gap-3 text-2xl sm:text-3xl font-display font-semibold tracking-tight">
          <BrandMark dark={isDark} size="lg" />
          <span>DBU ProjectFlow</span>
        </div>
        <p className="max-w-[26ch] text-sm text-slate-500 dark:text-white/55 leading-relaxed">
          Final-year projects, guided with structured precision.
        </p>
      </motion.div>

      <motion.div
        animate={{ opacity: exiting ? 0 : 1 }}
        transition={{ duration: 0.25 }}
        className="w-[min(22rem,72vw)] space-y-3"
      >
        <div className="h-[1px] w-full bg-[#cfe0f0] dark:bg-white/15 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#1d8ce0] via-[#229ae6] to-[#ea580c] transition-[width] duration-100 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-medium uppercase tracking-wider text-[#425c75] dark:text-white/45">
          <span>Loading</span>
          <span className="font-mono-tabular text-[#0b639c] dark:text-white/85">{padded}</span>
        </div>
      </motion.div>
    </motion.div>
  );
}
