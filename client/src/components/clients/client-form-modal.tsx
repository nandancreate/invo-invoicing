'use client';

import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { FormBanner } from '@/components/auth/auth-heading';
import { Button } from '@/components/ui/button';
import { Field, Input, Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api';
import { applyServerErrors } from '@/lib/forms';
import { clientSchema, type ClientValues } from '@/lib/schemas';
import type { Client } from '@/types';

export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export const INDIAN_STATES: Record<string, { name: string; abbr: string }> = {
  '01': { name: 'Jammu & Kashmir', abbr: 'JK' },
  '02': { name: 'Himachal Pradesh', abbr: 'HP' },
  '03': { name: 'Punjab', abbr: 'PB' },
  '04': { name: 'Chandigarh', abbr: 'CH' },
  '05': { name: 'Uttarakhand', abbr: 'UK' },
  '06': { name: 'Haryana', abbr: 'HR' },
  '07': { name: 'Delhi', abbr: 'DL' },
  '08': { name: 'Rajasthan', abbr: 'RJ' },
  '09': { name: 'Uttar Pradesh', abbr: 'UP' },
  '10': { name: 'Bihar', abbr: 'BR' },
  '11': { name: 'Sikkim', abbr: 'SK' },
  '12': { name: 'Arunachal Pradesh', abbr: 'AR' },
  '13': { name: 'Nagaland', abbr: 'NL' },
  '14': { name: 'Manipur', abbr: 'MN' },
  '15': { name: 'Mizoram', abbr: 'MZ' },
  '16': { name: 'Tripura', abbr: 'TR' },
  '17': { name: 'Meghalaya', abbr: 'ML' },
  '18': { name: 'Assam', abbr: 'AS' },
  '19': { name: 'West Bengal', abbr: 'WB' },
  '20': { name: 'Jharkhand', abbr: 'JH' },
  '21': { name: 'Odisha', abbr: 'OR' },
  '22': { name: 'Chhattisgarh', abbr: 'CG' },
  '23': { name: 'Madhya Pradesh', abbr: 'MP' },
  '24': { name: 'Gujarat', abbr: 'GJ' },
  '26': { name: 'Dadra & Nagar Haveli', abbr: 'DN' },
  '27': { name: 'Maharashtra', abbr: 'MH' },
  '29': { name: 'Karnataka', abbr: 'KA' },
  '30': { name: 'Goa', abbr: 'GA' },
  '31': { name: 'Lakshadweep', abbr: 'LD' },
  '32': { name: 'Kerala', abbr: 'KL' },
  '33': { name: 'Tamil Nadu', abbr: 'TN' },
  '34': { name: 'Puducherry', abbr: 'PY' },
  '35': { name: 'Andaman & Nicobar Islands', abbr: 'AN' },
  '36': { name: 'Telangana', abbr: 'TS' },
  '37': { name: 'Andhra Pradesh', abbr: 'AP' },
  '38': { name: 'Ladakh', abbr: 'LA' },
  '97': { name: 'Other Territory', abbr: 'OT' },
};

export function detectStateFromGstin(gstin: string): { code: string; name: string; abbr: string } | null {
  const clean = gstin.trim().toUpperCase();
  if (clean.length < 2) return null;
  const code = clean.slice(0, 2);
  const match = INDIAN_STATES[code];
  return match ? { code, ...match } : null;
}

export function resolveClientTaxProfile(
  client: Pick<Client, 'gstin' | 'state'>,
  studioStateCode = '29',
): {
  gstin: string;
  stateCode: string;
  stateName: string;
  stateAbbr: string;
  regime: 'intra' | 'inter' | 'none';
} {
  const gstin = (client.gstin ?? '').trim().toUpperCase();
  const fromGstin = detectStateFromGstin(gstin);

  let stateCode = fromGstin?.code ?? '';
  let stateName = fromGstin?.name ?? (client.state ?? '').trim();
  let stateAbbr = fromGstin?.abbr ?? '';

  if (!stateCode && stateName) {
    const lower = stateName.toLowerCase();
    for (const [code, info] of Object.entries(INDIAN_STATES)) {
      if (info.name.toLowerCase() === lower || info.abbr.toLowerCase() === lower) {
        stateCode = code;
        stateName = info.name;
        stateAbbr = info.abbr;
        break;
      }
    }
  }

  const regime: 'intra' | 'inter' | 'none' = !gstin
    ? 'none'
    : stateCode === studioStateCode
      ? 'intra'
      : 'inter';

  return { gstin, stateCode, stateName, stateAbbr, regime };
}

const EMPTY: ClientValues = {
  name: '',
  email: '',
  phone: '',
  address: '',
  website: '',
  gstin: '',
  state: '',
};

export function ClientFormModal({
  open,
  onClose,
  client,
  onSaved,
  studioStateCode = '29',
}: {
  open: boolean;
  onClose: () => void;
  client?: Client | null;
  onSaved?: (client: Client) => void;
  studioStateCode?: string;
}) {
  const [banner, setBanner] = useState('');
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const form = useForm<ClientValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: EMPTY,
  });

  const watchedGstin = useWatch({ control: form.control, name: 'gstin' }) ?? '';
  const watchedState = useWatch({ control: form.control, name: 'state' }) ?? '';

  const normalizedGstin = watchedGstin.trim().toUpperCase();
  const isGstinValid = normalizedGstin.length === 0 || GSTIN_REGEX.test(normalizedGstin);
  const detectedState = detectStateFromGstin(normalizedGstin);

  useEffect(() => {
    if (detectedState && !watchedState.trim()) {
      form.setValue('state', detectedState.name, { shouldDirty: true });
    }
  }, [detectedState, watchedState, form]);

  useEffect(() => {
    if (!open) return;
    setBanner('');
    form.reset(
      client
        ? {
            name: client.name,
            email: client.email,
            phone: client.phone,
            address: client.address,
            website: client.website,
            gstin: client.gstin,
            state: client.state,
          }
        : EMPTY,
    );
  }, [open, client, form]);

  const save = useMutation({
    mutationFn: (values: ClientValues) =>
      apiFetch<{ client: Client }>(client ? `/api/clients/${client.id}` : '/api/clients', {
        method: client ? 'PUT' : 'POST',
        body: {
          ...values,
          gstin: values.gstin.trim().toUpperCase(),
        },
      }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      toast({
        title: client ? 'Client updated' : 'Client added',
        description: `${data.client.name} is ready to invoice.`,
        variant: 'success',
      });
      onSaved?.(data.client);
      onClose();
    },
    onError: (error) => {
      const message = applyServerErrors<ClientValues>(error, form.setError);
      setBanner(message || 'Check the highlighted fields.');
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    const cleanGstin = values.gstin.trim().toUpperCase();
    if (cleanGstin && !GSTIN_REGEX.test(cleanGstin)) {
      form.setError('gstin', {
        type: 'manual',
        message: 'Enter a valid 15-character Indian GSTIN (e.g. 29ABCDE1234F1Z5).',
      });
      return;
    }
    setBanner('');
    save.mutate({ ...values, gstin: cleanGstin });
  });

  const previewRegime = !normalizedGstin
    ? 'none'
    : (detectedState?.code ?? '') === studioStateCode
      ? 'intra'
      : 'inter';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={client ? 'Edit client' : 'Add a client'}
      description={
        client
          ? 'Update billing details used on future invoices.'
          : 'Saved to your workspace only. You can add more details later.'
      }
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button variant="primary" onClick={onSubmit} loading={save.isPending}>
            {client ? 'Save client' : 'Add client'}
          </Button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate>
        {banner && <FormBanner message={banner} />}

        <div className="space-y-3.5">
          <Field label="Client legal name" required error={form.formState.errors.name?.message}>
            <Input placeholder="Northstar Labs Pvt. Ltd." {...form.register('name')} />
          </Field>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="Billing email" error={form.formState.errors.email?.message}>
              <Input type="email" placeholder="accounts@client.com" {...form.register('email')} />
            </Field>
            <Field label="Phone" error={form.formState.errors.phone?.message}>
              <Input placeholder="+91 98450 11223" className="mono-num" {...form.register('phone')} />
            </Field>
          </div>

          <Field label="Website domain" error={form.formState.errors.website?.message}>
            <Input placeholder="client.com" {...form.register('website')} />
          </Field>
        </div>

        <div className="space-y-3.5 border-t border-line pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-subtle">
              Billing &amp; GST routing
            </p>
            <span
              className={`mono-num inline-flex items-center gap-1.5 text-xs font-medium ${
                previewRegime === 'intra'
                  ? 'text-paid'
                  : previewRegime === 'inter'
                    ? 'text-ink'
                    : 'text-subtle'
              }`}
            >
              <span
                className={`inline-block h-[5px] w-[5px] rounded-[1px] ${
                  previewRegime === 'intra'
                    ? 'bg-paid'
                    : previewRegime === 'inter'
                      ? 'bg-ink'
                      : 'border border-subtle'
                }`}
              />
              {previewRegime === 'intra'
                ? 'Intra-state · CGST + SGST'
                : previewRegime === 'inter'
                  ? 'Inter-state · IGST 18%'
                  : 'No GSTIN · Unregistered'}
            </span>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field
              label="15-char GSTIN"
              hint={
                normalizedGstin && !isGstinValid
                  ? 'Format: 2 digits + 10-char PAN + 1 + Z + check digit.'
                  : detectedState
                    ? `Detected state: ${detectedState.name} (${detectedState.code})`
                    : 'Leave blank for unregistered clients.'
              }
              error={form.formState.errors.gstin?.message}
            >
              <Input
                placeholder="29ABCDE1234F1Z5"
                className="mono-num"
                maxLength={15}
                {...form.register('gstin', {
                  onChange: (event) => {
                    const val = String(event.target.value ?? '').toUpperCase();
                    const detected = detectStateFromGstin(val);
                    if (detected) {
                      form.setValue('state', detected.name, { shouldDirty: true });
                    }
                  },
                })}
              />
            </Field>
            <Field label="State / Place of supply" error={form.formState.errors.state?.message}>
              <Input placeholder="Karnataka" {...form.register('state')} />
            </Field>
          </div>

          <Field label="Billing address" error={form.formState.errors.address?.message}>
            <Textarea
              placeholder={'Street address\nCity, State PIN'}
              className="min-h-[76px]"
              {...form.register('address')}
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
