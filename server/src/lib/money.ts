import { z } from 'zod';

export const lineItemSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(240),
  hsnSac: z.string().trim().max(20).default(''),
  quantity: z.number().positive().max(100_000),
  ratePaise: z.number().int().nonnegative().max(1_000_000_000_000),
  gstRate: z.number().min(0).max(100).default(18),
});

export type CalculatedLineItem = z.infer<typeof lineItemSchema>;

export interface InvoiceTotals {
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
}

export type GstMode = 'intra' | 'inter' | 'none';

function toSafeInteger(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

/**
 * The only source of truth for invoice totals. All money values are integer paise.
 * Quantity may be fractional; the line amount is rounded to the nearest paisa.
 */
export function calculateInvoiceTotals(
  items: ReadonlyArray<Pick<CalculatedLineItem, 'quantity' | 'ratePaise' | 'gstRate'>>,
  gstMode: GstMode,
): InvoiceTotals {
  let subtotalPaise = 0;
  let taxPaise = 0;

  for (const item of items) {
    const lineAmount = toSafeInteger(item.ratePaise * item.quantity);
    subtotalPaise += lineAmount;

    if (gstMode !== 'none') {
      taxPaise += toSafeInteger((lineAmount * item.gstRate) / 100);
    }
  }

  if (gstMode === 'none') {
    taxPaise = 0;
  }

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (gstMode === 'intra') {
    cgstPaise = Math.round(taxPaise / 2);
    sgstPaise = taxPaise - cgstPaise;
  } else if (gstMode === 'inter') {
    igstPaise = taxPaise;
  }

  return {
    subtotalPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    taxPaise,
    totalPaise: subtotalPaise + taxPaise,
  };
}

export function formatPaise(paise: number): string {
  return (paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

export function rupeesToPaise(rupees: number): number {
  return Math.round((Number.isFinite(rupees) ? rupees : 0) * 100);
}
