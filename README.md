# Invo

`invo.in` · `useinvo.com`

**Live Demo:** [https://invo-web-chi.vercel.app](https://invo-web-chi.vercel.app)

![Invo Overview](./docs/screenshots/overview-light.png)
![Invo Overview Dark](./docs/screenshots/overview-dark.png)
![Invo Invoices Ledger](./docs/screenshots/invoices-ledger.png)
![Invo Clients Directory](./docs/screenshots/clients-directory.png)
![Invo Settings Studio](./docs/screenshots/settings-studio.png)

A compact, GST-ready invoicing workspace for freelancers and small studios. Create clients,
build invoices with live totals, download branded PDFs, and track what is open, paid, or past due.
Uses the **Slant** hairline-outline brand mark (`invo-favicon.svg`, served from
`client/src/app/icon.svg` and `client/public/favicon.svg`) with Forest Sage accent.

- **Client:** Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4, TanStack Query,
  React Hook Form, Zod, lucide-react
- **Server:** Node.js, Express 5, TypeScript, MongoDB, Mongoose, Zod
- **Auth:** short-lived access token plus rotating refresh token, both in HTTP-only cookies
- **Money:** integer paise everywhere; every total is recalculated on the server

## Features

- Email/password registration and sign-in, forgot/reset password, sign-out everywhere
- Owner-scoped clients and invoices; one account can never read another account's data
- Invoice list with status tabs and counts, debounced search, pagination, row actions
- Create/edit invoice with accordion form, repeatable line items, GST mode, live preview,
  save-as-draft or save-and-open, and mobile form/preview tabs
- Client directory with search, add/edit modal, invoice counts, and billed totals
- Settings for business identity, GSTIN, signature, bank details, and UPI
- Server-rendered PDF invoices with business, client, line items, tax, notes, bank details,
  and signature
- Loading skeletons, empty states, inline errors, toasts, keyboard-friendly menus, and
  responsive table/card layouts
- Auth rate limits, CSRF double-submit checks, Helmet headers, bcrypt password hashing,
  refresh-token rotation with reuse detection, and revocation on logout/reset

## Requirements

- Node.js 20.9 or newer
- npm 10 or newer
- MongoDB 7+ locally, or a MongoDB Atlas connection string

## Local setup

```bash
npm install
cp server/.env.example server/.env
```

Fill in `server/.env`:

```dotenv
MONGO_URI=mongodb://127.0.0.1:27017/ledgerly
JWT_ACCESS_SECRET=<at-least-32-random-characters>
JWT_REFRESH_SECRET=<a-different-32-plus-character-secret>
CLIENT_ORIGIN=http://localhost:3000
```

Generate secrets with:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Start both apps:

```bash
npm run dev
```

- Web: <http://localhost:3000>
- API health: <http://localhost:5000/api/health>

Next.js rewrites `/api/*` to the Express server, so cookies stay same-origin in both
development and production. The proxy target defaults to `http://127.0.0.1:5000` and can be
overridden with `API_PROXY_TARGET` in `client/.env`.

### Demo data

```bash
npm run seed
```

Seeds 5 clients and 14 invoices for the demo workspace:

- Email: `demo@ledgerly.app`
- Password: `Demo1234!`

The seed is idempotent: it replaces the demo user's previous clients, invoices, and sessions.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Run client and server together |
| `npm run build` | Build the server, then the client |
| `npm run typecheck` | Type-check both workspaces |
| `npm test` | Run server tests (Vitest + in-memory MongoDB) |
| `npm run seed` | Insert or refresh demo data |
| `npm run start` | Start the built server |

## Environment

Server variables (`server/.env`):

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGO_URI` | Yes | Local or Atlas connection string |
| `JWT_ACCESS_SECRET` | Yes | 32+ random characters |
| `JWT_REFRESH_SECRET` | Yes | 32+ different random characters |
| `PORT` | No | Defaults to `5000` |
| `CLIENT_ORIGIN` | No | Defaults to `http://localhost:3000` |
| `COOKIE_DOMAIN` | No | Set only when sharing cookies across subdomains |
| `RESET_TOKEN_IN_RESPONSE` | No | Local/testing convenience; must stay `false` in production |

Client variables (`client/.env`):

| Variable | Required | Notes |
| --- | --- | --- |
| `API_PROXY_TARGET` | No | Express origin used by the `/api/*` rewrite |

Only non-secret defaults live in `.env.example` files. Never commit real `.env` files.

## Architecture

```
client/                 Next.js App Router
  src/app/(auth)/       login, register, forgot/reset password
  src/app/(app)/        invoices, clients, settings (auth-gated shell)
  src/components/       UI primitives, invoice editor, preview, lists, layout
  src/lib/              API wrapper, money/date helpers, Zod schemas
  src/proxy.ts          optimistic page redirects; the API is the real gate

server/                 Express API
  src/routes/           auth, me, clients, invoices, health
  src/services/         sessions, invoice totals/search/permissions
  src/models/           User, Client, Invoice, RefreshToken, PasswordResetToken
  src/lib/              money, auth, PDF generation
  src/middleware/       requireAuth, CSRF
  test/                 auth, user isolation, totals
```

### API overview

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `POST /api/auth/refresh`, `GET /api/auth/me`, `GET /api/auth/csrf`
- `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`
- `GET/PATCH /api/me`
- `GET/POST /api/clients`, `GET/PATCH/DELETE /api/clients/:id`
- `GET/POST /api/invoices`, `GET/PUT/DELETE /api/invoices/:id`
- `PATCH /api/invoices/:id/status`, `POST /api/invoices/:id/mark-paid`
- `GET /api/invoices/next-number`, `GET /api/invoices/:id/pdf`

Invoice totals are never trusted from the client. The API recomputes subtotal, tax, and total
in paise from line items and the GST mode. Invoice numbers are unique per owner; the API
retries automatically if a concurrently generated number collides. "Past Due" is derived from
an open invoice's due date and is not stored.

### Security model

- Passwords are hashed with bcrypt; `passwordHash` is excluded from queries by default.
- Access tokens are short-lived; refresh tokens rotate on every refresh. Reusing a revoked
  token revokes the whole session family.
- Cookies are HTTP-only, `SameSite=Lax`, and `Secure` in production.
- Every mutating API call requires the `ledgerly_csrf` double-submit token, in addition to an
  authenticated session.
- All client and invoice queries filter by the authenticated owner; ownership is re-checked on
  reads, updates, deletes, PDFs, and status changes.
- Auth endpoints and API traffic are rate-limited. Helmet sets security headers.
- Sign-out and password reset revoke refresh tokens. Reset tokens are stored hashed and expire.

## Tests

```bash
npm test
```

The server suite uses Vitest, Supertest, and `mongodb-memory-server`:

- registration, login, logout, refresh rotation, and CSRF enforcement
- cross-user isolation for clients, invoices, updates, deletes, and PDFs
- paise totals, GST modes, quantities, and server-side recalculation

## Deployment

Use a managed MongoDB (for example Atlas), deploy the Express API to a Node host, and deploy
the Next.js client separately. Keep the browser talking to one origin by using the Next.js
`/api/*` rewrite.

1. **Database:** create an Atlas cluster, database user, and network rule. Copy the connection
   string into `MONGO_URI`.
2. **API host** (Render, Railway, Fly.io, or similar):
   - Build: `npm install && npm run build --workspace server`
   - Start: `npm run start` (runs `node server/dist/server.js`)
   - Environment: `NODE_ENV=production`, `MONGO_URI`, `JWT_ACCESS_SECRET`,
     `JWT_REFRESH_SECRET`, `CLIENT_ORIGIN=https://your-web-domain`,
     `RESET_TOKEN_IN_RESPONSE=false`
   - The server trusts one proxy hop; keep that in mind if you add another proxy layer.
3. **Web host** (Vercel or a Node host using `client/.next/standalone`):
   - Set `API_PROXY_TARGET=https://your-api-domain`
   - Root directory `client` if the host installs per workspace; otherwise run the root
     `npm run build` and start `client/.next/standalone/server.js`
   - Serve over HTTPS so production cookies are `Secure`
4. Run `npm run seed` once only if you want the demo workspace in production.
5. Verify `https://your-web-domain/api/health` reaches the API, then sign in and download a
   PDF.

If you expose the API on a different origin instead of using the rewrite, cookies become
cross-site; that requires a deliberate `SameSite=None; Secure` cookie setup and CORS
credentials, which this app intentionally avoids.
