import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AnimatePresence,
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
} from 'motion/react';
import { ArrowRight, ArrowUpRight, ChevronDown, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function Reveal({
  children,
  className = '',
  delay = 0,
  direction = 'up',
  distance = 20,
}) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  const initialOffset =
    direction === 'up'
      ? { y: distance, x: 0 }
      : direction === 'down'
      ? { y: -distance, x: 0 }
      : direction === 'left'
      ? { x: distance, y: 0 }
      : direction === 'right'
      ? { x: -distance, y: 0 }
      : { x: 0, y: 0 };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985, ...initialOffset }}
      whileInView={{ opacity: 1, scale: 1, x: 0, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ScrollStagger({
  children,
  className = '',
  staggerDelay = 0.065,
}) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      whileInView="visible"
      viewport={{ once: true, amount: 0.08 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function ScrollStaggerItem({
  children,
  className = '',
}) {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 18, scale: 0.98 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.45, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function MagneticButton({
  children,
  className = '',
  strength = 0.26,
  maxOffset = 8,
}) {
  const ref = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [finePointer, setFinePointer] = useState(true);

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const springConfig = { stiffness: 320, damping: 22, mass: 0.45 };
  const x = useSpring(rawX, springConfig);
  const y = useSpring(rawY, springConfig);

  useEffect(() => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      setFinePointer(window.matchMedia('(pointer: fine)').matches);
    }
  }, []);

  const enabled = !prefersReducedMotion && finePointer;

  const handleMouseMove = (e) => {
    if (!enabled || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    rawX.set(Math.max(-maxOffset, Math.min(maxOffset, dx)));
    rawY.set(Math.max(-maxOffset, Math.min(maxOffset, dy)));
  };

  const reset = () => {
    rawX.set(0);
    rawY.set(0);
  };

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={reset}
      onPointerCancel={reset}
      style={enabled ? { x, y } : undefined}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function CursorSpotlight() {
  const prefersReducedMotion = useReducedMotion();
  const { theme } = useTheme();
  const [enabled, setEnabled] = useState(false);

  const pointerX = useMotionValue(-600);
  const pointerY = useMotionValue(-600);
  const smoothX = useSpring(pointerX, { stiffness: 220, damping: 30, mass: 0.6 });
  const smoothY = useSpring(pointerY, { stiffness: 220, damping: 30, mass: 0.6 });

  useEffect(() => {
    if (prefersReducedMotion || typeof window === 'undefined') {
      setEnabled(false);
      return;
    }
    const isFine = window.matchMedia?.('(pointer: fine)').matches ?? false;
    if (!isFine) {
      setEnabled(false);
      return;
    }
    setEnabled(true);

    const onMove = (e) => {
      pointerX.set(e.clientX);
      pointerY.set(e.clientY);
    };
    const onLeave = () => {
      pointerX.set(-600);
      pointerY.set(-600);
    };

    window.addEventListener('mousemove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave);
    return () => {
      window.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [prefersReducedMotion, pointerX, pointerY]);

  const darkGradient = useMotionTemplate`radial-gradient(560px circle at ${smoothX}px ${smoothY}px, rgba(79, 140, 255, 0.11), rgba(124, 92, 252, 0.05) 38%, transparent 72%)`;
  const lightGradient = useMotionTemplate`radial-gradient(520px circle at ${smoothX}px ${smoothY}px, rgba(37, 99, 235, 0.055), rgba(109, 40, 217, 0.025) 38%, transparent 72%)`;

  if (!enabled) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ background: theme === 'dark' ? darkGradient : lightGradient }}
      className="pointer-events-none fixed inset-0 z-[5] transition-opacity duration-300"
    />
  );
}

export function ScrollProgressBar() {
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 260, damping: 32, restDelta: 0.001 });

  if (prefersReducedMotion) return null;

  return (
    <motion.div
      aria-hidden="true"
      style={{ scaleX, transformOrigin: '0% 50%' }}
      className="pointer-events-none fixed top-0 inset-x-0 h-[2px] z-50 bg-gradient-to-r from-[#1d8ce0] via-[#38bdf8] to-[#ea580c]"
    />
  );
}

export function Tabs({
  items,
  value,
  onChange,
  layoutId = 'tabs-pill',
  variant = 'pill',
}) {
  const uniqueId = useId();
  const groupId = `${layoutId}-${uniqueId}`;

  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl ${
        variant === 'dark'
          ? 'bg-white/[0.06] border border-white/10'
          : 'bg-slate-100/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80'
      }`}
    >
      {items.map((item) => {
        const active = item.id === value;
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`relative inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
              active
                ? variant === 'dark'
                  ? 'text-white'
                  : 'text-[#0a2540] dark:text-white'
                : variant === 'dark'
                ? 'text-slate-300 hover:text-white'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {active && (
              <motion.span
                layoutId={groupId}
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className={`absolute inset-0 rounded-lg ${
                  variant === 'dark'
                    ? 'bg-[#229ae6] dark:bg-[#29a8f0] shadow-sm'
                    : 'bg-white dark:bg-slate-900 shadow-xs ring-1 ring-slate-200/80 dark:ring-slate-700'
                }`}
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2">
              {Icon && <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
              <span>{item.label}</span>
              {item.badge && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-rule-code ${
                    active
                      ? variant === 'dark'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#e8f4fc] dark:bg-sky-950/70 text-[#0b639c] dark:text-sky-300'
                      : variant === 'dark'
                      ? 'bg-white/10 text-slate-300'
                      : 'bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function Accordion({
  entries,
  defaultOpenId,
}) {
  const [openId, setOpenId] = useState(defaultOpenId ?? null);

  return (
    <div className="card-surface divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
      {entries.map((entry) => {
        const isOpen = openId === entry.id;
        return (
          <div key={entry.id}>
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : entry.id)}
              className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors"
            >
              <div className="min-w-0">
                {entry.meta && (
                  <div className="text-[11px] font-mono-tabular font-semibold text-[#0b639c] dark:text-[#38bdf8] mb-0.5">
                    {entry.meta}
                  </div>
                )}
                <div className="text-sm sm:text-base font-semibold text-[#0a2540] dark:text-slate-100">
                  {entry.title}
                </div>
              </div>
              <motion.span
                animate={{ rotate: isOpen ? 180 : 0 }}
                transition={{ duration: 0.2 }}
                className="p-1 rounded-md text-slate-400 shrink-0"
                aria-hidden="true"
              >
                <ChevronDown className="w-4 h-4" />
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {isOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <div className="px-5 sm:px-6 pb-5 pt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {entry.content}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </div>
  );
}

export function AnimatedCounter({
  value,
  decimals = 0,
  suffix = '',
  prefix = '',
}) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.4 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (!inView) return;
    let raf = 0;
    const duration = 700;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      setDisplay(value * eased);
      if (elapsed < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(value);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView, value]);

  return (
    <span ref={ref} className="font-mono-tabular">
      {prefix}
      {display.toFixed(decimals)}
      {suffix}
    </span>
  );
}

export function ThemeToggle({ className = '', onBlue = false }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const surfaceClass = onBlue
    ? 'border-white/35 bg-white/15 hover:bg-white/25 text-white'
    : 'border-[#bfd4e8] dark:border-slate-700/90 bg-white dark:bg-[#0e1f34]/90 text-[#1f4e78] dark:text-slate-200 hover:text-[#0b639c] dark:hover:text-white hover:bg-[#f0f7fd] dark:hover:bg-[#132945]';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-colors ${surfaceClass} ${className}`}
    >
      <AnimatePresence mode="wait" initial={false}>
        {isDark ? (
          <motion.span
            key="sun"
            initial={{ rotate: -45, opacity: 0, scale: 0.7 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: 45, opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.16 }}
          >
            <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
          </motion.span>
        ) : (
          <motion.span
            key="moon"
            initial={{ rotate: 45, opacity: 0, scale: 0.7 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: -45, opacity: 0, scale: 0.7 }}
            transition={{ duration: 0.16 }}
          >
            <Moon className="w-4 h-4" aria-hidden="true" />
          </motion.span>
        )}
      </AnimatePresence>
    </button>
  );
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatLiveClock(date) {
  const hours24 = date.getHours();
  const hours12 = hours24 % 12 || 12;
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const meridiem = hours24 >= 12 ? 'pm' : 'am';
  const day = date.getDate();
  const month = MONTHS[date.getMonth()] ?? 'December';
  const year = date.getFullYear();
  return {
    time: `${hours12}:${minutes}${meridiem}`,
    dateLabel: `${day} ${month}, ${year}`,
  };
}

export function useLiveClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return formatLiveClock(now);
}

export function LiveClockChip({ className = '', onBlue = false, stacked = false }) {
  const { time, dateLabel } = useLiveClock();
  if (stacked) {
    return (
      <div
        className={`flex flex-col items-end justify-center leading-tight rounded-xl border backdrop-blur-md px-3 py-1.5 ${
          onBlue
            ? 'border-white/30 bg-white/15 text-white'
            : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--text-ink)]'
        } ${className}`}
      >
        <span className="text-[11px] font-mono-tabular font-bold whitespace-nowrap">
          {time}
        </span>
        <span
          className={`text-[9.5px] font-medium whitespace-nowrap ${
            onBlue ? 'text-white/80' : 'text-[var(--text-secondary)]'
          }`}
        >
          {dateLabel}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-3 rounded-[0.875rem] border backdrop-blur-md px-3.5 py-2 text-xs ${
        onBlue
          ? 'border-white/30 bg-white/15 text-white/90'
          : 'border-[#c8dcf0] dark:border-white/15 bg-white/85 dark:bg-[#0e1f34]/80 text-[#425c75] dark:text-slate-300'
      } ${className}`}
    >
      <span className={onBlue ? 'text-white/75' : 'text-[#5b7690] dark:text-slate-400'}>
        Local time
      </span>
      <span
        className={`min-w-[3.4rem] font-mono-tabular font-medium ${
          onBlue ? 'text-white' : 'text-[#0b639c] dark:text-white'
        }`}
      >
        {time}
      </span>
      <span className={onBlue ? 'text-white/40' : 'text-slate-300 dark:text-white/25'} aria-hidden="true">
        •
      </span>
      <span
        className={`font-medium whitespace-nowrap ${
          onBlue ? 'text-white' : 'text-[#1f4e78] dark:text-slate-200'
        }`}
      >
        {dateLabel}
      </span>
    </div>
  );
}

export function LineReveal({
  lines,
  className = '',
  lineClassName = '',
  lineStagger = 0.12,
  delay = 0,
  whenReady = true,
  as: Tag = 'div',
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.15 });
  const shouldAnimate = whenReady && inView;

  if (prefersReducedMotion) {
    return (
      <Tag className={className}>
        {lines.map((line, i) => (
          <span key={i} className={`block ${lineClassName}`}>
            {line}
          </span>
        ))}
      </Tag>
    );
  }

  return (
    <Tag ref={ref} className={className}>
      {lines.map((line, idx) => (
        <span key={idx} className="block overflow-hidden">
          <motion.span
            initial={{ y: '100%', opacity: 0 }}
            animate={shouldAnimate ? { y: '0%', opacity: 1 } : { y: '100%', opacity: 0 }}
            transition={{
              duration: 0.9,
              delay: delay + idx * lineStagger,
              ease: [0.215, 0.61, 0.355, 1],
            }}
            className={`block ${lineClassName}`}
          >
            {line}
          </motion.span>
        </span>
      ))}
    </Tag>
  );
}

export function WordReveal({
  segments,
  className = '',
  wordStagger = 0.035,
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.2 });

  const words = [];
  for (const seg of segments) {
    for (const w of seg.text.split(/\s+/).filter(Boolean)) {
      words.push({ word: w, className: seg.className });
    }
  }

  if (prefersReducedMotion) {
    return (
      <p className={className}>
        {segments.map((seg, i) => (
          <span key={i} className={seg.className}>
            {seg.text}
          </span>
        ))}
      </p>
    );
  }

  return (
    <p ref={ref} className={className}>
      {words.map((item, idx) => (
        <span key={idx} className="inline-block overflow-hidden align-top mr-[0.28em] last:mr-0">
          <motion.span
            initial={{ y: 24, opacity: 0 }}
            animate={inView ? { y: 0, opacity: 1 } : { y: 24, opacity: 0 }}
            transition={{
              duration: 0.7,
              delay: idx * wordStagger,
              ease: [0.165, 0.84, 0.44, 1],
            }}
            className={`inline-block ${item.className ?? ''}`}
          >
            {item.word}
          </motion.span>
        </span>
      ))}
    </p>
  );
}

export function ScrollCountUp({
  value,
  suffix = '',
  className = '',
}) {
  const ref = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(prefersReducedMotion ? value : 0);
  const maxProgressRef = useRef(0);

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'center center'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (prefersReducedMotion) return;
    if (latest > maxProgressRef.current) {
      maxProgressRef.current = Math.min(1, latest);
      setDisplay(Math.round(maxProgressRef.current * value));
    }
  });

  useEffect(() => {
    if (prefersReducedMotion || maxProgressRef.current >= 0.99) {
      setDisplay(value);
    }
  }, [prefersReducedMotion, value]);

  return (
    <span ref={ref} className={`font-mono-tabular ${className}`}>
      {display}
      {suffix}
    </span>
  );
}

