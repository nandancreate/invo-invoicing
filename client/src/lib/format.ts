import type { Bank, Business } from '@/types';

export const EMPTY_BUSINESS: Business = {
  name: '',
  email: '',
  phone: '',
  address: '',
  website: '',
  gstin: '',
  signature: '',
};

export const EMPTY_BANK: Bank = {
  accountName: '',
  bankName: '',
  accountNumber: '',
  ifsc: '',
  upiId: '',
};

export function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const inr = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatMoney(paise: number | null | undefined): string {
  const safe = Number.isFinite(paise) ? (paise as number) : 0;
  return inr.format(safe / 100);
}

export function formatMoneyCompact(paise: number | null | undefined): string {
  const safe = Number.isFinite(paise) ? (paise as number) : 0;
  const value = safe / 100;
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 10_000_000) return `${sign}₹${(abs / 10_000_000).toFixed(2)}Cr`;
  if (abs >= 100_000) return `${sign}₹${(abs / 100_000).toFixed(2)}L`;
  return formatMoney(safe);
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '—';
  const isDateOnly = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const value = isDateOnly ? new Date(`${date}T00:00:00.000Z`) : new Date(date);
  if (Number.isNaN(value.getTime())) return '—';
  return value.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: isDateOnly ? 'UTC' : undefined,
  });
}

export function formatDateShort(date: string | Date | null | undefined): string {
  if (!date) return '—';
  const isDateOnly = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const value = isDateOnly ? new Date(`${date}T00:00:00.000Z`) : new Date(date);
  if (Number.isNaN(value.getTime())) return '—';
  return value.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    timeZone: isDateOnly ? 'UTC' : undefined,
  });
}

export function todayIso(): string {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function addDaysIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function quantityLabel(quantity: number): string {
  return Number.isInteger(quantity) ? String(quantity) : String(Number(quantity.toFixed(3)));
}
