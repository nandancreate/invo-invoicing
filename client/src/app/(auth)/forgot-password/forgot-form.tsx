'use client';

import Link from 'next/link';
import { ArrowLeft, ArrowRight, MailCheck } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AuthHeading, FormBanner } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { apiFetch } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { forgotSchema, type ForgotValues } from '@/lib/schemas';

export function ForgotForm() {
  const [banner, setBanner] = useState('');
  const [sent, setSent] = useState<{ message: string; resetToken?: string } | null>(null);
  const form = useForm<ForgotValues>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setBanner('');
    try {
      const data = await apiFetch<{ message: string; resetToken?: string }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: values },
      );
      setSent(data);
    } catch (error) {
      const message = applyServerErrors(error, form.setError);
      setBanner(message || 'Check the highlighted fields.');
    }
  });

  if (sent) {
    return (
      <div>
        <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-paid-border bg-paid-soft text-paid">
          <MailCheck className="h-5 w-5" />
        </span>
        <AuthHeading title="Reset link created" description={sent.message} />
        <div className="mt-5 rounded-lg border border-line bg-surface/70 px-3.5 py-3">
          <p className="text-[12px] leading-5 text-muted">
            Reset links expire after 30 minutes. If the email does not arrive, check spam or
            request another link.
          </p>
          {sent.resetToken && (
            <Link
              href={`/reset-password?token=${encodeURIComponent(sent.resetToken)}`}
              className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-primary transition-colors duration-150 hover:text-primary-hover hover:underline"
            >
              Open the reset link (development mode)
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
        <div className="mt-6 border-t border-line pt-5">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors duration-150 hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading
        title="Reset your password"
        description="Enter your account email and we will create a secure, single-use reset link."
      />

      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {banner && <FormBanner message={banner} />}
        <Field label="Email address" required error={form.formState.errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            placeholder="you@studio.com"
            {...form.register('email')}
          />
        </Field>
        <Button
          type="submit"
          variant="primary"
          className="mt-2 w-full"
          loading={form.formState.isSubmitting}
        >
          {!form.formState.isSubmitting && <ArrowRight className="h-3.5 w-3.5" />}
          Create reset link
        </Button>
      </form>

      <div className="mt-6 border-t border-line pt-5">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-[12px] font-medium text-muted transition-colors duration-150 hover:text-ink"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