export function PillButton({
  children,
  to,
  onClick,
  type = 'button',
  variant = 'primary',
  arrow = 'right',
  withArrow = true,
  className = '',
  disabled = false,
}) {
  const showArrow = withArrow && arrow !== 'none';
  const ArrowIcon = arrow === 'up-right' ? ArrowUpRight : ArrowRight;

  const variantClasses =
    variant === 'light'
      ? 'bg-white text-[#070b14] hover:bg-slate-100'
      : variant === 'dark'
      ? 'bg-[#1f4e78] text-white border border-white/20 hover:border-[#229ae6]/60'
      : variant === 'outline'
      ? 'border border-[#bfd4e8] dark:border-white/20 bg-white/80 dark:bg-[#0e1f34]/75 text-[#0f2537] dark:text-white hover:border-[#229ae6]/65'
      : 'bg-gradient-to-r from-[#229ae6] to-[#1972b6] text-white shadow-[0_8px_24px_-6px_rgba(34,154,230,0.48)]';

  const badgeClasses =
    variant === 'light'
      ? 'bg-[#070b14] text-white'
      : variant === 'dark'
      ? 'bg-gradient-to-br from-[#29a8f0] to-[#38bdf8] text-[#081321]'
      : variant === 'outline'
      ? 'bg-[#1f4e78] dark:bg-[#29a8f0] text-white'
      : 'bg-white text-[#070b14]';

  const paddingClass = showArrow ? 'py-1.5 pl-6 pr-1.5' : 'py-3.5 px-7';

  const content = (
    <span
      className={`group/pill inline-flex items-center justify-center gap-3 rounded-full text-sm font-medium transition-all duration-200 hover:scale-[1.03] active:scale-[0.99] whitespace-nowrap ${paddingClass} ${variantClasses} ${className}`}
    >
      <span>{children}</span>
      {showArrow && (
        <span
          className={`w-9 h-9 rounded-full grid place-items-center shrink-0 transition-transform duration-200 ${badgeClasses}`}
          aria-hidden="true"
        >
          <ArrowIcon
            className={`w-4 h-4 transition-transform duration-200 ${
              arrow === 'up-right'
                ? 'group-hover/pill:translate-x-[2px] group-hover/pill:-translate-y-[2px]'
                : 'group-hover/pill:translate-x-[3px]'
            }`}
          />
        </span>
      )}
    </span>
  );

  if (to) {
    return (
      <MagneticButton>
        <Link to={to} onClick={onClick} className="inline-block">
          {content}
        </Link>
      </MagneticButton>
    );
  }

  return (
    <MagneticButton>
      <button type={type} onClick={onClick} disabled={disabled} className="inline-block">
        {content}
      </button>
    </MagneticButton>
  );
}

