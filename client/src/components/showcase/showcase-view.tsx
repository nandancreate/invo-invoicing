'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowRight, Calculator, Check, FileText, Printer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BrandMark } from '@/components/brand-mark';
import { CommandPalette, openCommandPalette } from '@/components/motion/command-palette';
import { PrecisionCursor } from '@/components/motion/precision-cursor';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';

const HeroDraftingPlane = dynamic(
  () => import('@/components/three/hero-drafting-plane').then((m) => m.HeroDraftingPlane),
  { ssr: false },
);
const PaperSheet3D = dynamic(
  () => import('@/components/three/paper-sheet-3d').then((m) => m.PaperSheet3D),
  { ssr: false },
);

type ShowcaseMode = 'editor' | 'gst' | 'print';
type PrintViewMode = 'fit' | '100' | '3d';
type HeroTaxMode = 'intra' | 'inter';

type DemoItem = {
  id: number;
  desc: string;
  hsn: string;
  qty: number;
  ratePaise: number;
  gstBps: number;
};

type DemoClient = {
  id: string;
  name: string;
  gstin: string;
  city: string;
  stateCode: string;
  stateName: string;
};

const STUDIO = {
  name: 'Paper Kite Studio',
  gstin: '29AABCP7214Q1Z8',
  city: 'Bengaluru',
  stateCode: '29',
  stateName: 'Karnataka',
  bankName: 'HDFC Bank',
  accountNo: '50200048192014',
  ifsc: 'HDFC0000075',
  upiId: 'paperkite@hdfcbank',
};

const DEMO_CLIENTS: DemoClient[] = [
  {
    id: 'c1',
    name: 'Northstar Labs Pvt Ltd',
    gstin: '29AABCN4812M1Z2',
    city: 'Bengaluru',
    stateCode: '29',
    stateName: 'Karnataka',
  },
  {
    id: 'c2',
    name: 'Vanguard Commerce LLP',
    gstin: '27AAACV9124K1Z9',
    city: 'Mumbai',
    stateCode: '27',
    stateName: 'Maharashtra',
  },
  {
    id: 'c3',
    name: 'Kaveri Mobility Pvt Ltd',
    gstin: '33AAACK3310P1Z4',
    city: 'Chennai',
    stateCode: '33',
    stateName: 'Tamil Nadu',
  },
];

const INITIAL_ITEMS: DemoItem[] = [
  {
    id: 1,
    desc: 'Design system architecture',
    hsn: '998314',
    qty: 1,
    ratePaise: 8500000,
    gstBps: 1800,
  },
  {
    id: 2,
    desc: 'Frontend implementation sprint',
    hsn: '998313',
    qty: 1,
    ratePaise: 4000000,
    gstBps: 1800,
  },
];

function RollingINR({ paise, className }: { paise: number; className?: string }) {
  const spanRef = useRef<HTMLSpanElement>(null);
  const prevRef = useRef(paise);

  useEffect(() => {
    const el = spanRef.current;
    if (!el) return;
    const prev = prevRef.current;
    prevRef.current = paise;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prev === paise || reduced) {
      el.textContent = formatMoney(paise);
      return;
    }

    const counter = { val: prev };
    gsap.killTweensOf(counter);
    const tween = gsap.to(counter, {
      val: paise,
      duration: 0.32,
      ease: 'power3.out',
      onUpdate: () => {
        if (spanRef.current) {
          spanRef.current.textContent = formatMoney(Math.round(counter.val));
        }
      },
      onComplete: () => {
        if (spanRef.current) {
          spanRef.current.textContent = formatMoney(paise);
        }
      },
    });
    return () => {
      tween.kill();
    };
  }, [paise]);

  return (
    <span ref={spanRef} className={cn('mono-num', className)}>
      {formatMoney(paise)}
    </span>
  );
}

