'use client';

import { Check, ChevronDown, LoaderCircle, Plus, Search, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { initials } from '@/lib/format';
import type { Client } from '@/types';

export function ClientCombobox({
  clients,
  value,
  onChange,
  onAddNew,
  loading,
  invalid,
}: {
  clients: Client[];
  value: string;
  onChange: (clientId: string) => void;
  onAddNew: () => void;
  loading?: boolean;
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const selected = clients.find((client) => client.id === value);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return clients;
    return clients.filter((client) =>
      `${client.name} ${client.email} ${client.phone} ${client.state}`
        .toLowerCase()
        .includes(term),
    );
  }, [clients, query]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => searchRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    setActiveIndex((index) => Math.min(index, Math.max(0, filtered.length - 1)));
  }, [filtered.length]);

  const select = (client: Client) => {
    onChange(client.id);
    setOpen(false);
  };

  const onSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const client = filtered[activeIndex];
      if (client) select(client);
    }
  };

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        className={cn(
          'flex h-9 w-full items-center gap-2 rounded-md border border-line bg-paper px-2.5 text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow,transform] duration-[160ms] ease-[var(--ease-out)] active:scale-[0.99] focus:border-primary focus:ring-2 focus:ring-primary/20 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
          invalid && 'border-danger',
        )}
      >
        {selected ? (
          <>
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[8px] font-semibold text-primary">
              {initials(selected.name)}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink">{selected.name}</span>
          </>
        ) : (
          <>
            <Users className="h-3.5 w-3.5 shrink-0 text-subtle" />
            <span className="flex-1 truncate text-[13px] text-subtle">
              {loading ? 'Loading clients…' : 'Select a client'}
            </span>
          </>
        )}
        {loading ? (
          <LoaderCircle className="h-3.5 w-3.5 shrink-0 animate-spin text-subtle" />
        ) : (
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-[180ms] ease-[var(--ease-out)]',
              open && 'rotate-180',
            )}
          />
        )}
      </button>

      <div
        aria-hidden={!open}
        style={{
          transformOrigin: 'top left',
          opacity: open ? 1 : 0,
          transform: open ? 'scale(1)' : 'scale(0.95)',
          visibility: open ? 'visible' : 'hidden',
          pointerEvents: open ? 'auto' : 'none',
          transition:
            'opacity 180ms var(--ease-out), transform 180ms var(--ease-out), visibility 180ms var(--ease-out)',
        }}
        className="absolute left-0 right-0 top-[calc(100%+4px)] z-40 overflow-hidden rounded-md border border-line bg-paper shadow-[var(--shadow-pop)]"
      >
        <div className="border-b border-line p-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(0);
              }}
              onKeyDown={onSearchKeyDown}
              placeholder="Search clients"
              aria-label="Search clients"
              tabIndex={open ? 0 : -1}
              className="h-8 w-full rounded-md border border-line bg-surface pl-7 pr-2 text-xs text-ink transition-[border-color,background-color] duration-150 placeholder:text-subtle focus:border-primary focus:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
            />
          </div>
        </div>

        <div className="scrollbar-thin max-h-[220px] overflow-y-auto p-1" role="listbox" aria-label="Clients">
          {filtered.length === 0 ? (
            <p className="px-2 py-3 text-center text-[11px] text-muted">
              {clients.length === 0 ? 'No clients saved yet.' : 'No clients match that search.'}
            </p>
          ) : (
            filtered.map((client, index) => {
              const active = client.id === value;
              return (
                <button
                  key={client.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  tabIndex={open ? 0 : -1}
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={() => select(client)}
                  className={cn(
                    'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left transition-colors duration-150',
                    index === activeIndex ? 'bg-surface' : 'hover:bg-surface',
                  )}
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-soft text-[8px] font-semibold text-primary">
                    {initials(client.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-medium text-ink">{client.name}</span>
                    <span className="block truncate text-[10px] text-muted">
                      {client.email || client.phone || client.state || 'No contact details'}
                    </span>
                  </span>
                  {active && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />}
                </button>
              );
            })
          )}
        </div>

        <div className="border-t border-line p-1">
          <button
            type="button"
            tabIndex={open ? 0 : -1}
            onClick={() => {
              setOpen(false);
              onAddNew();
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs font-medium text-primary transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-primary-soft active:scale-[0.985]"
          >
            <Plus className="h-3.5 w-3.5" />
            Add a new client
          </button>
        </div>
      </div>
    </div>
  );
}
