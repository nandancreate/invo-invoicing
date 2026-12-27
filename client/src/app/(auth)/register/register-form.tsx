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
import { registerSchema, type RegisterValues } from '@/lib/schemas';

export function RegisterForm() {
  const { register: createAccount } = useAuth();
  const { toast } = useToast();
  const router = useRouter();
  const [banner, setBanner] = useState('');
  const form = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', businessName: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setBanner('');
    try {
      await createAccount({
        name: values.name,
        email: values.email,
        password: values.password,
        businessName: values.businessName?.trim() || undefined,
      });
      toast({
        title: 'Workspace created',
        description: 'Add your first client and raise an invoice.',
        variant: 'success',
      });
      router.replace('/invoices');
    } catch (error) {
      const message = applyServerErrors(error, form.setError);
      setBanner(message || 'Check the highlighted fields.');
    }
  });

  return (
    <div>
      <AuthHeading
        title="Create your workspace"
        description="Set up your Invo account in a few seconds."
      />

      <form onSubmit={onSubmit} className="mt-6 grid gap-4" noValidate>
        {banner && <FormBanner message={banner} />}

        <Field label="Your name" required error={form.formState.errors.name?.message}>
          <Input autoComplete="name" placeholder="Aarav Mehta" {...form.register('name')} />
        </Field>

        <Field
          label="Studio or business name"
          hint="Used on invoices. You can change this later."
          error={form.formState.errors.businessName?.message}
        >
          <Input placeholder="Paper Kite Studio" {...form.register('businessName')} />
        </Field>

        <Field label="Email address" required error={form.formState.errors.email?.message}>
          <Input
            type="email"
            autoComplete="email"
            placeholder="you@studio.com"
            {...form.register('email')}
          />
        </Field>

        <Field
          label="Password"
          required
          hint="At least 8 characters."
          error={form.formState.errors.password?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            placeholder="Create a password"
            {...form.register('password')}
          />
        </Field>

        <Button
          type="submit"
          variant="primary"
          className="mt-2 w-full"
          loading={form.formState.isSubmitting}
        >
          {!form.formState.isSubmitting && <ArrowRight className="h-3.5 w-3.5" />}
          Create account
        </Button>
      </form>

      <p className="mt-6 border-t border-line pt-5 text-center text-[12px] text-muted">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-medium text-primary transition-colors duration-150 hover:text-primary-hover hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  );
}
