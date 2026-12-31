'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ChevronDown, LogOut, Menu, Search, Settings2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useAuth } from '@/components/auth-provider';
import { CommandPalette, openCommandPalette } from '@/components/motion/command-palette';
import { PrecisionCursor } from '@/components/motion/precision-cursor';
import { Sidebar } from '@/components/layout/sidebar';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  useEffect(() => {
    setMobileOpen(false);
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    let armed = false;
    let timer: number | undefined;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const hasOpenDialog = Array.from(
        document.querySelectorAll('[role="dialog"][aria-modal="true"]'),
      ).some(
        (el) => el.getAttribute('aria-hidden') !== 'true' && !el.closest('[aria-hidden="true"]'),
      );
      if (mobileOpen || menuOpen || hasOpenDialog) {
        armed = false;
        return;
      }
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          Boolean(target.closest('input, textarea, select, [contenteditable="true"]')))
      ) {
        armed = false;
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'escape') {
        armed = false;
        return;
      }

      if (key === '/') {
        event.preventDefault();
        searchRef.current?.focus();
        return;
      }

      if (armed) {
        armed = false;
        if (timer !== undefined) window.clearTimeout(timer);
        const routes: Record<string, string> = {
          o: '/',
          i: '/invoices',
          c: '/clients',
          s: '/settings',
        };
        const dest = routes[key];
        if (dest) {
          event.preventDefault();
          router.push(dest);
        }
        return;
      }

      if (key === 'g') {
        armed = true;
        if (timer !== undefined) window.clearTimeout(timer);
        timer = window.setTimeout(() => {
          armed = false;
        }, 1000);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [router, mobileOpen, menuOpen]);

  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    const term = search.trim();
    router.push(term ? `/invoices?q=${encodeURIComponent(term)}` : '/invoices');
  };

  return (
    <div
      className="min-h-screen bg-surface"
      style={
        {
          '--ease-out': 'cubic-bezier(0.23, 1, 0.32, 1)',
          '--ease-drawer': 'cubic-bezier(0.32, 0.72, 0, 1)',
        } as React.CSSProperties
      }
    >
      <PrecisionCursor />
      <CommandPalette />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[224px] md:block">
        <Sidebar />
      </aside>

      <div
        aria-hidden={!mobileOpen}
        className={cn(
          'fixed inset-0 z-50 transition-[visibility] duration-300 md:hidden',
          mobileOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none',
        )}
      >
        <div
          className={cn(
            'absolute inset-0 bg-scrim transition-opacity duration-250 ease-[var(--ease-out)] motion-reduce:transition-none',
            mobileOpen ? 'opacity-100' : 'opacity-0',
          )}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setMobileOpen(false);
          }}
          aria-hidden
        />
        <div
          className={cn(
            'relative h-full w-[268px] max-w-[84vw] border-r border-line bg-sidebar shadow-[var(--shadow-pop)] transition-transform duration-300 ease-[var(--ease-drawer)] motion-reduce:translate-x-0 motion-reduce:transition-none',
            mobileOpen ? 'translate-x-0' : '-translate-x-full',
          )}
        >
          <Sidebar
            onNavigate={() => setMobileOpen(false)}
            onClose={() => setMobileOpen(false)}
          />
        </div>
      </div>

      <div className="md:pl-[224px]">
        <header className="fixed inset-x-0 top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-paper/95 px-4 backdrop-blur-sm sm:px-6 md:left-[224px] lg:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-transparent text-muted transition-[background-color,color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.97] md:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-4 w-4" />
          </button>

          <div className="min-w-0 shrink">
            <p className="truncate text-[13px] font-medium tracking-[-0.01em] text-ink">
              {user?.business.name || 'Workspace'}
            </p>
          </div>

          <form onSubmit={submitSearch} className="ml-auto flex min-w-0 items-center" role="search">
            <label htmlFor="global-search" className="sr-only">
              Search invoices
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
              <input
                ref={searchRef}
                id="global-search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Search invoices"
                className="h-8 w-[164px] rounded-md border border-line bg-surface pl-8 pr-7 text-[12px] text-ink placeholder:text-subtle focus:border-primary focus:bg-paper focus:ring-2 focus:ring-primary/15 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40 sm:w-[228px] lg:w-[256px]"
              />
              {!searchFocused && !search && (
                <kbd
                  aria-hidden
                  className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-paper px-1.5 py-px font-sans text-[10px] font-medium text-subtle sm:inline-block"
                >
                  /
                </kbd>
              )}
            </div>
          </form>

          <ThemeToggle className="h-9 w-9 rounded-[8px] border border-line bg-paper" />

          <button
            type="button"
            onClick={openCommandPalette}
            aria-label="Open command palette"
            data-cursor="Commands"
            className="hidden h-9 items-center gap-2 rounded-[8px] border border-line bg-paper px-2.5 text-[12px] text-muted transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:border-line-strong hover:text-ink active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40 sm:inline-flex"
          >
            <kbd className="mono-num rounded-[4px] border border-line bg-surface px-1.5 py-0.5 text-[10.5px] text-ink">
              ⌘K
            </kbd>
          </button>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex h-9 items-center gap-1 rounded-[8px] border border-line bg-paper px-2 transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface active:scale-[0.97]"
            >
              <span className="mono-num text-[11px] font-medium text-ink">
                {initials(user?.name ?? 'Invo') || 'I'}
              </span>
              <ChevronDown
                className={cn(
                  'hidden h-3 w-3 text-muted transition-transform duration-150 ease-[var(--ease-out)] lg:block',
                  menuOpen && 'rotate-180',
                )}
              />
            </button>

            <div
              role="menu"
              aria-hidden={!menuOpen}
              className={cn(
                'absolute right-0 top-[calc(100%+6px)] w-60 origin-top-right overflow-hidden rounded-xl border border-line bg-paper shadow-[var(--shadow-pop)] transition-[opacity,transform,visibility] duration-[180ms] ease-[var(--ease-out)] motion-reduce:scale-100 motion-reduce:transition-opacity',
                menuOpen
                  ? 'visible pointer-events-auto scale-100 opacity-100'
                  : 'invisible pointer-events-none scale-95 opacity-0',
              )}
            >
              <div className="border-b border-line px-3.5 py-2.5">
                <p className="truncate text-[12px] font-semibold text-ink">{user?.name}</p>
                <p className="mt-0.5 truncate text-[11px] text-muted">{user?.email}</p>
              </div>
              <div className="p-1.5">
                <Link
                  href="/settings"
                  role="menuitem"
                  tabIndex={menuOpen ? 0 : -1}
                  className="flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-surface"
                >
                  <Settings2 className="h-3.5 w-3.5 text-muted" />
                  Business settings
                </Link>
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={menuOpen ? 0 : -1}
                  onClick={async () => {
                    setMenuOpen(false);
                    await logout();
                    router.replace('/login');
                  }}
                  className="mt-0.5 flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-[12px] font-medium text-danger transition-colors duration-150 hover:bg-overdue-soft"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1280px] px-4 pb-16 pt-[88px] sm:px-6 md:pt-[92px] lg:px-8">
          <div key={pathname} className="page-enter">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
