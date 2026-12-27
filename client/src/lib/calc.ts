import type { GstMode } from '@/types';

export interface ClientLineItem {
  quantity: number;
  ratePaise: number;
  gstRate: number;
}

export interface ClientTotals {
  subtotalPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  taxPaise: number;
  totalPaise: number;
}

function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

/**
 * Display-only mirror of the server calculation. Persisted totals always come
 * back from Express after save.
 */
export function calculatePreviewTotals(items: ClientLineItem[], gstMode: GstMode): ClientTotals {
  let subtotalPaise = 0;
  let taxPaise = 0;

  for (const item of items) {
    const line = roundMoney(item.ratePaise * item.quantity);
    subtotalPaise += line;
    if (gstMode !== 'none') taxPaise += roundMoney((line * item.gstRate) / 100);
  }

  if (gstMode === 'none') taxPaise = 0;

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
