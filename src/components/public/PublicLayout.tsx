import React, { useState } from 'react';
import { ChevronDown, Menu, Moon, Sun, X } from 'lucide-react';
import { AppRoute, useApp } from '../../context/AppContext';

export function PublicLayout({ children }: { children: React.ReactNode }) {
  const { route, navigate, theme, toggleTheme, customerUser } = useApp();
  const [openDropdown, setOpenDropdown] = useState<'accounts' | 'services' | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [promoDismissed, setPromoDismissed] = useState(false);

  const handleNav = (to: AppRoute) => {
    setOpenDropdown(null);
    setMobileMenuOpen(false);
    navigate(to);
  };

 

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0D0F13] text-[#14161B] dark:text-neutral-100">
      {/* Slim Dismissible White Announcement Strip */}
      {!promoDismissed && (
        <div className="bg-white text-[#14161B] border-b border-stone-200 px-10 py-2 text-xs text-center relative">
          <span className="font-bold">Limited edition :</span>{' '}
          <span>Chrome &amp; Metal Nickel Mastercard Cards !</span>{' '}
          <button
            type="button"
            onClick={() => handleNav('/cards')}
            className="underline font-semibold hover:text-[#FF5C00] transition-colors ml-1 cursor-pointer"
          >
            Discover
          </button>
          <button
            type="button"
            onClick={() => setPromoDismissed(true)}
            aria-label="Dismiss announcement"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-neutral-500 hover:text-[#14161B] transition-colors cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Strictly 3-zone Top Bar Contract: Wordmark — 5 nav items — 1 primary action */}
      <header className="sticky top-0 z-40 bg-[#181B20] text-white border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-6 h-[72px] flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNav('/')}
            className="font-display text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-2.5"
          >
            <span className="flex flex-col items-center gap-[3px]" aria-hidden="true">
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5C00]" />
              <span className="w-3.5 h-1.5 rounded-full bg-[#FF5C00]" />
              <span className="w-1.5 h-1.5 rounded-full bg-[#FF5C00]" />
            </span>
            <span>Nickel</span>
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav
            className="hidden md:flex items-center gap-7 text-sm font-semibold text-neutral-200"
            onMouseLeave={() => setOpenDropdown(null)}
          >
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((v) => (v === 'accounts' ? null : 'accounts'))}
                onMouseEnter={() => setOpenDropdown('accounts')}
                className={`inline-flex items-center gap-1 py-2 hover:text-[#FF5C00] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  route === '/offers' || route === '/cards' || route === '/about'
                    ? 'underline decoration-[#FF5C00] decoration-2 underline-offset-8'
                    : ''
                }`}
              >
                <span>Accounts &amp; Cards</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {openDropdown === 'accounts' && (
                <div className="absolute left-0 top-full pt-1 w-64 z-50">
                  <div className="rounded-xl bg-[#20242B] border border-white/10 shadow-xl p-2 text-white">
                    <button
                      type="button"
                      onClick={() => handleNav('/cards')}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <div className="text-sm font-bold text-white">Compare the 4 Cards</div>
                      <div className="text-xs text-neutral-400">Classic, My Nickel, Chrome &amp; Metal</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('/offers')}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <div className="text-sm font-bold text-white">Prices &amp; Tariffs</div>
                      <div className="text-xs text-neutral-400">From €25/year, zero overdraft</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('/about')}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <div className="text-sm font-bold text-white">About Nickel</div>
                      <div className="text-xs text-neutral-400">Everyday neighborhood banking</div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenDropdown((v) => (v === 'services' ? null : 'services'))}
                onMouseEnter={() => setOpenDropdown('services')}
                className={`inline-flex items-center gap-1 py-2 hover:text-[#FF5C00] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  route === '/services' || route === '/contact'
                    ? 'underline decoration-[#FF5C00] decoration-2 underline-offset-8'
                    : ''
                }`}
              >
                <span>Services</span>
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {openDropdown === 'services' && (
                <div className="absolute left-0 top-full pt-1 w-64 z-50">
                  <div className="rounded-xl bg-[#20242B] border border-white/10 shadow-xl p-2 text-white">
                    <button
                      type="button"
                      onClick={() => handleNav('/services')}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <div className="text-sm font-bold text-white">Everyday Services</div>
                      <div className="text-xs text-neutral-400">Cash points, SEPA, Mobile Pay</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNav('/contact')}
                      className="w-full text-left px-3 py-2.5 rounded-lg hover:bg-white/10 transition-colors"
                    >
                      <div className="text-sm font-bold text-white">Contact Support</div>
                      <div className="text-xs text-neutral-400">Questions &amp; client assistance</div>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleNav('/offers')}
              className={`py-2 hover:text-[#FF5C00] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/offers' ? 'underline decoration-[#FF5C00] decoration-2 underline-offset-8' : ''
              }`}
            >
              Prices
            </button>

            <button
              type="button"
              onClick={() => handleNav('/help')}
              className={`py-2 hover:text-[#FF5C00] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/help' ? 'underline decoration-[#FF5C00] decoration-2 underline-offset-8' : ''
              }`}
            >
              Help
            </button>

            <button
              type="button"
              onClick={() => handleNav(customerUser ? '/dashboard' : '/login')}
              className={`py-2 hover:text-[#FF5C00] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/login' || route === '/dashboard'
                  ? 'underline decoration-[#FF5C00] decoration-2 underline-offset-8'
                  : ''
              }`}
            >
              {customerUser ? 'Client Area' : 'Customer Area'}
            </button>
          </nav>

          {/* Zone 3: Single Primary Action (+ Mobile menu trigger) */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNav(customerUser ? '/dashboard' : '/register')}
              className="hidden sm:inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#FF5C00] hover:bg-[#e85300] text-white text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {customerUser ? 'Open Dashboard' : 'Open an account'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="md:hidden p-2 rounded-lg border border-white/15 text-white"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-white/10 bg-[#181B20] px-6 py-4 space-y-2">
            {(
              [
                ['/', 'Home'],
                ['/offers', 'Prices & Account Offers'],
                ['/cards', 'Card Comparison'],
                ['/services', 'Services'],
                ['/about', 'About Nickel'],
                ['/help', 'Help & FAQ'],
                ['/contact', 'Contact'],
              ] as [AppRoute, string][]
            ).map(([path, label]) => (
              <button
                key={path}
                type="button"
                onClick={() => handleNav(path)}
                className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
                  route === path
                    ? 'bg-[#FF5C00]/20 text-white font-semibold'
                    : 'text-neutral-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
            <div className="pt-2 border-t border-white/10 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => handleNav(customerUser ? '/dashboard' : '/login')}
                className="w-full px-4 py-2.5 rounded-full border border-white/25 text-white text-sm font-semibold"
              >
                {customerUser ? 'Open Dashboard' : 'Customer Area Login'}
              </button>
              <button
                type="button"
                onClick={() => handleNav('/register')}
                className="w-full px-4 py-2.5 rounded-full bg-[#FF5C00] text-white text-sm font-bold"
              >
                Open an account in 5 minutes
              </button>
            </div>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Nickel-Inspired Footer */}
      <footer className="bg-[#14161B] text-neutral-300 border-t border-neutral-800">
        <div className="max-w-[1200px] mx-auto px-6 py-16">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-neutral-800">
            <div>
              <div className="font-display text-2xl font-extrabold text-white tracking-tight mb-3 flex items-center gap-2">
                <span className="inline-block w-3 h-6 rounded-sm bg-[#FFE000]" aria-hidden="true" />
                <span>Nickel</span>
              </div>
              <p className="text-sm text-neutral-400 leading-relaxed mb-5">
                Everyday banking open to everyone. French FR76 IBAN, international contactless card, and neighborhood cash access with zero overdraft.
              </p>
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-neutral-700 text-xs font-medium text-neutral-200 hover:bg-neutral-800 transition-colors"
              >
                {theme === 'dark' ? <Sun className="h-3.5 w-3.5 text-[#FFE000]" /> : <Moon className="h-3.5 w-3.5 text-[#FFE000]" />}
                <span>{theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}</span>
              </button>
            </div>

            <div>
              <h4 className="text-sm font-bold text-white mb-4">Accounts &amp; Cards</h4>
              <ul className="space-y-2.5 text-sm text-neutral-400">
                <li>
                  <button type="button" onClick={() => handleNav('/offers')} className="hover:text-[#FFE000] transition-colors">
                    Prices &amp; Offers
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/cards')} className="hover:text-[#FFE000] transition-colors">
                    4 Card Finishes
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/services')} className="hover:text-[#FFE000] transition-colors">
                    Services &amp; Cash Points
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/about')} className="hover:text-[#FFE000] transition-colors">
                    About Nickel
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-bold text-white mb-4">Support &amp; Resources</h4>
              <ul className="space-y-2.5 text-sm text-neutral-400">
                <li>
                  <button type="button" onClick={() => handleNav('/help')} className="hover:text-[#FFE000] transition-colors">
                    Help Center &amp; FAQ
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/contact')} className="hover:text-[#FFE000] transition-colors">
                    Contact Support
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/cards')} className="hover:text-[#FFE000] transition-colors">
                    Compare Card Plans
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-sm font-bold text-white mb-4">Client &amp; Operations</h4>
              <ul className="space-y-2.5 text-sm text-neutral-400">
                <li>
                  <button type="button" onClick={() => handleNav('/register')} className="hover:text-[#FFE000] transition-colors">
                    Open an Account
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/login')} className="hover:text-[#FFE000] transition-colors">
                    Client Space Login
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/reset-password')} className="hover:text-[#FFE000] transition-colors">
                    Reset Password
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => handleNav('/admin/login')} className="hover:text-[#FFE000] transition-colors">
                    Operations Console
                  </button>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs text-neutral-400 leading-relaxed">
            <p className="max-w-3xl">
              Nickel Payment Services · Everyday Account, French FR76 IBAN &amp; International Mastercard Program · Paris, France.
            </p>
            <span className="whitespace-nowrap shrink-0 text-neutral-500">
              © 2026 Nickel SAS
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
