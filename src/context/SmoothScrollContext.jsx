import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useLocation } from 'react-router-dom';
import Lenis from 'lenis';

const SmoothScrollContext = createContext(null);

export function SmoothScrollProvider({ children }) {
  const location = useLocation();
  const lenisRef = useRef(null);
  const lockCountRef = useRef(0);

  // Play full-screen intro reveal when entering on '/', immediately ready on direct portal/auth routes
  const [introReady, setIntroReady] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true;
    return window.location.pathname !== '/';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    window.scrollTo(0, 0);
    const lenis = new Lenis({ smoothWheel: true });
    lenisRef.current = lenis;

    let rafId = 0;
    const raf = (time) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Ensure introReady becomes true if navigating away from '/' before loader finishes
  useEffect(() => {
    if (location.pathname !== '/' && !introReady) {
      setIntroReady(true);
    }
  }, [location.pathname, introReady]);

  const stopScroll = useCallback(() => {
    lockCountRef.current += 1;
    lenisRef.current?.stop();
    const html = document.documentElement;
    html.style.position = 'relative';
    html.style.overflow = 'hidden';
    html.style.height = '100%';
  }, []);

  const startScroll = useCallback(() => {
    lockCountRef.current = Math.max(0, lockCountRef.current - 1);
    if (lockCountRef.current > 0) return;
    lenisRef.current?.start();
    const html = document.documentElement;
    html.style.removeProperty('position');
    html.style.removeProperty('overflow');
    html.style.removeProperty('height');
  }, []);

  const scrollToElement = useCallback((id) => {
    const target = document.getElementById(id);
    if (!target) return;
    const lenis = lenisRef.current;
    if (lenis) {
      lenis.scrollTo(target, { offset: -20 });
      return;
    }
    const top = target.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top, behavior: 'smooth' });
  }, []);

  return (
    <SmoothScrollContext.Provider
      value={{
        introReady,
        setIntroReady,
        stopScroll,
        startScroll,
        scrollToElement,
      }}
    >
      {children}
    </SmoothScrollContext.Provider>
  );
}

export function useSmoothScroll() {
  const ctx = useContext(SmoothScrollContext);
  if (!ctx) {
    throw new Error('useSmoothScroll must be used inside SmoothScrollProvider');
  }
  return ctx;
}
