import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import { ChevronRight, Menu } from 'lucide-react';
import { getRoleHomePath, useAuth } from '../../context/AuthContext';
import { useSmoothScroll } from '../../context/SmoothScrollContext';
import { BrandMark } from '../ui';
import { LiveClockChip, MagneticButton, ThemeToggle } from '../motion/Primitives';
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
    { label: 'Home', to: '/', hashId: 'home' },
    { label: 'Portals', to: '/#portals', hashId: 'portals' },
    { label: 'Process', to: '/#process', hashId: 'process' },
    { label: 'Guidelines', to: '/about' },
  ];

  const overlayLinks = [
    { label: 'Home', onSelect: () => handleTarget('/', 'home') },
    { label: 'Role Portals', onSelect: () => handleTarget('/#portals', 'portals') },
    { label: 'Supervision Process', onSelect: () => handleTarget('/#process', 'process') },
    { label: 'Studio Overview', onSelect: () => handleTarget('/#studio', 'studio') },
    { label: 'Academic Guidelines', onSelect: () => handleTarget('/about') },
    ...(user
      ? [
          {
            label: 'Open My Portal',
            onSelect: () => navigate(getRoleHomePath(user.role)),
          },
        ]
      : [
          { label: 'Create Account', onSelect: () => navigate('/register') },
          { label: 'Sign In', onSelect: () => navigate('/login') },
        ]),
  ];

  return (
    <>
      <motion.header
        initial={isHero ? { opacity: 0, y: -14 } : false}
        animate={isHero ? (introReady ? { opacity: 1, y: 0 } : { opacity: 0, y: -14 }) : { opacity: 1, y: 0 }}
        transition={{ duration: 0.7, delay: isHero ? 0.15 : 0, ease: [0.22, 1, 0.36, 1] }}
        className="sticky top-0 z-50 bg-gradient-to-r from-[#1d8ce0] via-[#26a2ed] to-[#197cc8] dark:from-[#123254] dark:via-[#194470] dark:to-[#0f2944] text-white backdrop-blur-xl border-b border-white/20 dark:border-sky-800/60 shadow-[0_4px_22px_rgba(29,140,224,0.28)] dark:shadow-[0_6px_26px_rgba(0,0,0,0.45)]"
      >
        <div className="max-w-[88rem] mx-auto px-5 sm:px-8 py-3.5 sm:py-4 flex items-center justify-between gap-6">
          {/* Left Brand */}
          <Link
            to="/"
            onClick={(e) => {
              if (location.pathname === '/') {
                e.preventDefault();
                scrollToElement('home');
              }
            }}
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 group transition-transform duration-200 hover:scale-[1.03]"
          >
            <BrandMark size="md" dark />
            <span className="font-display text-base sm:text-lg font-bold tracking-tight text-white">
              DBU ProjectFlow
            </span>
          </Link>

          {/* Center Primary Links */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-8">
            {navItems.map((item) => {
              const active =
                item.hashId === 'home'
                  ? location.pathname === '/'
                  : item.to === location.pathname;
              return (
                <button
                  key={item.label}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => handleTarget(item.to, item.hashId)}
                  className={`text-sm font-medium transition-all duration-200 hover:-translate-y-0.5 ${
                    active
                      ? 'text-white font-semibold underline decoration-[#fb923c] decoration-2 underline-offset-8'
                      : 'text-white/85 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Clock Chip + Theme + Sign In + Menu Overlay Trigger */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <LiveClockChip onBlue className="hidden md:inline-flex py-1.5 px-3" />

            <ThemeToggle onBlue />

            {!user && (
              <Link
                to="/register"
                className="hidden sm:inline-flex items-center rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold text-white/95 hover:bg-white/15 transition-colors"
              >
                Register
              </Link>
            )}

            <MagneticButton className="hidden sm:inline-flex">
              <Link
                to={user ? getRoleHomePath(user.role) : '/login'}
                className="group inline-flex items-center gap-1.5 rounded-lg border border-white/80 bg-white/12 hover:bg-white text-white hover:text-[#1972b6] text-xs sm:text-sm font-semibold py-2 px-4 transition-all duration-200 shadow-xs"
              >
                <span>{user ? 'Open Portal' : 'Sign In'}</span>
                <ChevronRight
                  className="w-4 h-4 transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </MagneticButton>

            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open full navigation menu"
              className="inline-flex items-center gap-2 rounded-[0.875rem] border border-white/40 bg-[#1f4e78]/55 hover:bg-[#1f4e78]/85 px-3.5 sm:px-4 py-2 text-xs font-medium uppercase tracking-wider text-white backdrop-blur-md transition-all duration-200 hover:scale-[1.04]"
            >
              <Menu className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Menu</span>
            </button>
          </div>
        </div>
      </motion.header>

      <NavMenuOverlay
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        links={overlayLinks}
        actionLabel={user ? 'Open My Portal' : 'Sign In to Portal'}
        onAction={() => navigate(user ? getRoleHomePath(user.role) : '/login')}
      />
    </>
  );
}
