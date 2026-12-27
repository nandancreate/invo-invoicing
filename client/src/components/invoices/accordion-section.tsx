'use client';

import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export function AccordionSection({
  title,
  description,
  step,
  children,
  defaultOpen = true,
}: {
  title: string;
  description: string;
  step: string;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [height, setHeight] = useState<string>(defaultOpen ? 'auto' : '0px');
  const innerRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const toggle = () => {
    const el = innerRef.current;
    if (!el) {
      setOpen((value) => !value);
      return;
    }

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (open) {
      const currentHeight = el.getBoundingClientRect().height;
      setHeight(`${currentHeight}px`);
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        setOpen(false);
        setHeight('0px');
      });
    } else {
      setOpen(true);
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        setHeight(`${el.scrollHeight}px`);
      });
    }
  };

  return (
    <section className="border-b border-line last:border-b-0">
      <h3>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={`section-${step}`}
          className="flex w-full items-start gap-3 px-4 py-3.5 text-left transition-[background-color] duration-150 ease-[var(--ease-out)] hover:bg-surface/60"
        >
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border border-line bg-surface text-[10px] font-semibold tabular text-muted">
            {step}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold tracking-[-0.01em] text-ink">
              {title}
            </span>
            <span className="mt-0.5 block text-[11px] leading-4 text-muted">{description}</span>
          </span>
          <ChevronDown
            className={cn(
              'mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform duration-200 ease-[var(--ease-out)]',
              open && 'rotate-180',
            )}
          />
        </button>
      </h3>
      <div
        id={`section-${step}`}
        aria-hidden={!open}
        onTransitionEnd={(event) => {
          if (event.target === event.currentTarget && event.propertyName === 'height' && open) {
            setHeight('auto');
          }
        }}
        style={{
          height,
          opacity: open ? 1 : 0,
          visibility: open ? 'visible' : 'hidden',
          transition:
            'height 200ms var(--ease-out), opacity 200ms var(--ease-out), visibility 200ms var(--ease-out)',
        }}
        className="overflow-hidden"
      >
        <div ref={innerRef} className="px-4 pb-4 pt-1">
          {children}
        </div>
      </div>
    </section>
  );
}
