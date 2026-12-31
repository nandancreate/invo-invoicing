'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import gsap from 'gsap';
import { FormBanner } from '@/components/auth/auth-heading';
import { useAuth } from '@/components/auth-provider';
import { BrandMark } from '@/components/brand-mark';
import { GSTIN_REGEX, detectStateFromGstin } from '@/components/clients/client-form-modal';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { apiFetch, ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/forms';
import { settingsStudioSchema, type SettingsStudioValues } from '@/lib/schemas';
import type { PaymentTerms, User } from '@/types';

const HeroDraftingPlane = dynamic(
  () => import('@/components/three/hero-drafting-plane').then((m) => m.HeroDraftingPlane),
  { ssr: false },
);

const FIELD_MAP: Record<string, keyof SettingsStudioValues> = {
  name: 'name',
  'business.name': 'businessName',
  'business.email': 'businessEmail',
  'business.phone': 'phone',
  'business.address': 'address',
  'business.website': 'website',
  'business.gstin': 'gstin',
  'business.signature': 'signature',
  'bank.accountName': 'accountName',
  'bank.bankName': 'bankName',
  'bank.accountNumber': 'accountNumber',
  'bank.ifsc': 'ifsc',
  'bank.upiId': 'upiId',
  'defaults.invoicePrefix': 'invoicePrefix',
  'defaults.paymentTerms': 'paymentTerms',
  'defaults.defaultGstRate': 'defaultGstRate',
};

const SECTION_TABS = [
  { id: 'sec-business', label: 'Business profile' },
  { id: 'sec-bank', label: 'Bank & UPI' },
  { id: 'sec-numbering', label: 'Invoice defaults' },
] as const;

type SectionId = (typeof SECTION_TABS)[number]['id'];

function userToFormValues(user: User): SettingsStudioValues {
  const gstRate = user.defaults?.defaultGstRate;
  const normalizedGstRate: 0 | 5 | 12 | 18 =
    gstRate === 0 || gstRate === 5 || gstRate === 12 || gstRate === 18 ? gstRate : 18;
  const terms = user.defaults?.paymentTerms;
  const normalizedTerms: PaymentTerms =
    terms === 'Net 7' || terms === 'Net 14' || terms === 'Net 30' ? terms : 'Net 14';

  return {
    name: user.name ?? '',
    businessName: user.business?.name ?? '',
    businessEmail: user.business?.email ?? '',
    phone: user.business?.phone ?? '',
    address: user.business?.address ?? '',
    website: user.business?.website ?? '',
    gstin: user.business?.gstin ?? '',
    signature: user.business?.signature ?? '',
    accountName: user.bank?.accountName ?? '',
    bankName: user.bank?.bankName ?? '',
    accountNumber: user.bank?.accountNumber ?? '',
    ifsc: user.bank?.ifsc ?? '',
    upiId: user.bank?.upiId ?? '',
    invoicePrefix: user.defaults?.invoicePrefix ?? 'INV',
    paymentTerms: normalizedTerms,
    defaultGstRate: normalizedGstRate,
  };
}

const fieldClassName =
  'w-full rounded-[7px] border border-line bg-paper px-3 py-2 text-[13px] text-ink placeholder:text-subtle transition-[border-color,background-color] duration-150 hover:border-line-strong focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40';

const monoFieldClassName =
  'mono-num w-full rounded-[7px] border border-line bg-paper px-3 py-2 text-[12.5px] text-ink placeholder:text-subtle transition-[border-color,background-color] duration-150 hover:border-line-strong focus:border-ink focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary/40';

export function SettingsView() {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const rootRef = useRef<HTMLDivElement>(null);
  const tabStripRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<Record<SectionId, HTMLButtonElement | null>>({
    'sec-business': null,
    'sec-bank': null,
    'sec-numbering': null,
  });

  const [banner, setBanner] = useState('');
  const [activeTab, setActiveTab] = useState<SectionId>('sec-business');
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const form = useForm<SettingsStudioValues>({
    resolver: zodResolver(settingsStudioSchema),
    defaultValues: {
      name: '',
      businessName: '',
      businessEmail: '',
      phone: '',
      address: '',
      website: '',
      gstin: '',
      signature: '',
      accountName: '',
      bankName: '',
      accountNumber: '',
      ifsc: '',
      upiId: '',
      invoicePrefix: 'INV',
      paymentTerms: 'Net 14',
      defaultGstRate: 18,
    },
  });

  const {
    formState: { isDirty, errors },
  } = form;

  const watched = useWatch({ control: form.control });

  useEffect(() => {
    if (!user) return;
    form.reset(userToFormValues(user));
  }, [user, form]);

  const updateIndicator = useCallback((id: SectionId) => {
    const btn = tabRefs.current[id];
    if (!btn) return;
    setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth, ready: true });
  }, []);

  useEffect(() => {
    updateIndicator(activeTab);
    const onResize = () => updateIndicator(activeTab);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [activeTab, updateIndicator]);

  useEffect(() => {
    const container = rootRef.current;
    if (!container) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = gsap.context(() => {
      gsap.from('.gsap-settings-line', {
        yPercent: 108,
        opacity: 0,
        duration: 0.62,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.from('.gsap-settings-fade', {
        y: 10,
        opacity: 0,
        duration: 0.45,
        stagger: 0.06,
        delay: 0.06,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });
      gsap.fromTo(
        '.gsap-settings-hairline',
        { scaleX: 0 },
        { scaleX: 1, duration: 0.72, ease: 'power3.out', clearProps: 'transform' },
      );
    }, container);

    return () => ctx.revert();
  }, []);

  const saveSettings = useMutation({
    mutationFn: (values: SettingsStudioValues) =>
      apiFetch<{ user: User }>('/api/me', {
        method: 'PATCH',
        body: {
          name: values.name,
          business: {
            name: values.businessName,
            email: values.businessEmail,
            phone: values.phone,
            address: values.address,
            website: values.website,
            gstin: values.gstin.trim().toUpperCase(),
            signature: values.signature,
          },
          bank: {
            accountName: values.accountName,
            bankName: values.bankName,
            accountNumber: values.accountNumber,
            ifsc: values.ifsc.trim().toUpperCase(),
            upiId: values.upiId,
          },
          defaults: {
            invoicePrefix: values.invoicePrefix.trim().toUpperCase() || 'INV',
            paymentTerms: values.paymentTerms,
            defaultGstRate: values.defaultGstRate,
          },
        },
      }),
    onSuccess: (data) => {
      setUser(data.user);
      form.reset(userToFormValues(data.user));
      setBanner('');
      toast({
        title: 'Settings saved',
        description: 'Synced to A4 templates and invoice defaults.',
        variant: 'success',
      });
    },
    onError: (error) => {
      let matched = false;
      if (error instanceof ApiError && Array.isArray(error.details)) {
        for (const detail of error.details) {
          const mapped = FIELD_MAP[detail.path];
          if (mapped) {
            form.setError(mapped, { type: 'server', message: detail.message });
            matched = true;
          }
        }
      }
      setBanner(matched ? 'Check the highlighted fields.' : errorMessage(error));
    },
  });

  const submitForm = useCallback(() => {
    void form.handleSubmit((values) => {
      setBanner('');
      saveSettings.mutate(values);
    })();
  }, [form, saveSettings]);

  const handleDiscard = useCallback(() => {
    if (!user) return;
    form.reset(userToFormValues(user));
    setBanner('');
    toast({ title: 'Changes discarded', description: 'Reverted to last saved settings.' });
  }, [user, form, toast]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        if (!saveSettings.isPending) {
          submitForm();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saveSettings.isPending, submitForm]);

  const gstin = (watched.gstin ?? '').trim().toUpperCase();
  const hasGstin = gstin.length > 0;
  const gstinValid = GSTIN_REGEX.test(gstin);
  const detectedState = useMemo(() => detectStateFromGstin(gstin), [gstin]);

  const previewStudio = (watched.businessName ?? '').trim() || 'Studio Name';
  const previewContact = [(watched.businessEmail ?? '').trim(), (watched.phone ?? '').trim()]
    .filter(Boolean)
    .join(' · ');
  const previewPrefix = ((watched.invoicePrefix ?? 'INV').trim() || 'INV').toUpperCase();
  const previewTerms = watched.paymentTerms ?? 'Net 14';
  const previewGstRate = watched.defaultGstRate ?? 18;
  const previewBankLine = [
    (watched.bankName ?? '').trim() || 'Bank name',
    (watched.accountNumber ?? '').trim() ? `A/C ${(watched.accountNumber ?? '').trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const previewIfscUpi = [
    (watched.ifsc ?? '').trim() ? `IFSC ${(watched.ifsc ?? '').trim().toUpperCase()}` : '',
    (watched.upiId ?? '').trim() ? `UPI: ${(watched.upiId ?? '').trim()}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const previewSignature =
    (watched.signature ?? '').trim() || (watched.name ?? '').trim() || 'Authorised';

  const jumpToSection = (id: SectionId) => {
    setActiveTab(id);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({
      behavior: reduced ? 'auto' : 'smooth',
      block: 'start',
    });
  };

  if (!user) return null;

  return (
    <div ref={rootRef} className="ledger-in">
      {/* Editorial Title Band + Subtle Right-Masked Three.js Drafting Plane */}
      <section className="relative flex flex-col justify-between gap-5 overflow-hidden pb-6 pt-1 sm:flex-row sm:items-end">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 hidden w-[56%] overflow-hidden opacity-75 [mask-image:radial-gradient(ellipse_at_70%_50%,#000_25%,transparent_75%)] md:block"
        >
          <HeroDraftingPlane />
        </div>

        <div className="relative z-10">
          <div className="gsap-settings-fade mb-2.5 flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-paid" />
            <span className="micro-label">Studio Configuration · Origin GSTIN &amp; Settlement</span>
          </div>
          <h1 className="font-display text-[44px] leading-[1.08] tracking-[-0.02em] text-ink sm:text-[52px]">
            <span className="mask-clip">
              <span className="mask-line gsap-settings-line">Settings</span>
            </span>
          </h1>
          <div className="gsap-settings-fade mono-num mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px] text-muted">
            <span className="text-ink">
              {detectedState
                ? `Origin: ${detectedState.name} (${detectedState.code})`
                : 'Origin state: Not set'}
            </span>
            <span className="text-line-strong">/</span>
            {!hasGstin ? (
              <span className="text-subtle">Unregistered</span>
            ) : gstinValid ? (
              <span className="text-paid">GSTIN verified</span>
            ) : (
              <span className="text-overdue">Check GSTIN format</span>
            )}
            <span className="text-line-strong">/</span>
            <span className={cn(isDirty ? 'font-medium text-ink' : 'text-muted')}>
              {isDirty ? 'Unsaved changes' : 'All changes synced'}
            </span>
          </div>
        </div>

        {/* Unified Save Bar */}
        <div className="gsap-settings-fade relative z-10 flex items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!isDirty || saveSettings.isPending}
            onClick={handleDiscard}
            data-cursor="Revert"
          >
            Discard
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            loading={saveSettings.isPending}
            onClick={submitForm}
            data-cursor="Save"
          >
            <span>Save settings</span>
            <kbd className="mono-num ml-1 hidden text-[10px] opacity-65 sm:inline">⌘S</kbd>
          </Button>
        </div>
      </section>

      <div className="hairline-draw gsap-settings-hairline" />

      {/* Flush Underline Sub-Navigation */}
      <div className="overflow-x-auto border-b border-line">
        <div ref={tabStripRef} className="tab-strip gap-2" role="tablist" aria-label="Settings sections">
          {indicator.ready && (
            <div
              className="tab-indicator"
              aria-hidden="true"
              style={{
                width: `${indicator.width}px`,
                transform: `translateX(${indicator.left}px)`,
              }}
            />
          )}
          {SECTION_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => jumpToSection(tab.id)}
                className={cn(
                  'relative whitespace-nowrap px-2.5 py-3 text-[12.5px] font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-primary/40',
                  active ? 'text-ink' : 'text-muted hover:text-ink',
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Flush 12-Column Split: Left Architectural Spec Form | Right Live A4 Proof */}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submitForm();
        }}
        noValidate
        className="grid grid-cols-1 items-stretch border-b border-line xl:grid-cols-12"
      >
        {/* Left (7 cols): Flush Hairline-Divided Specification Rows */}
        <div className="divide-y divide-line xl:col-span-7 xl:border-r xl:border-line">
          {banner && (
            <div className="px-4 py-4 sm:px-6">
              <FormBanner message={banner} />
            </div>
          )}

          {/* SECTION 01: Business Profile */}
          <section id="sec-business" className="scroll-mt-24 px-1 py-7 sm:px-6 sm:py-8">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <div className="micro-label text-ink">Business Profile</div>
                <p className="mt-1 text-[12.5px] text-muted">
                  Shown in the invoice header, public portal, and PDF footer.
                </p>
              </div>
              {hasGstin && (
                <span
                  className={cn(
                    'mono-num inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium',
                    gstinValid ? 'text-paid' : 'text-overdue',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-[5px] w-[5px] rounded-[1px]',
                      gstinValid ? 'bg-paid' : 'bg-overdue',
                    )}
                  />
                  <span>{gstinValid ? 'GSTIN verified' : 'Invalid format'}</span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
              <div>
                <label htmlFor="st-owner" className="micro-label mb-1.5 block">
                  Your name <span className="text-overdue">*</span>
                </label>
                <input
                  id="st-owner"
                  type="text"
                  autoComplete="name"
                  className={fieldClassName}
                  aria-invalid={Boolean(errors.name)}
                  {...form.register('name')}
                />
                {errors.name?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.name.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-studio" className="micro-label mb-1.5 block">
                  Studio / business name
                </label>
                <input
                  id="st-studio"
                  type="text"
                  placeholder="Paper Kite Studio"
                  className={fieldClassName}
                  aria-invalid={Boolean(errors.businessName)}
                  {...form.register('businessName')}
                />
                {errors.businessName?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.businessName.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-email" className="micro-label mb-1.5 block">
                  Business email
                </label>
                <input
                  id="st-email"
                  type="email"
                  placeholder="hello@paperkite.studio"
                  className={monoFieldClassName}
                  aria-invalid={Boolean(errors.businessEmail)}
                  {...form.register('businessEmail')}
                />
                {errors.businessEmail?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.businessEmail.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-phone" className="micro-label mb-1.5 block">
                  Phone
                </label>
                <input
                  id="st-phone"
                  type="text"
                  placeholder="+91 98450 11223"
                  className={monoFieldClassName}
                  aria-invalid={Boolean(errors.phone)}
                  {...form.register('phone')}
                />
                {errors.phone?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.phone.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-website" className="micro-label mb-1.5 block">
                  Website
                </label>
                <input
                  id="st-website"
                  type="text"
                  placeholder="paperkite.studio"
                  className={monoFieldClassName}
                  aria-invalid={Boolean(errors.website)}
                  {...form.register('website')}
                />
                {errors.website?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.website.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-gstin" className="micro-label mb-1.5 block">
                  Origin GSTIN (15 chars)
                </label>
                <input
                  id="st-gstin"
                  type="text"
                  maxLength={15}
                  placeholder="29ABCDE1234F1Z5"
                  className={cn(monoFieldClassName, 'uppercase')}
                  aria-invalid={Boolean(errors.gstin)}
                  {...form.register('gstin')}
                />
                {errors.gstin?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.gstin.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="st-address" className="micro-label mb-1.5 block">
                  Billing address
                </label>
                <textarea
                  id="st-address"
                  rows={3}
                  placeholder={'4th Floor, 12 Indiranagar 100ft Road\nBengaluru, Karnataka 560038'}
                  className={cn(fieldClassName, 'leading-relaxed')}
                  aria-invalid={Boolean(errors.address)}
                  {...form.register('address')}
                />
                {errors.address?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.address.message}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="st-sig" className="micro-label mb-1.5 block">
                  Authorised signature
                </label>
                <input
                  id="st-sig"
                  type="text"
                  placeholder="Aarav Mehta"
                  className={fieldClassName}
                  aria-invalid={Boolean(errors.signature)}
                  {...form.register('signature')}
                />
                <p className="mt-1.5 text-[11.5px] text-subtle">
                  Defaults onto new invoices when a per-invoice signature is not set.
                </p>
                {errors.signature?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.signature.message}</p>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 02: Bank & Payment Settlement */}
          <section id="sec-bank" className="scroll-mt-24 px-1 py-7 sm:px-6 sm:py-8">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div>
                <div className="micro-label text-ink">Bank &amp; Payment</div>
                <p className="mt-1 text-[12.5px] text-muted">
                  Printed in the settlement footer of every A4 invoice PDF.
                </p>
              </div>
              <span className="mono-num shrink-0 text-[10.5px] text-subtle">
                NEFT · RTGS · UPI
              </span>
            </div>

            <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label htmlFor="st-acc-name" className="micro-label mb-1.5 block">
                  Account name
                </label>
                <input
                  id="st-acc-name"
                  type="text"
                  placeholder="Paper Kite Studio"
                  className={fieldClassName}
                  aria-invalid={Boolean(errors.accountName)}
                  {...form.register('accountName')}
                />
                {errors.accountName?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.accountName.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-bank" className="micro-label mb-1.5 block">
                  Bank name
                </label>
                <input
                  id="st-bank"
                  type="text"
                  placeholder="HDFC Bank"
                  className={fieldClassName}
                  aria-invalid={Boolean(errors.bankName)}
                  {...form.register('bankName')}
                />
                {errors.bankName?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.bankName.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-ifsc" className="micro-label mb-1.5 block">
                  IFSC code
                </label>
                <input
                  id="st-ifsc"
                  type="text"
                  placeholder="HDFC0001234"
                  className={cn(monoFieldClassName, 'uppercase')}
                  aria-invalid={Boolean(errors.ifsc)}
                  {...form.register('ifsc')}
                />
                {errors.ifsc?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.ifsc.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-acc-no" className="micro-label mb-1.5 block">
                  Account number
                </label>
                <input
                  id="st-acc-no"
                  type="text"
                  placeholder="50100233445566"
                  className={monoFieldClassName}
                  aria-invalid={Boolean(errors.accountNumber)}
                  {...form.register('accountNumber')}
                />
                {errors.accountNumber?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.accountNumber.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-upi" className="micro-label mb-1.5 block">
                  UPI ID
                </label>
                <input
                  id="st-upi"
                  type="text"
                  placeholder="paperkite@okhdfcbank"
                  className={monoFieldClassName}
                  aria-invalid={Boolean(errors.upiId)}
                  {...form.register('upiId')}
                />
                {errors.upiId?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.upiId.message}</p>
                )}
              </div>
            </div>
          </section>

          {/* SECTION 03: Invoice Numbering & Defaults */}
          <section id="sec-numbering" className="scroll-mt-24 px-1 py-7 sm:px-6 sm:py-8">
            <div className="mb-6">
              <div className="micro-label text-ink">Invoice Defaults</div>
              <p className="mt-1 text-[12.5px] text-muted">
                Applied automatically when creating a new draft in Workspace.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="st-prefix" className="micro-label mb-1.5 block">
                  Number prefix
                </label>
                <input
                  id="st-prefix"
                  type="text"
                  maxLength={12}
                  placeholder="INV"
                  className={cn(monoFieldClassName, 'uppercase')}
                  aria-invalid={Boolean(errors.invoicePrefix)}
                  {...form.register('invoicePrefix')}
                />
                {errors.invoicePrefix?.message && (
                  <p className="mt-1 text-xs text-overdue">{errors.invoicePrefix.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="st-terms" className="micro-label mb-1.5 block">
                  Payment terms
                </label>
                <select
                  id="st-terms"
                  className={fieldClassName}
                  {...form.register('paymentTerms')}
                >
                  <option value="Net 7">Net 7 days</option>
                  <option value="Net 14">Net 14 days</option>
                  <option value="Net 30">Net 30 days</option>
                </select>
              </div>

              <div>
                <label htmlFor="st-slab" className="micro-label mb-1.5 block">
                  Default GST slab
                </label>
                <select
                  id="st-slab"
                  className={monoFieldClassName}
                  {...form.register('defaultGstRate', { valueAsNumber: true })}
                >
                  <option value={18}>18%</option>
                  <option value={12}>12%</option>
                  <option value={5}>5%</option>
                  <option value={0}>0%</option>
                </select>
              </div>
            </div>
          </section>
        </div>

        {/* Right (5 cols): Sticky Live Always-White A4 Letterhead & Footer Proof */}
        <div className="drafting-mat flex flex-col p-6 sm:p-8 xl:col-span-5">
          <div className="space-y-4 xl:sticky xl:top-24">
            <div className="flex items-center justify-between gap-2">
              <span className="micro-label text-ink">Live A4 Letterhead &amp; Footer Proof</span>
              <span className="mono-num text-[10.5px] text-subtle">Always #FFFFFF</span>
            </div>

            <div className="a4-paper invoice-sheet flex min-h-[430px] flex-col justify-between rounded-[3px] p-6 text-[11.5px] sm:p-7">
              <span className="crop-mark crop-tl" aria-hidden="true" />
              <span className="crop-mark crop-tr" aria-hidden="true" />
              <span className="crop-mark crop-bl" aria-hidden="true" />
              <span className="crop-mark crop-br" aria-hidden="true" />

              <div>
                <div className="flex items-start justify-between gap-4 border-b border-[#E3DFD6] pb-5">
                  <div className="flex min-w-0 items-start gap-3">
                    <BrandMark size={28} forceLight className="mt-0.5 h-7 w-7 shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold tracking-[-0.015em] text-[#141413]">
                        {previewStudio}
                      </div>
                      <div className="mono-num mt-0.5 text-[10px] text-[#6B6860]">
                        GSTIN {gstin || 'UNREGISTERED'}
                      </div>
                      {(watched.address ?? '').trim() && (
                        <div className="mt-1 whitespace-pre-line text-[10.5px] leading-snug text-[#6B6860]">
                          {watched.address}
                        </div>
                      )}
                      {previewContact && (
                        <div className="mono-num mt-1 break-words text-[9.5px] text-[#8C887F]">
                          {previewContact}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="mono-num text-[12px] font-semibold text-[#141413]">
                      {previewPrefix}-2049
                    </div>
                    <div className="mono-num mt-0.5 text-[10px] text-[#6B6860]">
                      {previewTerms} days
                    </div>
                    <div className="mono-num mt-1 text-[9.5px] text-[#2B6B4F]">
                      GST {previewGstRate}% default
                    </div>
                  </div>
                </div>

                {/* Sample Preview Line */}
                <div className="flex items-baseline justify-between gap-4 border-b border-[#ECE9E2] py-5">
                  <div className="min-w-0">
                    <div className="font-medium text-[#141413]">Design system architecture</div>
                    <div className="mono-num mt-0.5 text-[9.5px] text-[#8C887F]">
                      HSN 998314 · Sample preview line
                    </div>
                  </div>
                  <div className="mono-num shrink-0 font-medium text-[#141413]">₹85,000.00</div>
                </div>
              </div>

              {/* Live Settlement Footer & Signature */}
              <div className="mt-12 grid grid-cols-1 items-end gap-4 border-t border-[#E3DFD6] pt-5 sm:grid-cols-12">
                <div className="min-w-0 sm:col-span-8">
                  <div className="mono-num mb-1 text-[9px] uppercase tracking-[0.09em] text-[#8C887F]">
                    Settlement / Bank Details
                  </div>
                  <div className="mono-num break-words text-[10px] text-[#141413]">
                    {previewBankLine || 'Add bank name & account number'}
                  </div>
                  {previewIfscUpi && (
                    <div className="mono-num mt-0.5 break-words text-[9.5px] text-[#6B6860]">
                      {previewIfscUpi}
                    </div>
                  )}
                </div>
                <div className="sm:col-span-4 sm:text-right">
                  <div className="font-display text-[20px] italic leading-none text-[#141413]">
                    {previewSignature}
                  </div>
                  <div className="mono-num mt-1 text-[8.5px] uppercase tracking-[0.09em] text-[#8C887F]">
                    Authorised Signatory
                  </div>
                </div>
              </div>
            </div>

            <p className="mono-num text-[10.5px] text-subtle">
              Typing in any field on the left updates this A4 proof instantaneously.
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}