export function ShowcaseView() {
  const rootRef = useRef<HTMLDivElement>(null);
  const segTrackRef = useRef<HTMLDivElement>(null);
  const segThumbRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const [heroTaxMode, setHeroTaxMode] = useState<HeroTaxMode>('intra');
  const [copiedGstin, setCopiedGstin] = useState(false);
  const [showcaseMode, setShowcaseMode] = useState<ShowcaseMode>('editor');
  const [printViewMode, setPrintViewMode] = useState<PrintViewMode>('fit');
  const [items, setItems] = useState<DemoItem[]>(INITIAL_ITEMS);
  const [clientId, setClientId] = useState<string>('c1');

  const activeClient = useMemo(
    () => DEMO_CLIENTS.find((c) => c.id === clientId) ?? DEMO_CLIENTS[0],
    [clientId],
  );

  const totals = useMemo(() => {
    const subtotalPaise = items.reduce((acc, item) => acc + Math.round(item.qty * item.ratePaise), 0);
    const totalTaxPaise = items.reduce(
      (acc, item) => acc + Math.round((Math.round(item.qty * item.ratePaise) * item.gstBps) / 10000),
      0,
    );
    const isIntra = STUDIO.stateCode === activeClient.stateCode;
    const cgstPaise = isIntra ? Math.floor(totalTaxPaise / 2) : 0;
    const sgstPaise = isIntra ? totalTaxPaise - cgstPaise : 0;
    const igstPaise = isIntra ? 0 : totalTaxPaise;
    return {
      subtotalPaise,
      cgstPaise,
      sgstPaise,
      igstPaise,
      totalPaise: subtotalPaise + totalTaxPaise,
      isIntra,
    };
  }, [items, activeClient.stateCode]);

  const updateSegmentThumb = useCallback(() => {
    const track = segTrackRef.current;
    const thumb = segThumbRef.current;
    const activeBtn = track?.querySelector<HTMLButtonElement>(`[data-mode="${showcaseMode}"]`);
    if (!track || !thumb || !activeBtn) return;
    thumb.style.width = `${activeBtn.offsetWidth}px`;
    thumb.style.transform = `translateX(${activeBtn.offsetLeft - 3}px)`;
  }, [showcaseMode]);

  useEffect(() => {
    updateSegmentThumb();
    window.addEventListener('resize', updateSegmentThumb, { passive: true });
    return () => window.removeEventListener('resize', updateSegmentThumb);
  }, [updateSegmentThumb]);

  // GSAP + ScrollTrigger choreography
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      gsap.to('#scroll-progress', {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.body,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.08,
        },
      });

      gsap.from('.gsap-hero-line', {
        yPercent: 108,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.from('.gsap-hero-fade', {
        y: 14,
        opacity: 0,
        duration: 0.6,
        stagger: 0.08,
        delay: 0.12,
        ease: 'power3.out',
        clearProps: 'transform',
      });

      gsap.to('#parallax-sheet', {
        y: -18,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.to('#parallax-backing', {
        y: 16,
        ease: 'none',
        scrollTrigger: {
          trigger: '#hero-section',
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });

      gsap.utils.toArray<HTMLElement>('.gsap-hairline').forEach((line) => {
        gsap.fromTo(
          line,
          { scaleX: 0 },
          {
            scaleX: 1,
            duration: 0.8,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: line,
              start: 'top 88%',
              once: true,
            },
          },
        );
      });

      gsap.utils.toArray<HTMLElement>('.gsap-mask').forEach((el) => {
        gsap.from(el, {
          yPercent: 108,
          opacity: 0,
          duration: 0.65,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 86%',
            once: true,
          },
        });
      });

      gsap.utils.toArray<HTMLElement>('.gsap-reveal').forEach((el) => {
        gsap.from(el, {
          y: 16,
          opacity: 0,
          duration: 0.55,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: el,
            start: 'top 88%',
            once: true,
          },
        });
      });
    }, root);

    return () => ctx.revert();
  }, []);

  const copyGstin = () => {
    navigator.clipboard?.writeText('29AABCN4812M1Z2').catch(() => {});
    setCopiedGstin(true);
    if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => setCopiedGstin(false), 1200);
  };

  const updateItem = (id: number, patch: Partial<DemoItem>) => {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };

  const addItem = () => {
    setItems((prev) => {
      const nextId = Math.max(0, ...prev.map((i) => i.id)) + 1;
      return [
        ...prev,
        {
          id: nextId,
          desc: 'Advisory & code review',
          hsn: '998314',
          qty: 1,
          ratePaise: 1500000,
          gstBps: 1800,
        },
      ];
    });
  };

  const removeItem = (id: number) => {
    setItems((prev) => (prev.length > 1 ? prev.filter((item) => item.id !== id) : prev));
  };

  return (
    <div ref={rootRef} className="flex min-h-screen flex-col bg-surface text-ink">
      <div id="scroll-progress" aria-hidden="true" />
      <PrecisionCursor />
      <CommandPalette />

      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <Link
              href="/"
              data-cursor="Home"
              className="group flex shrink-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
            >
              <BrandMark className="h-7 w-7" />
              <span className="text-[14px] font-semibold tracking-[-0.02em] text-ink">
                Invo
              </span>
            </Link>

            <span className="hidden h-4 w-px bg-line md:block" aria-hidden="true" />

            <nav className="hidden items-center gap-1 md:flex" aria-label="Primary">
              <Link
                href="/"
                className="rounded-[7px] bg-paper px-2.5 py-1.5 text-[13px] font-medium text-ink shadow-[var(--shadow-card)]"
              >
                Overview
              </Link>
              <Link
                href="/invoices"
                className="rounded-[7px] px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:text-ink"
              >
                Invoices
              </Link>
              <Link
                href="/clients"
                className="rounded-[7px] px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:text-ink"
              >
                Clients
              </Link>
              <Link
                href="/settings"
                className="rounded-[7px] px-2.5 py-1.5 text-[13px] font-medium text-muted transition-colors duration-150 hover:text-ink"
              >
                Settings
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCommandPalette}
              data-cursor="Commands"
              aria-label="Open command palette"
              className="hidden h-9 items-center gap-2 rounded-[8px] border border-line bg-paper px-2.5 text-[12px] text-muted transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40 sm:inline-flex"
            >
              <span>Search</span>
              <kbd className="mono-num rounded border border-line bg-surface px-1.5 py-0.5 text-[10px] text-ink">
                ⌘K
              </kbd>
            </button>

            <ThemeToggle className="h-9 w-9 rounded-[8px]" />

            <Link
              href="/invoices"
              data-cursor="Open"
              className="inline-flex h-9 items-center gap-2 rounded-[8px] border border-primary bg-primary px-3.5 text-[13px] font-medium text-on-primary shadow-[var(--shadow-card)] transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-primary-hover hover:bg-primary-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
            >
              <span>Open workspace</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* 01 / SPLIT 12-COL HAIRLINE HERO */}
        <section id="hero-section" className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8">
          <div className="border-line lg:border-x">
            <div className="grid grid-cols-1 items-stretch lg:grid-cols-12">
              {/* Left (5 cols) */}
              <div className="flex flex-col justify-between gap-10 border-line py-12 sm:py-16 lg:col-span-5 lg:border-r lg:px-9 lg:py-20">
                <div>
                  <div className="gsap-hero-fade mb-7 flex items-center gap-2.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-paid" />
                    <span className="micro-label">Integer-paise engine</span>
                  </div>

                  <h1 className="font-display text-[50px] leading-[0.98] tracking-[-0.02em] text-ink sm:text-[64px]">
                    <span className="mask-clip">
                      <span className="mask-line gsap-hero-line">Invoices from</span>
                    </span>
                    <span className="mask-clip">
                      <span className="mask-line gsap-hero-line">
                        draft to <em className="italic">paid.</em>
                      </span>
                    </span>
                  </h1>

                  <p className="gsap-hero-fade mt-6 max-w-[38ch] text-[15px] leading-[1.6] text-muted">
                    Draft line items, split CGST, SGST, and IGST in integer paise, and inspect
                    crisp A4 invoices without spreadsheet overhead.
                  </p>

                  <div className="gsap-hero-fade mt-8 flex flex-wrap items-center gap-3">
                    <Link
                      href="/invoices"
                      data-cursor="Launch"
                      className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-primary bg-primary px-4 text-[13px] font-medium text-on-primary shadow-[var(--shadow-card)] transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-primary-hover hover:bg-primary-hover active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                    >
                      <span>Open workspace</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    <a
                      href="#showcase-section"
                      data-cursor="Inspect"
                      className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-line bg-paper px-4 text-[13px] font-medium text-ink shadow-[var(--shadow-card)] transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                    >
                      <span>Interactive preview</span>
                    </a>
                  </div>
                </div>

                <div className="gsap-hero-fade grid grid-cols-3 gap-4 border-t border-line pt-6">
                  <div>
                    <div className="micro-label">Arithmetic</div>
                    <div className="mono-num mt-1 text-[12px] font-medium text-ink">
                      INT64 paise
                    </div>
                  </div>
                  <div>
                    <div className="micro-label">Compliance</div>
                    <div className="mono-num mt-1 text-[12px] font-medium text-ink">
                      GSTIN auto
                    </div>
                  </div>
                  <div>
                    <div className="micro-label">Print &amp; 3D</div>
                    <div className="mono-num mt-1 text-[12px] font-medium text-ink">
                      A4 WebGL/PDF
                    </div>
                  </div>
                </div>
              </div>

              {/* Right (7 cols): Three.js Hairline Drafting Plane + GSAP Paper Parallax */}
              <div
                id="hero-stage-col"
                className="relative flex items-center justify-center overflow-hidden py-10 sm:py-14 lg:col-span-7 lg:px-10 lg:py-16"
              >
                <HeroDraftingPlane />

                <div className="relative z-10 w-full max-w-[540px]">
                  <div
                    id="parallax-backing"
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-[12px] border border-line bg-surface"
                  />

                  <div
                    id="parallax-sheet"
                    data-cursor="Ledger"
                    className="relative overflow-hidden rounded-[12px] border border-line bg-paper"
                  >
                    <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="micro-label">Invoice</span>
                          <span className="mono-num text-[11px] font-medium text-ink">
                            INV-2048
                          </span>
                        </div>
                        <h2 className="mt-1 text-[15px] font-semibold tracking-[-0.015em] text-ink">
                          Northstar Labs Pvt Ltd
                        </h2>
                        <button
                          type="button"
                          onClick={copyGstin}
                          data-cursor="Copy"
                          className="mono-num mt-1 inline-flex items-center gap-1.5 rounded text-[11px] text-muted transition-colors duration-150 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary/40"
                        >
                          <span>GSTIN 29AABCN4812M1Z2</span>
                          <span className="text-[10px] text-subtle">
                            {copiedGstin ? 'Copied' : 'Copy'}
                          </span>
                        </button>
                      </div>
                      <span className="mono-num inline-flex shrink-0 items-center gap-1.5 rounded-full bg-paid-soft px-2.5 py-1 text-[11px] font-medium text-paid">
                        <span className="h-1.5 w-1.5 rounded-full bg-paid" />
                        Paid
                      </span>
                    </div>

                    <div className="divide-y divide-line">
                      <div className="ledger-row flex items-baseline justify-between gap-4 px-5 py-3.5 sm:px-6">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-ink">
                            Design system architecture
                          </div>
                          <div className="mono-num mt-0.5 text-[11px] text-subtle">
                            HSN 998314 · 1 × ₹85,000.00 · 18% GST
                          </div>
                        </div>
                        <div className="mono-num shrink-0 text-[13px] font-medium text-ink">
                          ₹85,000.00
                        </div>
                      </div>
                      <div className="ledger-row flex items-baseline justify-between gap-4 px-5 py-3.5 sm:px-6">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-ink">
                            Frontend implementation sprint
                          </div>
                          <div className="mono-num mt-0.5 text-[11px] text-subtle">
                            HSN 998313 · 1 × ₹40,000.00 · 18% GST
                          </div>
                        </div>
                        <div className="mono-num shrink-0 text-[13px] font-medium text-ink">
                          ₹40,000.00
                        </div>
                      </div>
                    </div>

                    {/* Inline Supply Regime Switcher */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface/70 px-5 py-3 sm:px-6">
                      <span className="micro-label">Supply regime</span>
                      <div className="inline-flex items-center rounded-[7px] border border-line bg-paper p-0.5">
                        <button
                          type="button"
                          onClick={() => setHeroTaxMode('intra')}
                          data-cursor="Switch"
                          className={cn(
                            'mono-num rounded-[5px] px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                            heroTaxMode === 'intra'
                              ? 'bg-primary text-on-primary'
                              : 'text-muted hover:text-ink',
                          )}
                        >
                          Intra-state (29→29)
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeroTaxMode('inter')}
                          data-cursor="Switch"
                          className={cn(
                            'mono-num rounded-[5px] px-2.5 py-1 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                            heroTaxMode === 'inter'
                              ? 'bg-primary text-on-primary'
                              : 'text-muted hover:text-ink',
                          )}
                        >
                          Inter-state (29→27)
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-line border-t border-line text-[12px]">
                      {heroTaxMode === 'intra' ? (
                        <>
                          <div className="flex items-center justify-between px-5 py-2.5 text-muted sm:px-6">
                            <span>CGST (9% · Karnataka)</span>
                            <span className="mono-num font-medium text-ink">₹11,250.00</span>
                          </div>
                          <div className="flex items-center justify-between px-5 py-2.5 text-muted sm:px-6">
                            <span>SGST (9% · Karnataka)</span>
                            <span className="mono-num font-medium text-ink">₹11,250.00</span>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between px-5 py-2.5 text-muted sm:px-6">
                            <span>IGST (18% · Inter-state 29 → 27)</span>
                            <span className="mono-num font-medium text-ink">₹22,500.00</span>
                          </div>
                          <div className="flex items-center justify-between px-5 py-2.5 text-subtle sm:px-6">
                            <span>CGST / SGST split</span>
                            <span className="mono-num">Not applicable</span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="flex items-baseline justify-between gap-4 border-t border-line bg-paper px-5 py-4 sm:px-6">
                      <div>
                        <div className="text-[13px] font-medium text-ink">
                          Total due (incl. 18% GST)
                        </div>
                        <div className="mono-num mt-0.5 text-[10px] text-subtle">
                          Stored in MongoDB as 14750000p (Int64)
                        </div>
                      </div>
                      <div className="mono-num text-[19px] font-semibold tracking-[-0.02em] text-ink">
                        ₹1,47,500.00
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8">
          <div className="hairline-draw gsap-hairline" />
        </div>

        {/* 02 / 3-MODE INTERACTIVE SHOWCASE */}
        <section
          id="showcase-section"
          className="mx-auto max-w-[1180px] scroll-mt-16 px-4 sm:px-6 lg:px-8"
        >
          <div className="border-line py-14 sm:py-20 lg:border-x lg:px-9">
            <div className="mb-9 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div>
                <div className="micro-label gsap-reveal mb-3">Interactive surface</div>
                <h2 className="font-display text-[36px] leading-[1.04] tracking-[-0.02em] text-ink sm:text-[46px]">
                  <span className="mask-clip">
                    <span className="mask-line gsap-mask">
                      Designed for daily billing speed
                    </span>
                  </span>
                </h2>
                <p className="gsap-reveal mt-2.5 max-w-[48ch] text-[14px] text-muted">
                  Edit line items and GST slabs live, verify state-code tax splits, or inspect the
                  always-white A4 sheet in 2D and interactive Three.js 3D.
                </p>
              </div>

              <div className="gsap-reveal max-w-full overflow-x-auto">
                <div
                  ref={segTrackRef}
                  className="seg-track"
                  role="tablist"
                  aria-label="Showcase mode"
                >
                  <div ref={segThumbRef} className="seg-thumb" />
                  <button
                    type="button"
                    role="tab"
                    data-mode="editor"
                    aria-selected={showcaseMode === 'editor'}
                    onClick={() => setShowcaseMode('editor')}
                    data-cursor="Edit"
                    className={cn(
                      'seg-btn inline-flex items-center gap-2 px-3.5 py-2 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                      showcaseMode === 'editor' ? 'text-ink' : 'text-muted',
                    )}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Live editor</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-mode="gst"
                    aria-selected={showcaseMode === 'gst'}
                    onClick={() => setShowcaseMode('gst')}
                    data-cursor="Verify"
                    className={cn(
                      'seg-btn inline-flex items-center gap-2 px-3.5 py-2 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                      showcaseMode === 'gst' ? 'text-ink' : 'text-muted',
                    )}
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    <span>GST breakdown</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    data-mode="print"
                    aria-selected={showcaseMode === 'print'}
                    onClick={() => setShowcaseMode('print')}
                    data-cursor="A4 / 3D"
                    className={cn(
                      'seg-btn inline-flex items-center gap-2 px-3.5 py-2 text-[12px] font-medium focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                      showcaseMode === 'print' ? 'text-ink' : 'text-muted',
                    )}
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print PDF &amp; 3D</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="gsap-reveal overflow-hidden rounded-[12px] border border-line bg-paper">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface/60 px-4 py-3 sm:px-6">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="mono-num text-[11px] font-medium text-ink">INV-2048</span>
                  <span className="h-3 w-px bg-line" />
                  <span className="truncate text-[12px] text-muted">
                    {STUDIO.name} → {activeClient.name}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="mono-num text-[11px] text-subtle">Total:</span>
                  <RollingINR
                    paise={totals.totalPaise}
                    className="text-[12px] font-semibold text-ink"
                  />
                  <span className="mono-num inline-flex items-center gap-1.5 text-[11px] text-paid">
                    <span className="h-1.5 w-1.5 rounded-full bg-paid" />
                    Synced
                  </span>
                </div>
              </div>

              {showcaseMode === 'editor' && (
                <div className="pane-enter grid grid-cols-1 divide-y divide-line lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  <div className="lg:col-span-8">
                    <div className="micro-label grid grid-cols-12 gap-2 border-b border-line bg-surface/40 px-5 py-2.5">
                      <div className="col-span-5">Description</div>
                      <div className="col-span-2 text-right">Qty</div>
                      <div className="col-span-3 text-right">Rate (₹)</div>
                      <div className="col-span-2 text-right">GST</div>
                    </div>
                    <div className="divide-y divide-line">
                      {items.map((item) => (
                        <div
                          key={item.id}
                          className="ledger-row grid grid-cols-12 items-center gap-2 px-5 py-3"
                        >
                          <div className="col-span-5">
                            <input
                              type="text"
                              value={item.desc}
                              onChange={(e) => updateItem(item.id, { desc: e.target.value })}
                              aria-label="Description"
                              className="w-full rounded-[5px] border border-transparent bg-transparent px-2 py-1 text-[13px] font-medium text-ink transition-colors hover:border-line hover:bg-surface focus-visible:border-primary focus-visible:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="number"
                              min={1}
                              max={99}
                              value={item.qty}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  qty: Math.max(1, Number(e.target.value) || 1),
                                })
                              }
                              aria-label="Quantity"
                              className="mono-num w-full rounded-[5px] border border-transparent bg-transparent px-2 py-1 text-right text-[13px] text-ink transition-colors hover:border-line hover:bg-surface focus-visible:border-primary focus-visible:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                            />
                          </div>
                          <div className="col-span-3">
                            <input
                              type="number"
                              min={0}
                              step={500}
                              value={Math.round(item.ratePaise / 100)}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  ratePaise: Math.max(
                                    0,
                                    Math.round((Number(e.target.value) || 0) * 100),
                                  ),
                                })
                              }
                              aria-label="Rate in INR"
                              className="mono-num w-full rounded-[5px] border border-transparent bg-transparent px-2 py-1 text-right text-[13px] text-ink transition-colors hover:border-line hover:bg-surface focus-visible:border-primary focus-visible:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                            />
                          </div>
                          <div className="col-span-2 flex items-center justify-end gap-1">
                            <select
                              value={item.gstBps}
                              onChange={(e) =>
                                updateItem(item.id, { gstBps: Number(e.target.value) })
                              }
                              aria-label="GST rate"
                              className="mono-num rounded-[5px] border border-transparent bg-transparent px-1.5 py-1 text-[12px] text-ink transition-colors hover:border-line hover:bg-surface focus-visible:border-primary focus-visible:bg-paper focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40"
                            >
                              <option value={1800}>18%</option>
                              <option value={1200}>12%</option>
                              <option value={500}>5%</option>
                              <option value={0}>0%</option>
                            </select>
                            {items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeItem(item.id)}
                                aria-label="Remove item"
                                className="inline-flex h-6 w-6 items-center justify-center rounded-[5px] text-[14px] text-subtle hover:bg-surface hover:text-ink"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-5 py-3.5">
                      <button
                        type="button"
                        onClick={addItem}
                        data-cursor="Add row"
                        className="text-[12px] font-medium text-ink underline-offset-4 hover:underline"
                      >
                        + Add line item
                      </button>
                      <span className="micro-label">
                        Edit rate or slab to trigger GSAP paise counter
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-6 bg-surface/30 p-5 sm:p-6 lg:col-span-4">
                    <div className="space-y-3 text-[13px]">
                      <div className="micro-label">Live paise summary</div>
                      <div className="flex justify-between text-muted">
                        <span>Taxable value</span>
                        <RollingINR
                          paise={totals.subtotalPaise}
                          className="font-medium text-ink"
                        />
                      </div>
                      {totals.isIntra ? (
                        <>
                          <div className="flex justify-between text-muted">
                            <span>CGST (Half)</span>
                            <RollingINR paise={totals.cgstPaise} className="text-ink" />
                          </div>
                          <div className="flex justify-between text-muted">
                            <span>SGST (Half)</span>
                            <RollingINR paise={totals.sgstPaise} className="text-ink" />
                          </div>
                        </>
                      ) : (
                        <div className="flex justify-between text-muted">
                          <span>IGST (Inter-state)</span>
                          <RollingINR paise={totals.igstPaise} className="text-ink" />
                        </div>
                      )}
                      <div className="flex items-baseline justify-between border-t border-line pt-3">
                        <span className="font-medium text-ink">Total due</span>
                        <RollingINR
                          paise={totals.totalPaise}
                          className="text-[18px] font-semibold text-ink"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-line pt-4">
                      <span className="mono-num text-[11px] text-subtle">
                        {totals.totalPaise}p Int64
                      </span>
                      <Link
                        href="/invoices/new"
                        className="text-[12px] font-medium text-ink underline-offset-4 hover:underline"
                      >
                        Full workspace →
                      </Link>
                    </div>
                  </div>
                </div>
              )}

              {showcaseMode === 'gst' && (
                <div className="pane-enter grid grid-cols-1 divide-y divide-line lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  <div className="space-y-5 p-5 sm:p-6 lg:col-span-5">
                    <div>
                      <div className="micro-label mb-2">Origin studio</div>
                      <div className="rounded-[8px] border border-line bg-surface/40 p-3.5">
                        <div className="text-[13px] font-medium text-ink">{STUDIO.name}</div>
                        <div className="mono-num mt-0.5 text-[11px] text-muted">
                          {STUDIO.gstin} · State {STUDIO.stateCode} ({STUDIO.stateName})
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="micro-label mb-2">Select client GSTIN</div>
                      <div className="space-y-1.5">
                        {DEMO_CLIENTS.map((client) => {
                          const active = client.id === activeClient.id;
                          const same = client.stateCode === STUDIO.stateCode;
                          return (
                            <button
                              key={client.id}
                              type="button"
                              onClick={() => setClientId(client.id)}
                              data-cursor="Switch"
                              className={cn(
                                'flex w-full items-center justify-between gap-3 rounded-[8px] border px-3.5 py-2.5 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                                active
                                  ? 'border-ink bg-surface'
                                  : 'border-line bg-paper hover:border-line-strong',
                              )}
                            >
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-medium text-ink">
                                  {client.name}
                                </div>
                                <div className="mono-num text-[11px] text-subtle">
                                  {client.gstin} · {client.stateName}
                                </div>
                              </div>
                              <span
                                className={cn(
                                  'mono-num shrink-0 rounded-full px-2 py-0.5 text-[10px]',
                                  same
                                    ? 'bg-paid-soft text-paid'
                                    : 'border border-line bg-surface text-muted',
                                )}
                              >
                                {same ? 'Intra' : 'Inter'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col justify-between gap-6 p-5 sm:p-6 lg:col-span-7">
                    <div>
                      <div className="flex items-center justify-between gap-3 border-b border-line pb-4">
                        <div>
                          <div className="micro-label">Resolved tax rule</div>
                          <div className="mt-1 text-[15px] font-semibold text-ink">
                            {totals.isIntra
                              ? `Intra-state (${STUDIO.stateCode} → ${activeClient.stateCode})`
                              : `Inter-state (${STUDIO.stateCode} → ${activeClient.stateCode})`}
                          </div>
                        </div>
                        <span className="mono-num rounded-full bg-paid-soft px-2.5 py-1 text-[11px] font-medium text-paid">
                          {totals.isIntra ? 'CGST + SGST' : 'IGST'}
                        </span>
                      </div>

                      <div className="mt-2 divide-y divide-line text-[13px]">
                        <div className="flex justify-between py-3">
                          <span className="text-muted">Taxable base value</span>
                          <span className="mono-num font-medium text-ink">
                            {formatMoney(totals.subtotalPaise)}
                          </span>
                        </div>
                        <div
                          className={cn(
                            'flex justify-between py-3',
                            !totals.isIntra && 'opacity-45',
                          )}
                        >
                          <span className="text-muted">Central GST (CGST)</span>
                          <span className="mono-num font-medium text-ink">
                            {formatMoney(totals.cgstPaise)}
                          </span>
                        </div>
                        <div
                          className={cn(
                            'flex justify-between py-3',
                            !totals.isIntra && 'opacity-45',
                          )}
                        >
                          <span className="text-muted">State GST (SGST)</span>
                          <span className="mono-num font-medium text-ink">
                            {formatMoney(totals.sgstPaise)}
                          </span>
                        </div>
                        <div
                          className={cn('flex justify-between py-3', totals.isIntra && 'opacity-45')}
                        >
                          <span className="text-muted">Integrated GST (IGST)</span>
                          <span className="mono-num font-medium text-ink">
                            {formatMoney(totals.igstPaise)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between border-t border-line pt-4">
                      <div>
                        <div className="text-[13px] font-medium text-ink">
                          Invoice grand total
                        </div>
                        <div className="mono-num text-[11px] text-subtle">
                          Exact integer paise · GSTR-1 compliant
                        </div>
                      </div>
                      <div className="mono-num text-[20px] font-semibold text-ink">
                        {formatMoney(totals.totalPaise)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {showcaseMode === 'print' && (
                <div className="pane-enter drafting-mat p-5 sm:p-8">
                  <div className="mx-auto mb-5 flex max-w-[680px] flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="micro-label text-ink">A4 210 × 297mm</span>
                      <span className="h-3 w-px bg-line-strong" />
                      <span className="mono-num text-[11px] text-muted">
                        {printViewMode === '3d'
                          ? 'Drag sheet to inspect matte paper in Three.js'
                          : 'Always #FFFFFF paper in light & dark themes'}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex rounded-[7px] border border-line bg-paper p-0.5">
                        {(['fit', '100', '3d'] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setPrintViewMode(mode)}
                            data-cursor={mode === '3d' ? 'Drag 3D' : mode}
                            className={cn(
                              'mono-num rounded-[5px] px-2.5 py-1 text-[11px] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40',
                              printViewMode === mode
                                ? 'bg-primary text-on-primary'
                                : 'text-muted hover:text-ink',
                            )}
                          >
                            {mode === 'fit' ? 'Fit' : mode === '100' ? '100%' : '3D Sheet'}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        data-cursor="Print"
                        className="h-7 rounded-[7px] border border-primary bg-primary px-3 text-[11px] font-medium text-on-primary transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-[0.97]"
                      >
                        Print / PDF
                      </button>
                    </div>
                  </div>

                  {printViewMode === '3d' ? (
                    <PaperSheet3D
                      invoiceNumber="INV-2048"
                      issueDate="14 Dec 2026"
                      studioName={STUDIO.name}
                      studioGstin={STUDIO.gstin}
                      studioCity={STUDIO.city}
                      studioStateCode={STUDIO.stateCode}
                      clientName={activeClient.name}
                      clientGstin={activeClient.gstin}
                      clientCity={activeClient.city}
                      clientStateCode={activeClient.stateCode}
                      clientStateName={activeClient.stateName}
                      status="Paid"
                      items={items}
                      subtotalPaise={totals.subtotalPaise}
                      cgstPaise={totals.cgstPaise}
                      sgstPaise={totals.sgstPaise}
                      igstPaise={totals.igstPaise}
                      totalPaise={totals.totalPaise}
                      isIntra={totals.isIntra}
                      bankName={STUDIO.bankName}
                      accountNo={STUDIO.accountNo}
                      ifsc={STUDIO.ifsc}
                      upiId={STUDIO.upiId}
                    />
                  ) : (
                    <div
                      className={cn(
                        'mx-auto transition-[max-width] duration-250 ease-[var(--ease-out)]',
                        printViewMode === '100' ? 'max-w-[680px]' : 'max-w-[540px]',
                      )}
                    >
                      <div
                        data-cursor="A4 Sheet"
                        className="a4-paper rounded-[3px] p-6 text-[12px] sm:p-9"
                      >
                        <span className="crop-mark crop-tl" aria-hidden="true" />
                        <span className="crop-mark crop-tr" aria-hidden="true" />
                        <span className="crop-mark crop-bl" aria-hidden="true" />
                        <span className="crop-mark crop-br" aria-hidden="true" />

                        <div className="flex items-start justify-between gap-4 border-b border-[#E4E0D8] pb-5">
                          <div>
                            <div className="text-[14px] font-semibold tracking-[-0.015em] text-[#141413]">
                              {STUDIO.name}
                            </div>
                            <div className="mono-num mt-1 text-[10px] text-[#6B6860]">
                              GSTIN {STUDIO.gstin} · {STUDIO.city} ({STUDIO.stateCode})
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="mono-num text-[12px] font-semibold text-[#141413]">
                              INV-2048
                            </div>
                            <div className="mono-num mt-1 text-[10px] text-[#6B6860]">
                              Issued 14 Dec 2026
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap justify-between gap-3 border-b border-[#E4E0D8] py-4">
                          <div>
                            <div className="mono-num text-[10px] text-[#8C8981]">Billed to</div>
                            <div className="mt-0.5 font-medium text-[#141413]">
                              {activeClient.name}
                            </div>
                            <div className="mono-num text-[10px] text-[#6B6860]">
                              GSTIN {activeClient.gstin} · {activeClient.city} (
                              {activeClient.stateCode})
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="mono-num text-[10px] text-[#8C8981]">
                              Place of supply
                            </div>
                            <div className="mono-num mt-0.5 text-[11px] font-medium text-[#141413]">
                              {activeClient.stateCode} — {activeClient.stateName}
                            </div>
                            <div className="mono-num mt-1 inline-flex items-center gap-1 text-[10px] text-[#2B6B4F]">
                              <Check className="h-3 w-3" />
                              Paid
                            </div>
                          </div>
                        </div>

                        <div className="mt-2">
                          {items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-baseline justify-between gap-4 border-b border-[#EAE7DF] py-2.5"
                            >
                              <div className="min-w-0">
                                <div className="font-medium text-[#141413]">{item.desc}</div>
                                <div className="mono-num mt-0.5 text-[10px] text-[#7A7770]">
                                  HSN {item.hsn} · Qty {item.qty} × {formatMoney(item.ratePaise)} ·
                                  GST {item.gstBps / 100}%
                                </div>
                              </div>
                              <div className="mono-num shrink-0 font-medium text-[#141413]">
                                {formatMoney(Math.round(item.qty * item.ratePaise))}
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="ml-auto mt-5 max-w-[270px] space-y-1.5 text-[11px]">
                          <div className="flex justify-between text-[#5C5A54]">
                            <span>Taxable value</span>
                            <span className="mono-num text-[#141413]">
                              {formatMoney(totals.subtotalPaise)}
                            </span>
                          </div>
                          {totals.isIntra ? (
                            <>
                              <div className="flex justify-between text-[#5C5A54]">
                                <span>CGST</span>
                                <span className="mono-num text-[#141413]">
                                  {formatMoney(totals.cgstPaise)}
                                </span>
                              </div>
                              <div className="flex justify-between text-[#5C5A54]">
                                <span>SGST</span>
                                <span className="mono-num text-[#141413]">
                                  {formatMoney(totals.sgstPaise)}
                                </span>
                              </div>
                            </>
                          ) : (
                            <div className="flex justify-between text-[#5C5A54]">
                              <span>IGST (Inter-state)</span>
                              <span className="mono-num text-[#141413]">
                                {formatMoney(totals.igstPaise)}
                              </span>
                            </div>
                          )}
                          <div className="mt-2 flex items-baseline justify-between border-t border-[#141413] pt-2.5">
                            <span className="font-semibold text-[#141413]">Total due</span>
                            <span className="mono-num text-[15px] font-semibold text-[#141413]">
                              {formatMoney(totals.totalPaise)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8">
          <div className="hairline-draw gsap-hairline" />
        </div>

        {/* 03 / 3-COLUMN HAIRLINE SPEC LEDGER */}
        <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8">
          <div className="border-line lg:border-x">
            <div className="grid grid-cols-1 divide-y divide-line md:grid-cols-3 md:divide-x md:divide-y-0">
              <article className="gsap-reveal group p-7 transition-colors duration-200 hover:bg-paper/60 sm:p-9">
                <div className="mb-6 flex items-center justify-between">
                  <span className="micro-label text-ink">INT64 paise</span>
                  <span className="mono-num text-[11px] text-subtle transition-colors group-hover:text-ink">
                    0.00 drift
                  </span>
                </div>
                <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                  Shared integer-paise engine
                </h3>
                <p className="mt-2.5 text-[13px] leading-[1.6] text-muted">
                  Every line item, pre-tax discount, and GST slab runs through shared TypeScript
                  integer-paise arithmetic across React and Express.
                </p>
                <div className="mono-num mt-6 flex items-center justify-between border-t border-line pt-4 text-[11px] text-subtle">
                  <span>1,47,500.00 INR</span>
                  <span className="text-ink">14750000p</span>
                </div>
              </article>

              <article className="gsap-reveal group p-7 transition-colors duration-200 hover:bg-paper/60 sm:p-9">
                <div className="mb-6 flex items-center justify-between">
                  <span className="micro-label text-ink">GSTIN auto-split</span>
                  <span className="mono-num text-[11px] text-paid">GSTR-1 ready</span>
                </div>
                <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                  GST-aware by default
                </h3>
                <p className="mt-2.5 text-[13px] leading-[1.6] text-muted">
                  Intra-state CGST + SGST and inter-state IGST resolve automatically from 2-digit
                  GSTIN prefixes, with one-click monthly GSTR-1 CSV export.
                </p>
                <div className="mono-num mt-6 flex items-center justify-between border-t border-line pt-4 text-[11px] text-subtle">
                  <span>29 → 29 · CGST+SGST</span>
                  <span className="text-ink">29 → 27 · IGST</span>
                </div>
              </article>

              <article className="gsap-reveal group p-7 transition-colors duration-200 hover:bg-paper/60 sm:p-9">
                <div className="mb-6 flex items-center justify-between">
                  <span className="micro-label text-ink">A4 &amp; Three.js</span>
                  <span className="mono-num text-[11px] text-subtle transition-colors group-hover:text-ink">
                    210 × 297mm
                  </span>
                </div>
                <h3 className="text-[16px] font-semibold tracking-[-0.015em] text-ink">
                  Print-ready white paper
                </h3>
                <p className="mt-2.5 text-[13px] leading-[1.6] text-muted">
                  Invoices stay crisp on #FFFFFF paper in light and dark themes, paired with
                  shareable /p/:token client links and tactile 3D inspection.
                </p>
                <div className="mono-num mt-6 flex items-center justify-between border-t border-line pt-4 text-[11px] text-subtle">
                  <span>Color profile</span>
                  <span className="text-ink">#FFFFFF Paper</span>
                </div>
              </article>
            </div>
          </div>
        </section>

        <div className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8">
          <div className="hairline-draw gsap-hairline" />
        </div>

        {/* Bottom Conversion Strip */}
        <section className="mx-auto max-w-[1180px] px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 border-line py-12 sm:flex-row sm:items-center sm:py-16 lg:border-x lg:px-9">
            <div className="gsap-reveal">
              <div className="micro-label mb-2">Press ⌘K anywhere</div>
              <p className="font-display text-[30px] leading-[1.08] text-ink sm:text-[36px]">
                Draft, verify GST, and ship your next invoice.
              </p>
            </div>
            <div className="gsap-reveal flex flex-wrap items-center gap-3">
              <Link
                href="/invoices"
                className="inline-flex h-10 items-center rounded-[8px] border border-line bg-paper px-4 text-[13px] font-medium text-ink shadow-[var(--shadow-card)] transition-[border-color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface active:scale-[0.97]"
              >
                View ledger
              </Link>
              <Link
                href="/invoices/new"
                data-cursor="Create"
                className="inline-flex h-10 items-center gap-2 rounded-[8px] border border-primary bg-primary px-4 text-[13px] font-medium text-on-primary shadow-[var(--shadow-card)] transition-[background-color,border-color,transform] duration-150 ease-[var(--ease-out)] hover:border-primary-hover hover:bg-primary-hover active:scale-[0.97]"
              >
                <span>New invoice</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-paper/60">
        <div className="mx-auto flex max-w-[1180px] flex-col items-center justify-between gap-3 px-4 py-6 text-[12px] text-subtle sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} Invo · GST-ready invoicing</p>
          <div className="flex items-center gap-5">
            <Link href="/invoices" className="transition-colors duration-150 hover:text-ink">
              Invoices
            </Link>
            <Link href="/clients" className="transition-colors duration-150 hover:text-ink">
              Clients
            </Link>
            <Link href="/settings" className="transition-colors duration-150 hover:text-ink">
              Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
