import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { BrandMark } from '../ui';
import { useLiveClock } from '../motion/Primitives';

export function NavMenuOverlay({
  open,
  onClose,
  links,
  actionLabel,
  onAction,
}) {
  const { stopScroll, startScroll } = useSmoothScroll();
  const { time } = useLiveClock();

  useEffect(() => {
    if (!open) return;
    stopScroll();
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      startScroll();
    };
  }, [open, onClose, startScroll, stopScroll]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Full navigation menu"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-[115] flex flex-col bg-[#0b1f36] text-white"
        >
          {/* Top bar */}
          <div className="max-w-[88rem] w-full mx-auto px-5 sm:px-8 py-5 sm:py-6 flex items-center justify-between">
            <div className="inline-flex items-center gap-2.5 text-lg font-display font-semibold tracking-tight">
              <BrandMark dark size="md" />
              <span>DBU ProjectFlow</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-2 border border-white/15 rounded-[0.875rem] px-4 py-2 text-xs font-medium uppercase tracking-wider text-white/75 hover:border-white/40 hover:text-white transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Close</span>
            </button>
          </div>

          {/* Staggered Index + Giant Links */}
          <nav
            aria-label="Overlay menu links"
            className="max-w-[88rem] w-full mx-auto px-5 sm:px-8 flex-1 flex flex-col justify-center overflow-y-auto"
          >
            <ul className="space-y-1">
              {links.map((item, idx) => (
                <li key={item.label}>
                  <motion.button
                    type="button"
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.48,
                      delay: idx * 0.045 + 0.08,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    onClick={() => {
                      onClose();
                      item.onSelect();
                    }}
                    className="group w-full flex items-baseline gap-4 py-2 text-left text-3xl sm:text-5xl lg:text-6xl font-display font-semibold tracking-tight"
                  >
                    <span className="font-mono-tabular text-sm sm:text-base font-normal text-sky-200/45 group-hover:text-[#38bdf8] transition-colors">
                      0{idx + 1}
                    </span>
                    <span className="text-white/75 group-hover:text-white group-hover:translate-x-2 transition-all duration-300">
                      {item.label}
                    </span>
                  </motion.button>
                </li>
              ))}
            </ul>
          </nav>

          {/* Bottom live clock + portal CTA */}
          <div className="max-w-[88rem] w-full mx-auto px-5 sm:px-8 py-6 border-t border-white/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs uppercase tracking-wider text-white/45">
            <div>Local time — {time}</div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onAction();
              }}
              className="text-white/80 hover:text-[#38bdf8] hover:underline font-medium transition-colors"
            >
              {actionLabel} →
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
