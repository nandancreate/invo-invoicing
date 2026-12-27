import Link from 'next/link';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/ui/theme-toggle';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8">
        <Link
          href="/login"
          className="flex items-center gap-2.5 rounded-md transition-opacity duration-150 hover:opacity-85"
          aria-label="Invo"
        >
          <BrandMark className="h-7 w-7" />
          <span className="text-[14px] font-semibold tracking-[-0.02em] text-ink">
            Invo
          </span>
        </Link>
        <ThemeToggle className="h-8 w-8 rounded-md" />
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-[400px] rounded-2xl border border-line bg-paper p-6 shadow-[var(--shadow-card)] sm:p-8">
          {children}
        </div>
      </main>

      <footer className="px-5 py-6 text-center">
        <p className="text-[11px] text-subtle">
          © {new Date().getFullYear()} Invo · GST-ready invoicing in integer paise
        </p>
      </footer>
    </div>
  );
}
