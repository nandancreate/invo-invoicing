'use client';

import { useRouter } from 'next/navigation';
import { FilePlus2, FileText, LayoutGrid, Moon, Settings2, Sun, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '@/components/theme-provider';
import { cn } from '@/lib/cn';

type CommandItem = {
  id: string;
  group: string;
  label: string;
  hint: string;
  icon: typeof LayoutGrid;
  action: () => void;
};

export const OPEN_COMMAND_PALETTE_EVENT = 'invo:open-command-palette';

export function openCommandPalette() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
  }
}

export function CommandPalette() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const commands = useMemo<CommandItem[]>(
    () => [
      {
        id: 'overview',
        group: 'Navigate',
        label: 'Overview (Showcase)',
        hint: '/',
        icon: LayoutGrid,
        action: () => router.push('/'),
      },
      {
        id: 'invoices',
        group: 'Navigate',
        label: 'Invoices ledger',
        hint: '/invoices',
        icon: FileText,
        action: () => router.push('/invoices'),
      },
      {
        id: 'new-invoice',
        group: 'Action',
        label: 'Create new invoice',
        hint: '/invoices/new',
        icon: FilePlus2,
        action: () => router.push('/invoices/new'),
      },
      {
        id: 'clients',
        group: 'Navigate',
        label: 'Clients directory',
        hint: '/clients',
        icon: Users,
        action: () => router.push('/clients'),
      },
      {
        id: 'settings',
        group: 'Navigate',
        label: 'Business settings',
        hint: '/settings',
        icon: Settings2,
        action: () => router.push('/settings'),
      },
      {
        id: 'theme',
        group: 'Theme',
        label: theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        hint: theme === 'dark' ? 'Light' : 'Dark',
        icon: theme === 'dark' ? Sun : Moon,
        action: () => toggleTheme(),
      },
    ],
    [router, theme, toggleTheme],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === 'Escape' && open) {
        event.preventDefault();
        setOpen(false);
      }
    };

    const onOpenEvent = () => {
      setQuery('');
      setOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, onOpenEvent);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const id = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  const runCommand = (item: CommandItem) => {
    setOpen(false);
    item.action();
  };

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (filtered.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = filtered[activeIndex];
      if (selected) runCommand(selected);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      aria-hidden={!open}
      className={cn(
        'fixed inset-0 z-50 flex items-start justify-center px-4 pt-[14vh] transition-[visibility] duration-200',
        open ? 'visible pointer-events-auto' : 'invisible pointer-events-none',
      )}
    >
      <div
        className={cn(
          'absolute inset-0 bg-scrim transition-opacity duration-200 ease-[var(--ease-out)] motion-reduce:transition-none',
          open ? 'opacity-100' : 'opacity-0',
        )}
        onMouseDown={() => setOpen(false)}
        aria-hidden
      />

      <div
        className={cn(
          'relative w-full max-w-[520px] origin-center overflow-hidden rounded-xl border border-line bg-paper shadow-[var(--shadow-pop)] transition-[opacity,transform] duration-200 ease-[var(--ease-out)] motion-reduce:scale-100 motion-reduce:transition-opacity',
          open ? 'scale-100 opacity-100' : 'scale-[0.96] opacity-0',
        )}
      >
        <div className="flex items-center gap-2 border-b border-line px-4 py-3">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Jump to route, create invoice, or toggle theme..."
            aria-label="Command search"
            tabIndex={open ? 0 : -1}
            className="w-full rounded bg-transparent text-[13px] text-ink placeholder:text-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
          />
          <kbd className="mono-num shrink-0 rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-muted">
            Esc
          </kbd>
        </div>

        <div className="max-h-[300px] overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-muted">No matching commands.</p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const selected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  tabIndex={open ? 0 : -1}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => runCommand(item)}
                  className={cn(
                    'flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-[13px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary/40',
                    selected ? 'bg-surface text-ink' : 'text-muted hover:bg-surface/60',
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon className="h-3.5 w-3.5 shrink-0 text-subtle" />
                    <span className="truncate font-medium text-ink">{item.label}</span>
                  </span>
                  <span className="mono-num shrink-0 text-[11px] text-subtle">{item.hint}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
