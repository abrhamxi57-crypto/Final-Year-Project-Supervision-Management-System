import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { Menu } from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { BrandMark } from '../ui';
import { ThemeToggle } from '../motion/Primitives';
import { NavMenuOverlay } from './NavMenuOverlay';

export function Navbar() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const { introReady, scrollToElement } = useSmoothScroll();
  const [menuOpen, setMenuOpen] = useState(false);

  const isHero = location.pathname === '/';

  const handleTarget = (to, hashId) => {
    if (hashId) {
      if (location.pathname === '/') {
        scrollToElement(hashId);
      } else {
        navigate(`/#${hashId}`);
      }
      return;
    }
    navigate(to);
  };

  const navItems = [
    { label: 'Features', to: '/#features', hashId: 'features' },
    { label: 'Process', to: '/#process', hashId: 'process' },
    { label: 'Portals', to: '/#portals', hashId: 'portals' },
    { label: 'FAQ', to: '/#faq', hashId: 'faq' },
    { label: 'Guidelines', to: '/about' },
  ];

  const overlayLinks = [
    { label: 'Home', onSelect: () => handleTarget('/', 'home') },
    { label: 'Features', onSelect: () => handleTarget('/#features', 'features') },
    { label: 'How It Works', onSelect: () => handleTarget('/#process', 'process') },
    { label: 'Role Portals', onSelect: () => handleTarget('/#portals', 'portals') },
    { label: 'FAQ', onSelect: () => handleTarget('/#faq', 'faq') },
    { label: 'Academic Guidelines', onSelect: () => handleTarget('/about') },
  ];

  return (
    <>
      <motion.header
        initial={isHero ? { opacity: 0, y: -12 } : false}
        animate={isHero ? (introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: -12 }) : { opacity: 1, y: 0 }}
        transition={{ duration: 0.6, delay: isHero ? 0.1 : 0, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 z-50 bg-white/90 dark:bg-[#080d28]/90 backdrop-blur-xl border-b border-slate-200/75 dark:border-white/8 text-[#0f2537] dark:text-white transition-colors duration-200"
      >
        <div className="max-w-[88rem] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-6">
          {/* Left Brand */}
          <Link
            to="/"
            onClick={(e) => {
              if (location.pathname === '/') {
                e.preventDefault();
                scrollToElement('home');
              }
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
          >
            <BrandMark size="md" dark />
            <span className="font-display text-sm sm:text-base font-bold uppercase tracking-[0.14em]">
              DBU ProjectFlow
            </span>
          </Link>

          {/* Right Navigation matching 3d.mp4 clean header */}
          <div className="flex items-center gap-5 sm:gap-7">
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
              {navItems.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleTarget(item.to, item.hashId)}
                  className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-600 hover:text-[#0f2537] dark:text-white/75 dark:hover:text-white transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </nav>

            <div className="flex items-center gap-2.5 shrink-0">
              <ThemeToggle />

              <Link
                to={user ? getRoleHomePath(user.role) : '/login'}
                className="hidden sm:inline-flex items-center justify-center rounded-full border-2 border-[#ea5853] px-5 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#0f2537] dark:text-white hover:bg-[#ea5853] hover:text-white transition-all"
              >
                {user ? 'Portal' : 'Login'}
              </Link>

              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open navigation menu"
                className="lg:hidden inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-300 dark:border-white/25 hover:border-[#ea5853] transition-colors"
              >
                <Menu className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </motion.header>

      <NavMenuOverlay
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        links={overlayLinks}
        actionLabel={user ? 'Open My Portal' : 'Sign In / Register'}
        onAction={() => navigate(user ? getRoleHomePath(user.role) : '/login')}
      />
    </>
  );
}
