'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { BrandMark } from '@/components/brand-mark';
import { useAuth } from '@/components/auth-provider';
import { AppShell } from '@/components/layout/app-shell';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { status, ensureAppSession } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (status !== 'unauthenticated') return;
    let cancelled = false;
    ensureAppSession().then((ok) => {
      if (cancelled || ok) return;
      const next = pathname && pathname.startsWith('/') ? pathname : '/invoices';
      router.replace(`/login?next=${encodeURIComponent(next)}`);
    });
    return () => {
      cancelled = true;
    };
  }, [status, ensureAppSession, pathname, router]);

  if (status !== 'authenticated') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-surface">
        <span className="ledger-pulse">
          <BrandMark className="h-9 w-9" />
        </span>
        <p className="text-xs font-medium text-muted">Opening your workspace…</p>
      </div>
    );
  }

  return <AppShell>{children}</AppShell>;
}
