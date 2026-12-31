import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env, isTest } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';

export const aiRouter = Router();

// Note: default in-memory express-rate-limit counters reset per serverless instance cold start.
const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: isTest ? 10_000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    message: 'Too many AI draft requests. Please wait and try again.',
    code: 'RATE_LIMITED',
  },
});

aiRouter.use(requireAuth);
aiRouter.use(aiLimiter);

const draftItemSchema = z.object({
  description: z.string().trim().min(1).max(240),
  qty: z.number().positive().max(100_000),
  unitPricePaise: z.number().int().min(0).max(1_000_000_000_000),
  gstRateBps: z.number().int().min(0).max(10_000).default(1800),
  hsn: z.string().trim().max(20).optional(),
});

const currentDraftItemSchema = z.object({
  description: z.string().trim().max(240).optional().default(''),
  qty: z.number().positive().max(100_000),
  unitPricePaise: z.number().int().min(0).max(1_000_000_000_000),
  gstRateBps: z.number().int().min(0).max(10_000).default(1800),
  hsn: z.string().trim().max(20).optional(),
});

const draftSchema = z.object({
  clientName: z.string().trim().max(120).optional(),
  items: z.array(draftItemSchema).max(50).default([]),
  dueDays: z.number().int().min(0).max(365).optional(),
  discountPaise: z.number().int().min(0).max(1_000_000_000_000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

const currentDraftSchema = z.object({
  clientName: z.string().trim().max(120).optional(),
  items: z.array(currentDraftItemSchema).max(50).default([]),
  dueDays: z.number().int().min(0).max(365).optional(),
  discountPaise: z.number().int().min(0).max(1_000_000_000_000).optional(),
  notes: z.string().trim().max(2000).optional(),
});

const parseInvoiceRequestSchema = z.object({
  prompt: z.string().trim().min(1, 'Describe the invoice you want to draft').max(2000),
  currentDraft: currentDraftSchema.optional(),
});

const geminiResponseSchema = z.object({
  draft: draftSchema,
  missingFields: z.array(z.string()).optional(),
});

export type AiDraftItem = z.infer<typeof draftItemSchema>;
export type AiDraft = z.infer<typeof draftSchema>;

function toPaise(amountText: string): number {
  const numeric = Number(amountText.replace(/,/g, ''));
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  return Math.round(numeric * 100);
}

function computeMissingFields(draft: AiDraft): string[] {
  const missing: string[] = [];
  if (!draft.clientName?.trim()) missing.push('clientName');
  if (draft.items.length === 0) missing.push('items');
  if (draft.items.some((item) => item.unitPricePaise <= 0)) missing.push('unitPrice');
  if (draft.dueDays === undefined) missing.push('dueDays');
  return missing;
}

function extractDueDays(text: string): number | undefined {
  const match =
    text.match(/(?:change\s+)?due\s+(?:date|days?)\s+(?:to\s+)?(\d{1,3})\s*(?:days?)?/i) ??
    text.match(/(?:due\s+in|within|net)\s*(\d{1,3})\s*(?:days?)?/i);
  if (!match) return undefined;
  const days = Number(match[1]);
  return Number.isInteger(days) && days >= 0 && days <= 365 ? days : undefined;
}

function extractGstRateBps(text: string): number | undefined {
  const match =
    text.match(/(?:change|set|update|with)?\s*(?:gst|tax)\s*(?:to|at|rate)?\s*(\d{1,2})\s*%/i) ??
    text.match(/(\d{1,2})\s*%\s*(?:gst|tax)/i);
  if (!match) return undefined;
  const percent = Number(match[1]);
  return Number.isFinite(percent) && percent >= 0 && percent <= 100
    ? Math.round(percent * 100)
    : undefined;
}

function extractHsn(text: string): string | undefined {
  const match = text.match(/(?:hsn|sac)(?:\s*code)?\s*[:#-]?\s*([a-z0-9]{4,10})/i);
  return match?.[1] ? match[1].toUpperCase() : undefined;
}

function extractDiscountPaise(text: string): number | undefined {
  const match = text.match(
    /discount\s*(?:of|:)?\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i,
  );
  if (!match?.[1]) return undefined;
  const paise = toPaise(match[1]);
  return paise > 0 ? paise : undefined;
}

function extractNotes(text: string): string | undefined {
  const match = text.match(/(?:add\s+)?notes?\s*[:=-]\s*(.+)$/i);
  return match?.[1] ? match[1].trim() : undefined;
}

function extractClientName(text: string): string | undefined {
  const explicitMatch = text.match(
    /(?:change\s+client\s+to|set\s+client\s+to|client\s*[:=-]\s*|bill\s+to\s+)([A-Za-z0-9&.,' -]{2,80}?)(?=\s+(?:at|worth|with|due|net|hsn|sac|note|,|$))/i,
  );
  if (explicitMatch?.[1]) return explicitMatch[1].trim();

  const forMatch = text.match(
    /\bfor\s+([A-Z][A-Za-z0-9&.,' -]{1,80}?)(?=\s+(?:at|worth|with|due|net|hsn|sac|note|@|₹|rs\.?|inr|\d+\s*%|,|$))/i,
  );
  if (!forMatch?.[1]) return undefined;

  const candidate = forMatch[1].trim();
  // Avoid treating currency or duration phrases as a client name.
  if (/^(?:₹|rs\.?|inr|\d)/i.test(candidate)) return undefined;
  return candidate;
}

function stripGlobalClauses(text: string): string {
  return text
    .replace(/(?:add\s+)?notes?\s*[:=-]\s*.+$/i, '')
    .replace(/(?:change\s+)?due\s+(?:date|days?)\s+(?:to\s+)?\d{1,3}\s*(?:days?)?/gi, '')
    .replace(/(?:due\s+in|within|net)\s*\d{1,3}\s*(?:days?)?/gi, '')
    .replace(/(?:with\s+)?\d{1,2}\s*%\s*(?:gst|tax)/gi, '')
    .replace(/(?:hsn|sac)(?:\s*code)?\s*[:#-]?\s*[a-z0-9]{4,10}/gi, '')
    .replace(/discount\s*(?:of|:)?\s*(?:₹|rs\.?|inr)?\s*[\d,]+(?:\.\d{1,2})?/gi, '')
    .replace(
      /\b(?:change\s+client\s+to|set\s+client\s+to|client\s*[:=-]|bill\s+to|for)\s+[A-Z][A-Za-z0-9&.,' -]{1,80}?(?=\s+(?:at|worth|with|due|net|hsn|sac|note|@|₹|rs\.?|inr|\d+\s*%|,|$))/gi,
      '',
    )
    .trim();
}

function parseSingleItem(segment: string, defaultGstRateBps: number, defaultHsn?: string): AiDraftItem | null {
  let working = segment
    .replace(/^(?:add|include|create|draft|make|an?\s+invoice\s+for|another)\s+/i, '')
    .trim();
  if (!working) return null;

  let unitPricePaise = 0;
  const currencyPriceMatch = working.match(
    /(?:at|worth|@|for)?\s*(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)(?:\s*(?:each|per\s+\w+|\/-))?/i,
  );
  if (currencyPriceMatch?.[1]) {
    unitPricePaise = toPaise(currencyPriceMatch[1]);
    working = working.replace(currencyPriceMatch[0], ' ').trim();
  } else {
    const barePriceMatch = working.match(
      /(?:at|worth|@)\s*([\d,]+(?:\.\d{1,2})?)(?:\s*(?:each|per\s+\w+|\/-))?/i,
    );
    if (barePriceMatch?.[1]) {
      unitPricePaise = toPaise(barePriceMatch[1]);
      working = working.replace(barePriceMatch[0], ' ').trim();
    }
  }

  let qty = 1;
  const qtyMatch = working.match(/^(\d+(?:\.\d+)?)\s*(?:x\s+)?(.+)$/i);
  if (qtyMatch?.[1] && qtyMatch[2]) {
    const parsedQty = Number(qtyMatch[1]);
    if (Number.isFinite(parsedQty) && parsedQty > 0) {
      qty = parsedQty;
      working = qtyMatch[2].trim();
    }
  }

  const description = working
    .replace(/^(?:of|another)\s+/i, '')
    .replace(/\b(?:each|only)\b/gi, '')
    .replace(/^[,.\-:\s]+|[,.\-:\s]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!description && unitPricePaise <= 0) return null;

  return {
    qty,
    description: description || 'Service',
    unitPricePaise,
    gstRateBps: defaultGstRateBps,
    ...(defaultHsn ? { hsn: defaultHsn } : {}),
  };
}

function parseItemsFromText(text: string, defaultGstRateBps: number, defaultHsn?: string): AiDraftItem[] {
  const cleaned = stripGlobalClauses(text);
  if (!cleaned) return [];

  const candidateSegments = cleaned
    .split(/\s*(?:,|;|\band\b|\+)\s*/i)
    .map((part) => part.trim())
    .filter(Boolean);

  if (candidateSegments.length > 1) {
    const parsed = candidateSegments
      .map((segment) => parseSingleItem(segment, defaultGstRateBps, defaultHsn))
      .filter((item): item is AiDraftItem => item !== null);
    if (parsed.length > 0) return parsed;
  }

  const single = parseSingleItem(cleaned, defaultGstRateBps, defaultHsn);
  return single ? [single] : [];
}

function parseWithRules(prompt: string, currentDraft?: AiDraft): { draft: AiDraft; missingFields: string[] } {
  const gstRateBps = extractGstRateBps(prompt);
  const dueDays = extractDueDays(prompt);
  const clientName = extractClientName(prompt);
  const hsn = extractHsn(prompt);
  const discountPaise = extractDiscountPaise(prompt);
  const notes = extractNotes(prompt);

  if (currentDraft) {
    const nextDraft: AiDraft = {
      ...currentDraft,
      items: currentDraft.items.map((item) => ({ ...item })),
    };

    const isAddIntent = /\b(?:add|include|append)\b/i.test(prompt) && !/\badd\s+notes?\b/i.test(prompt);
    const isGstUpdate =
      gstRateBps !== undefined && /\b(?:change|set|update|make)\b.*\b(?:gst|tax)\b/i.test(prompt);
    const isDueUpdate = dueDays !== undefined;
    const isClientUpdate =
      clientName !== undefined && /\b(?:change|set|update|bill|for)\b/i.test(prompt);

    if (isGstUpdate && gstRateBps !== undefined) {
      nextDraft.items = nextDraft.items.map((item) => ({ ...item, gstRateBps }));
    }
    if (isDueUpdate) {
      nextDraft.dueDays = dueDays;
    }
    if (isClientUpdate) {
      nextDraft.clientName = clientName;
    }
    if (discountPaise !== undefined) {
      nextDraft.discountPaise = discountPaise;
    }
    if (notes !== undefined) {
      nextDraft.notes = notes;
    }

    if (isAddIntent) {
      const inheritedGst = nextDraft.items[0]?.gstRateBps ?? gstRateBps ?? 1800;
      const addedItems = parseItemsFromText(prompt, gstRateBps ?? inheritedGst, hsn);
      if (addedItems.length > 0) {
        nextDraft.items.push(...addedItems);
      }
    } else if (
      nextDraft.items.length === 0 ||
      (!isGstUpdate && !isDueUpdate && !isClientUpdate && discountPaise === undefined && notes === undefined)
    ) {
      const fallbackGst = gstRateBps ?? nextDraft.items[0]?.gstRateBps ?? 1800;
      const parsedItems = parseItemsFromText(prompt, fallbackGst, hsn);
      if (parsedItems.length > 0) {
        nextDraft.items = parsedItems;
      }
    }

    return {
      draft: nextDraft,
      missingFields: computeMissingFields(nextDraft),
    };
  }

  const defaultGst = gstRateBps ?? 1800;
  const items = parseItemsFromText(prompt, defaultGst, hsn);
  const draft: AiDraft = {
    ...(clientName ? { clientName } : {}),
    items,
    ...(dueDays !== undefined ? { dueDays } : {}),
    ...(discountPaise !== undefined ? { discountPaise } : {}),
    ...(notes ? { notes } : {}),
  };

  return {
    draft,
    missingFields: computeMissingFields(draft),
  };
}

async function parseWithGemini(
  apiKey: string,
  prompt: string,
  currentDraft?: AiDraft,
): Promise<{ draft: AiDraft; missingFields: string[] } | null> {
  const endpoint =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

  const systemInstruction = [
    'You extract structured invoice draft fields from natural language.',
    'Return ONLY valid JSON matching: { "draft": { "clientName"?: string, "items": [{ "qty": number, "description": string, "unitPricePaise": integer, "gstRateBps": integer, "hsn"?: string }], "dueDays"?: integer, "discountPaise"?: integer, "notes"?: string }, "missingFields": string[] }.',
    'Convert INR rupees to paise (multiply by 100). Convert GST percent to basis points (18% -> 1800, 12% -> 1200, 5% -> 500, 0% -> 0).',
    'NEVER compute subtotal, tax, or total amounts.',
    currentDraft
      ? `Apply the user prompt as an update to this currentDraft: ${JSON.stringify(currentDraft)}`
      : 'Extract a new invoice draft from the prompt.',
  ].join('\n');

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    signal: AbortSignal.timeout(12_000),
    body: JSON.stringify({
      system_instruction: { parts: [{ text: systemInstruction }] },
      contents: [
        {
          role: 'user',
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
      },
    }),
  });

  if (!response.ok) return null;

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;

  const parsedJson = JSON.parse(rawText) as unknown;
  const validated = geminiResponseSchema.safeParse(parsedJson);
  if (!validated.success) return null;

  return {
    draft: validated.data.draft,
    missingFields: validated.data.missingFields ?? computeMissingFields(validated.data.draft),
  };
}

function sanitizeCurrentDraft(
  rawDraft: z.infer<typeof currentDraftSchema> | undefined,
): AiDraft | undefined {
  if (!rawDraft) return undefined;
  const nonBlankItems: AiDraftItem[] = rawDraft.items
    .filter(
      (item) =>
        item.description.trim().length > 0 || item.unitPricePaise > 0 || Boolean(item.hsn?.trim()),
    )
    .map((item) => ({
      ...item,
      description: item.description.trim() || 'Service',
    }));

  const hasFields =
    Boolean(rawDraft.clientName?.trim()) ||
    nonBlankItems.length > 0 ||
    rawDraft.dueDays !== undefined ||
    rawDraft.discountPaise !== undefined ||
    Boolean(rawDraft.notes?.trim());

  if (!hasFields) return undefined;

  return {
    ...rawDraft,
    items: nonBlankItems,
  };
}

aiRouter.post('/parse-invoice', async (request, response) => {
  const input = parseInvoiceRequestSchema.parse(request.body);
  const currentDraft = sanitizeCurrentDraft(input.currentDraft);
  const apiKey = env.GEMINI_API_KEY ?? (process.env.GEMINI_API_KEY?.trim() || undefined);

  if (apiKey) {
    try {
      const geminiResult = await parseWithGemini(apiKey, input.prompt, currentDraft);
      if (geminiResult) {
        response.json({
          draft: geminiResult.draft,
          missingFields: geminiResult.missingFields,
          source: 'gemini' as const,
        });
        return;
      }
    } catch {
      // Fall back to deterministic parser when Gemini is unreachable or returns invalid output.
    }
  }

  const parsed = parseWithRules(input.prompt, currentDraft);
  response.json({
    draft: parsed.draft,
    missingFields: parsed.missingFields,
    source: 'parser' as const,
  });
});
