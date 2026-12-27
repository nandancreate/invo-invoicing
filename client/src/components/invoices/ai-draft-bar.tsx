'use client';

import { ChevronDown, Sparkles, WandSparkles } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/field';
import { useToast } from '@/components/ui/toast';
import { apiFetch } from '@/lib/api';
import { cn } from '@/lib/cn';
import { errorMessage } from '@/lib/forms';
import type { GstMode } from '@/types';

const EXAMPLE_PROMPT =
  '5 website services for Northstar Labs at ₹8,000 each with 18% GST, due in 15 days';

export interface AiParsedItem {
  description?: string;
  hsn?: string;
  hsnSac?: string;
  qty?: number;
  quantity?: number;
  unitPricePaise?: number;
  ratePaise?: number;
  rate?: number;
  gstRateBps?: number;
  gstRate?: number;
}

export interface AiParsedDraft {
  clientName?: string;
  project?: string;
  issueDate?: string;
  dueDate?: string;
  dueDays?: number;
  gstMode?: GstMode;
  notes?: string;
  items?: AiParsedItem[];
}

export interface AiCurrentDraft {
  clientName?: string;
  project?: string;
  issueDate?: string;
  dueDate?: string;
  gstMode?: GstMode;
  notes?: string;
  items?: AiParsedItem[];
}

interface ParseInvoiceResponse {
  draft: AiParsedDraft;
  missingFields?: string[];
  source?: 'gemini' | 'parser';
}

export function AiDraftBar({
  currentDraft,
  onApplyDraft,
}: {
  currentDraft: AiCurrentDraft;
  onApplyDraft: (draft: AiParsedDraft, missingFields: string[]) => void;
}) {
  const { toast } = useToast();
  const [open, setOpen] = useState(true);
  const [prompt, setPrompt] = useState('');
  const [loading, setLoading] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const runParse = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setHint(null);
    try {
      const result = await apiFetch<ParseInvoiceResponse>('/api/ai/parse-invoice', {
        method: 'POST',
        body: {
          prompt: trimmed,
          currentDraft,
        },
      });
      const missing = Array.isArray(result.missingFields) ? result.missingFields : [];
      onApplyDraft(result.draft ?? {}, missing);
      if (missing.length > 0) {
        setHint(`Still needed: ${missing.join(', ')}`);
      }
      toast({
        title: 'Draft updated',
        description:
          result.source === 'gemini'
            ? 'Populated fields with Gemini AI. Review before saving.'
            : 'Populated fields from your prompt. Review before saving.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Could not parse draft',
        description: errorMessage(error),
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      aria-label="AI Draft assistant"
      className="rounded-lg border border-line bg-paper shadow-[var(--shadow-card)]"
    >
      <div className="flex items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-primary-soft text-primary">
            <Sparkles className="h-3.5 w-3.5" />
          </span>
          <div>
            <h3 className="text-xs font-semibold text-ink">AI Draft</h3>
            <p className="text-xs text-muted">
              Describe an invoice in plain English to fill or update the form.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-label={open ? 'Collapse AI Draft' : 'Expand AI Draft'}
          className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted transition-[background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:bg-surface hover:text-ink active:scale-[0.97]"
        >
          {open ? 'Hide' : 'Show'}
          <ChevronDown
            className={cn(
              'h-3.5 w-3.5 transition-transform duration-[180ms] ease-[var(--ease-out)]',
              open && 'rotate-180',
            )}
          />
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-surface/40 px-4 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Input
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void runParse(prompt);
                }
              }}
              placeholder="Describe an invoice or ask to update this draft..."
              aria-label="AI invoice prompt"
              disabled={loading}
              className="flex-1 bg-paper"
            />
            <Button
              variant="primary"
              size="sm"
              loading={loading}
              disabled={!prompt.trim() || loading}
              onClick={() => void runParse(prompt)}
              icon={!loading ? <WandSparkles className="h-3.5 w-3.5" /> : undefined}
              className="h-9 shrink-0 px-3.5"
            >
              Apply draft
            </Button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <span className="text-xs text-subtle">Try:</span>
            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setPrompt(EXAMPLE_PROMPT);
                void runParse(EXAMPLE_PROMPT);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-line bg-paper px-2.5 py-1 text-left text-xs text-muted transition-[border-color,background-color,color,transform] duration-[160ms] ease-[var(--ease-out)] hover:border-line-strong hover:bg-surface hover:text-ink active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-3 w-3 shrink-0 text-primary" />
              <span>{EXAMPLE_PROMPT}</span>
            </button>
          </div>

          {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
        </div>
      )}
    </section>
  );
}
