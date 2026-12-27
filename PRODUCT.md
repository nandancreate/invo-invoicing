# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Freelancers and small service agencies, primarily in India. They invoice clients themselves, often without a dedicated finance team or accounting software, and need GST-ready invoices that are correct without learning accounting jargon. Some also bill export or international clients in other currencies.

## Product Purpose

Invoicely AI lets a freelancer or small agency create a GST-ready invoice in seconds, send or download it, record full or partial payments, and see what is still owed. Success means the user can go from a plain-language description to a sent invoice and a collected payment without leaving the app or hand-checking tax math.

## Positioning

Natural-language invoice drafting paired with server-verified math. The AI extracts client, line-item, tax, and due-date details from a sentence, but every subtotal, discount, CGST/SGST/IGST split, and balance is calculated on the backend, so the assistant can never invent a total.

## Operating Context

- Web app used in a browser on desktop and mobile; no native or offline client.
- India-first invoicing: INR default, GSTIN fields, HSN/SAC codes, place of supply, and intra-state versus inter-state GST.
- Export invoices are supported through alternate currency symbols while retaining the same invoice workflow.
- Payments are recorded manually, including an optional UPI QR code on the invoice; the app does not currently collect money through a payment gateway.
- Invoice delivery is download/print or email when the server has SMTP configured.
- Optional Google sign-in alongside email and password.

## Capabilities and Constraints

- Accounts: registration, login, logout, password reset, optional Google OAuth, onboarding, and account preferences.
- Business profile: identity, address, GSTIN, logo, signature, bank details, UPI ID, invoice prefix/numbering, brand color, default template, currency, and default tax behavior.
- Customers: CRM records with GSTIN, billing details, invoice history, billed/paid/outstanding totals.
- Invoices: manual editor and AI generator, five templates, per-item quantity/rate/tax, discounts, CGST/SGST/IGST/flat/no-tax modes, draft/sent/partially paid/paid/overdue/cancelled statuses, duplicate, PDF, and email.
- Payments: full and partial payments with method, date, reference, and automatic balance/status recalculation.
- Analytics: revenue, billed, outstanding, GST split, monthly trend, status mix, top customers, recent invoices, and notifications.
- Stack in place: React 18 + TypeScript + Vite + Tailwind on the client; Express + MongoDB on the server, with PDFs rendered from HTML by puppeteer-core against a local Edge/Chrome and `qrcode` generating the UPI QR. Natural-language drafting uses the Anthropic SDK with a deterministic fallback parser when the API is unavailable.
- Undecided: paid plans or pricing, team/multi-user accounts, automated payment collection, and tax rules outside India.

## Brand Commitments

- Product name: Invoicely AI.
- The product speaks plainly to freelancers and small agencies; it should not read like enterprise accounting software.

## Evidence on Hand

- The working application in `client/` and `server/` is the primary evidence for behavior and copy.
- No real customer logos, testimonials, case studies, benchmarks, press coverage, or pricing claims were found in the project. Future work must not fabricate them.

## Product Principles

1. **Backend truth over AI guesses.** Money math is computed and verified server-side; the AI only structures the request.
2. **GST correctness by default.** India-first tax behavior is the baseline, with multi-currency support for export clients.
3. **One consistent path from draft to paid.** Invoice, payment, balance, and analytics data must never disagree.
4. **Speed to the first invoice.** Sensible defaults, saved customers, and natural-language entry should remove setup friction.
5. **Clarity for non-accountants.** Labels, empty states, and errors should make sense to a freelancer, not only a finance specialist.
