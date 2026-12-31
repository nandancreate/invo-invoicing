import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  agent,
  app,
  clearDatabase,
  connectTestDatabase,
  disconnectTestDatabase,
  getCsrf,
  registerUser,
} from './helpers.js';

const appInstance = app();
const originalGeminiKey = process.env.GEMINI_API_KEY;

beforeAll(connectTestDatabase);
afterAll(disconnectTestDatabase);
beforeEach(clearDatabase);

afterEach(() => {
  vi.unstubAllGlobals();
  if (originalGeminiKey === undefined) {
    delete process.env.GEMINI_API_KEY;
  } else {
    process.env.GEMINI_API_KEY = originalGeminiKey;
  }
});

describe('AI invoice draft parser', () => {
  it('enforces authentication (401) and CSRF (403)', async () => {
    const anonAgent = agent(appInstance);
    const anonCsrf = await getCsrf(anonAgent);

    await anonAgent
      .post('/api/ai/parse-invoice')
      .set('x-csrf-token', anonCsrf)
      .send({ prompt: 'Logo design at ₹5000' })
      .expect(401);

    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'ai-auth@example.com' });

    await authAgent
      .post('/api/ai/parse-invoice')
      .send({ prompt: 'Logo design at ₹5000' })
      .expect(403);
  });

  it('parses items, qty, unitPricePaise, gstRateBps, dueDays, clientName, notes, discountPaise, and hsn via rules parser', async () => {
    delete process.env.GEMINI_API_KEY;
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'ai-rules@example.com' });
    const csrf = await getCsrf(authAgent);

    const res = await authAgent
      .post('/api/ai/parse-invoice')
      .set('x-csrf-token', csrf)
      .send({
        prompt:
          '2x UI Design at ₹15000 and Brand Audit at Rs 5000 for Acme Corp with 12% gst net 30 days hsn 998314 discount ₹1000 notes: Pay via NEFT',
      })
      .expect(200);

    expect(res.body.source).toBe('parser');
    expect(res.body.draft).toMatchObject({
      clientName: 'Acme Corp',
      dueDays: 30,
      discountPaise: 100_000,
      notes: 'Pay via NEFT',
    });
    expect(res.body.draft.items).toEqual([
      {
        qty: 2,
        description: 'UI Design',
        unitPricePaise: 1_500_000,
        gstRateBps: 1200,
        hsn: '998314',
      },
      {
        qty: 1,
        description: 'Brand Audit',
        unitPricePaise: 500_000,
        gstRateBps: 1200,
        hsn: '998314',
      },
    ]);
    expect(res.body.missingFields).toEqual([]);
  });

  it('accepts currentDraft with a blank placeholder row without returning 400', async () => {
    delete process.env.GEMINI_API_KEY;
    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'ai-blank-row@example.com' });
    const csrf = await getCsrf(authAgent);

    const res = await authAgent
      .post('/api/ai/parse-invoice')
      .set('x-csrf-token', csrf)
      .send({
        prompt: 'Website redesign for Studio Beta at ₹40000 due in 15 days',
        currentDraft: {
          items: [
            {
              description: '',
              qty: 1,
              unitPricePaise: 0,
              gstRateBps: 1800,
              hsn: '',
            },
          ],
        },
      })
      .expect(200);

    expect(res.body.source).toBe('parser');
    expect(res.body.draft.clientName).toBe('Studio Beta');
    expect(res.body.draft.dueDays).toBe(15);
    expect(res.body.draft.items).toHaveLength(1);
    expect(res.body.draft.items[0]).toMatchObject({
      description: 'Website redesign',
      qty: 1,
      unitPricePaise: 4_000_000,
      gstRateBps: 1800,
    });
  });

  it('uses x-goog-api-key header (no ?key= query param) and system_instruction when GEMINI_API_KEY is set, and falls back to parser on errors', async () => {
    process.env.GEMINI_API_KEY = 'stub-gemini-key-secret';

    const authAgent = agent(appInstance);
    await registerUser(authAgent, { email: 'ai-gemini@example.com' });
    const csrf = await getCsrf(authAgent);

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      draft: {
                        clientName: 'Orion Labs',
                        dueDays: 14,
                        items: [
                          {
                            description: 'Design Sprint',
                            qty: 1,
                            unitPricePaise: 2_500_000,
                            gstRateBps: 1800,
                            hsn: '998313',
                          },
                        ],
                      },
                      missingFields: [],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', fetchMock);

    const successRes = await authAgent
      .post('/api/ai/parse-invoice')
      .set('x-csrf-token', csrf)
      .send({ prompt: 'Design Sprint for Orion Labs at ₹25,000 due in 14 days' })
      .expect(200);

    expect(successRes.body.source).toBe('gemini');
    expect(successRes.body.draft.clientName).toBe('Orion Labs');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
    );
    expect(calledUrl).not.toContain('?key=');
    expect(calledUrl).not.toContain('stub-gemini-key-secret');

    const headers = calledInit.headers as Record<string, string>;
    expect(headers['x-goog-api-key']).toBe('stub-gemini-key-secret');

    const bodyJson = JSON.parse(String(calledInit.body)) as {
      system_instruction?: { parts?: Array<{ text?: string }> };
      contents?: Array<{ role?: string; parts?: Array<{ text?: string }> }>;
    };
    expect(bodyJson.system_instruction?.parts?.[0]?.text).toBeTruthy();
    expect(bodyJson.contents?.[0]?.parts?.[0]?.text).toContain('Orion Labs');

    // Non-ok response falls back cleanly to parser.
    fetchMock.mockResolvedValueOnce(new Response('Upstream error', { status: 502 }));
    const nonOkRes = await authAgent
      .post('/api/ai/parse-invoice')
      .set('x-csrf-token', csrf)
      .send({ prompt: 'Audit for Orion Labs at ₹10000' })
      .expect(200);
    expect(nonOkRes.body.source).toBe('parser');
    expect(nonOkRes.body.draft.items[0].unitPricePaise).toBe(1_000_000);

    // Invalid JSON from Gemini falls back cleanly to parser.
    fetchMock.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: '{not-valid-json' }] } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const badJsonRes = await authAgent
      .post('/api/ai/parse-invoice')
      .set('x-csrf-token', csrf)
      .send({ prompt: 'Retainer for Orion Labs at ₹20000' })
      .expect(200);
    expect(badJsonRes.body.source).toBe('parser');
    expect(badJsonRes.body.draft.items[0].unitPricePaise).toBe(2_000_000);
  });
});
