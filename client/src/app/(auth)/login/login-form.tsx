'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AuthHeading, FormBanner } from '@/components/auth/auth-heading';
import { PasswordInput } from '@/components/auth/password-input';
import { useAuth } from '@/components/auth-provider';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { applyServerErrors } from '@/lib/forms';
import { loginSchema, type LoginValues } from '@/lib/schemas';

export function LoginForm({ next }: { next: string }) {
  const { login } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [banner, setBanner] = useState('');
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setBanner('');
    try {
      await login(values);
      toast({ title: 'Welcome back', description: 'Your workspace is ready.', variant: 'success' });
      router.replace(next);
    } catch (error) {
      const message = applyServerErrors(error, form.setError);
      setBanner(message || 'Check the highlighted fields.');
    }
  });

  return (
    <div>
      <AuthHeading
        title="Sign in to Invo"
        description="Enter your details to access your invoicing workspace."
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

        <div className="grid gap-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor="login-password" className="text-[11px] font-medium text-ink">
              Password <span className="text-danger">*</span>
            </label>
            <Link
              href="/forgot-password"
              className="text-[11px] font-medium text-primary transition-colors duration-150 hover:text-primary-hover hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <PasswordInput
            id="login-password"
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={form.formState.errors.password ? true : undefined}
            {...form.register('password')}
          />
          {form.formState.errors.password && (
            <p className="text-[11px] text-danger" role="alert">
              {form.formState.errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          className="mt-2 w-full"
          loading={form.formState.isSubmitting}
        >
          {!form.formState.isSubmitting && <ArrowRight className="h-3.5 w-3.5" />}
          Sign in
        </Button>
      </form>

      <p className="mt-6 border-t border-line pt-5 text-center text-[12px] text-muted">
        New to Invo?{' '}
        <Link
          href="/register"
          className="font-medium text-primary transition-colors duration-150 hover:text-primary-hover hover:underline"
        >
          Create an account
        </Link>
      </p>

      <div className="mt-5 rounded-lg border border-line bg-surface/70 px-3.5 py-2.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-subtle">
          Demo workspace
        </p>
        <p className="mt-1 text-[11px] leading-4 text-muted">
          <span className="font-medium text-ink">demo@ledgerly.app</span>
          <span className="mx-1.5 text-line-strong">·</span>
          <span className="font-medium text-ink">Demo1234!</span>
        </p>
      </div>
    </div>
  );
}
