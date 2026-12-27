'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AuthHeading, FormBanner } from '@/components/auth/auth-heading';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { resetSchema, type ResetValues } from '@/lib/schemas';

export function ResetForm({ token }: { token: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [banner, setBanner] = useState('');
  const [done, setDone] = useState(false);
  const form = useForm<ResetValues>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: '', confirmPassword: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setBanner('');
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: { token, password: values.password },
      });
      setDone(true);
      toast({
        title: 'Password updated',
        description: 'Sign in with your new password.',
        variant: 'success',
      });
      window.setTimeout(() => router.replace('/login'), 1200);
    } catch (error) {
      const message = applyServerErrors(error, form.setError);
      setBanner(message || 'This reset link may have expired. Request a new one.');
    }
  });

  if (!token) {
    return (
      <div>
        <AuthHeading
          title="This reset link is incomplete"
          description="The token is missing. Request a fresh password reset link to continue."
        />
        <Link
          href="/forgot-password"
          className="mt-6 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-primary bg-primary px-3.5 text-[13px] font-medium text-on-primary shadow-[var(--shadow-card)] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-primary-hover hover:bg-primary-hover active:scale-[0.985]"
        >
          Request a new link
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  if (done) {
    return (
      <div>
        <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl border border-paid-border bg-paid-soft text-paid">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <AuthHeading
          title="Password updated"
          description="Your other sessions were signed out for safety. Taking you to sign in…"
        />
        <Link
          href="/login"
          className="mt-6 inline-flex h-9 w-full items-center justify-center gap-2 rounded-md border border-primary bg-primary px-3.5 text-[13px] font-medium text-on-primary shadow-[var(--shadow-card)] transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-primary-hover hover:bg-primary-hover active:scale-[0.985]"
        >
          Go to sign in
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return (
    <div>
      <AuthHeading
        title="Choose a new password"
        description="Use at least 8 characters. Resetting signs out every other session."
      />

      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {banner && <FormBanner message={banner} />}
        <Field label="New password" required error={form.formState.errors.password?.message}>
          <PasswordInput
            autoComplete="new-password"
            placeholder="New password"
            {...form.register('password')}
          />
        </Field>
        <Field
          label="Confirm new password"
          required
          error={form.formState.errors.confirmPassword?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            placeholder="Repeat password"
            {...form.register('confirmPassword')}
          />
        </Field>
        <Button
          type="submit"
          variant="primary"
          className="mt-2 w-full"
          loading={form.formState.isSubmitting}
        >
          {!form.formState.isSubmitting && <ArrowRight className="h-3.5 w-3.5" />}
          Update password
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