export function HoverFillRow({
  indexLabel,
  title,
  description,
  to,
  onClick,
  first = false,
}) {
  const inner = (
    <div
      className={`group/row flex items-center gap-4 sm:gap-6 rounded-[1.25rem] py-5 sm:py-7 px-4 sm:px-6 transition-all duration-300 ease-out hover:bg-slate-100/90 dark:hover:bg-[#111a2e]/95 hover:pl-6 sm:hover:pl-8 hover:pr-3.5 sm:hover:pr-5`}
    >
      <span className="w-7 sm:w-10 font-mono-tabular text-xs sm:text-sm font-medium text-slate-400 dark:text-white/40 group-hover/row:text-[#22d3ee] transition-colors shrink-0">
        {indexLabel}
      </span>
      <h3 className="flex-1 text-xl sm:text-2xl lg:text-[2rem] font-display font-medium tracking-tight text-[#0f172a] dark:text-white">
        {title}
      </h3>
      <p className="hidden lg:block max-w-[20rem] text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
        {description}
      </p>
      <span
        className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#1f4e78] dark:bg-[#132945] border border-transparent dark:border-white/15 group-hover/row:bg-gradient-to-br group-hover/row:from-[#229ae6] group-hover/row:to-[#1f4e78] text-white grid place-items-center shrink-0 transition-all duration-300 group-hover/row:translate-x-[5px]"
        aria-hidden="true"
      >
        <ArrowUpRight className="w-4 h-4 sm:w-5 sm:h-5" />
      </span>
    </div>
  );

  return (
    <div className={first ? '' : 'border-t border-slate-200/80 dark:border-white/10'}>
      {to ? (
        <Link to={to} className="block">
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onClick} className="w-full text-left block">
          {inner}
        </button>
      )}
    </div>
  );
}
