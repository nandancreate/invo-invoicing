'use client';

import { Moon, Sun } from 'lucide-react';
import { useTheme } from '@/components/theme-provider';
import { cn } from '@/lib/cn';

export function ThemeToggle({
  variant = 'icon',
  className,
}: {
  variant?: 'icon' | 'switch';
  className?: string;
}) {
  const { theme, toggleTheme } = useTheme();
  const dark = theme === 'dark';

  if (variant === 'switch') {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        onClick={toggleTheme}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-lg border border-line bg-paper px-2.5 py-2 text-left transition-[background-color,border-color,transform] duration-[160ms] ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface active:scale-[0.97]',
          className,
        )}
      >
        <span className="flex items-center gap-2 text-[12px] font-medium text-ink">
          {dark ? (
            <Moon className="h-3.5 w-3.5 text-muted" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-muted" />
          )}
          Dark mode
        </span>
        <span
          className={cn(
            'relative h-5 w-9 shrink-0 rounded-full border transition-[background-color,border-color] duration-[180ms] ease-[var(--ease-out)]',
            dark ? 'border-primary bg-primary' : 'border-line-strong bg-line',
          )}
          aria-hidden
        >
          <span
            className={cn(
              'absolute top-[3px] h-3 w-3 rounded-full transition-[transform,background-color] duration-[180ms] ease-[var(--ease-out)]',
              dark
                ? 'translate-x-[19px] bg-on-primary'
                : 'translate-x-[3px] bg-paper shadow-[0_1px_2px_rgb(15_23_42/0.2)]',
            )}
          />
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={dark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={cn(
        'flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-paper text-muted transition-[background-color,border-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface hover:text-ink active:scale-[0.97]',
        className,
      )}
    >
      {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
