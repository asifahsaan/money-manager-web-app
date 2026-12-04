# Money Manager — Project Progress

## Current Phase
**Phase 4 — Wallet Sub-features — ✅ COMPLETE** (plus post-Phase-4 work below)
**Awaiting approval to start Phase 5**

## Live Deployment (Sep 2026)
| Part | Where |
|---|---|
| Frontend | Vercel — money-manager-web-app.vercel.app |
| Backend | Render free tier — `render.yaml` |
| Database | Neon PostgreSQL |
| Local mirror | SQL Server 2025 on the dev PC (`MoneyManagerMirror`), synced daily — MySQL also supported |

---

## Phase 0: Planning — ✅ COMPLETE
Architecture, screen map, DB schema, API plan, component plan, roadmap, assumptions/questions all written and approved by user.

---

## Phase 1: Foundation — ✅ COMPLETE

### Completed Tasks
- [x] Backend NestJS project setup
- [x] Frontend React + Vite project setup
- [x] MySQL via docker-compose.yml (later replaced by PostgreSQL — see below)
- [x] Prisma schema (13 models, 9 enums, named relations for multi-FK wallets)
- [x] Auth endpoints: POST /auth/register, POST /auth/login, GET /auth/me
- [x] JWT auth guard (JwtAuthGuard, JwtStrategy, passport-jwt)
- [x] User model + UsersService
- [x] Account model + auto-create default account on registration
- [x] Seed 24 default categories (10 income + 14 expense) on new Account
- [x] Accounts CRUD: GET /accounts, GET /:id, POST, PATCH, DELETE
- [x] Global response interceptor `{ success: true, data }`
- [x] Global HTTP exception filter `{ success: false, statusCode, message, path, timestamp }`
- [x] Axios instance with JWT interceptor + 401 auto-redirect to /login
- [x] Zustand auth store + account store (localStorage persistence)
- [x] TanStack Query v5 (QueryClientProvider, staleTime 2min)
- [x] Dashboard layout: Sidebar (desktop ≥lg) + BottomNav (mobile)
- [x] Login page — React Hook Form + Zod validation
- [x] Register page — React Hook Form + Zod + cross-field confirm password
- [x] Protected routes — DashboardLayout redirects unauthenticated to /login
- [x] AuthLayout — redirects authenticated users away from /login, /register
- [x] AccountSelector dropdown in header
- [x] Theme/design tokens: amber primary, income blue, expense red, transfer gray
- [x] Custom CSS utilities: .card, .amount-income, .amount-expense, etc.
- [x] Placeholder pages for /transactions, /calendar, /statistics, /wallet
- [x] TypeScript: zero errors (backend `tsc --noEmit` ✅, frontend `tsc --noEmit` ✅)
- [x] Frontend production build: ✅ (426 kB JS bundle)
- [x] Backend NestJS build: ✅
- [x] UI manually verified via preview (login, register, desktop sidebar, mobile bottom nav)

---

## Phase 2: Transactions — ✅ COMPLETE

### Completed Tasks
- [x] Wallet CRUD (cash / bank / card / e-wallet types)
- [x] Transaction CRUD (income / expense / transfer)
- [x] Atomic wallet balance recalculation (`$transaction` for every change)
- [x] Transfer: debits from-wallet, credits to-wallet, excluded from P&L
- [x] Transaction list endpoint with filters: date range, type, category, wallet
- [x] Pagination (offset-based) with total count
- [x] CSV export endpoint
- [x] Frontend: Transaction list page with filters and grouped-by-date view
- [x] Add/Edit transaction modal with photo attachment support
- [x] Balance display per wallet in the wallet page

---

## Phase 3: Calendar & Statistics — ✅ COMPLETE

### Completed Tasks
- [x] Calendar page with monthly view
- [x] Daily income/expense markers on calendar days
- [x] Click day to see transactions for that date
- [x] Statistics page with Recharts charts
- [x] Monthly income vs expense bar chart
- [x] Category breakdown pie/donut chart
- [x] Period selector (week / month / year / custom)
- [x] Fixed calendar query key to use `['calendar-transactions', ...]`
- [x] Fixed `@Max(200)` → `@Max(1000)` on limit DTO so calendar `limit: 1000` queries work

---

## Phase 4: Wallet Sub-features — ✅ COMPLETE

### Completed Tasks
- [x] Budget module: create, list, delete budgets per category with spent tracking
- [x] Saving Goals module: create goals, deposit/withdraw with wallet balance sync
- [x] Debt Tracker: payable and receivable debts, record payments/collections
- [x] Recurring Transactions: template-based, store next occurrence date
- [x] Wallet page with 4 sub-tabs: Wallets | Budget | Goals | Debts | Recurring
- [x] All sub-tab create/edit forms converted from inline panels to modal overlays
  - BudgetTab: "New Budget" modal
  - GoalsTab: "New Goal" modal + "Deposit/Withdraw" entry modal
  - DebtTab: "New Debt" modal + "Record Payment/Collection" modal
  - RecurringTab: "New Recurring" modal
- [x] Modal pattern: `fixed inset-0 z-50` overlay with `bg-black/40` backdrop, bottom-sheet on mobile, centered on desktop
- [x] Fixed UTC timezone bug in `buildDates` and `buildWhere` in `transactions.service.ts`
  - `new Date(dateStr + 'T00:00:00')` (local time) → `new Date(dateStr + 'T00:00:00.000Z')` (UTC)
  - Prevents date shifting for users in UTC+ timezones (e.g. PKT UTC+5)

---

## Post-Phase-4 Work — ✅ COMPLETE

- [x] Admin panel with role-based access (USER / ADMIN / SUPERADMIN) and BI reports
- [x] Change email with password confirmation
- [x] Show/hide balance toggles (persisted to localStorage)
- [x] Debt improvements: entry editing, wallet labels, auto Loan/Debt category, full reversal on delete
- [x] Opening Balance transactions hidden from list and excluded from statistics
- [x] Statistics redesign: Expense/Income structure cards, donut click filtering
- [x] Public landing page at `/`
- [x] Capacitor Android wrapper (APK build), native-friendly UX (safe-area, back button, status bar)
- [x] **Aug 2026:** Railway trial expired (data lost) → moved to **Render (backend) + Neon (PostgreSQL)**
  - Prisma provider switched MySQL → PostgreSQL, fresh `20260824201624_init` migration
- [x] JSON backup/restore scripts (`npm run backup`, `npm run restore <file>`)
- [x] **Sep 2026:** Local database mirror of production (MySQL or SQL Server, chosen by `MIRROR_DATABASE_URL`)
  - `npm run mirror:setup` builds `prisma/mirror/schema.prisma` from the main schema and pushes it
  - SQL Server adaptation: enums → NVARCHAR, NVARCHAR for text, no DB-level FKs, plain INT ids
  - `npm run mirror:sync` copies every table Neon → local mirror in one transaction, saves a daily JSON snapshot (keeps 30), logs to `backups/mirror-sync.log`
  - Shrink guard: aborts if production has < 50% of the mirror's rows (protects against a wiped host)
  - `scripts/mirror/register-daily-task.ps1` registers a daily Windows Scheduled Task
- [x] Stopped committing `backend/dist` (Render builds it); docs updated for PostgreSQL

## Security & Correctness Hardening (Sep 2026) — ✅ COMPLETE

Found in a full code review; verified end-to-end against an isolated Postgres (19/19 checks).

- [x] **Cross-account tampering fixed** — every `walletId` / `categoryId` / `parentCategoryId` in
  transactions (create + update), goals, debts, recurrings, budgets and categories must belong to the
  same account (`src/common/utils/ownership.ts`). Before: any user could change another user's wallet
  balance by guessing its id.
- [x] App refuses to start without `JWT_SECRET` (no more `'fallback-secret'`)
- [x] Deactivated / deleted users are rejected at login and on every request (JWT re-validated)
- [x] Rate limiting (`@nestjs/throttler`): 300 req/min/IP globally, login 10/15 min, register 5/hour,
  change password/email 5/15 min; `trust proxy` set for Render
- [x] `helmet` security headers (cross-origin resource policy kept open for `/uploads` images)
- [x] Search is case-insensitive again (lost in the MySQL → PostgreSQL switch)
- [x] Opening balance marked by `transactions.isOpeningBalance` (migration `20260926000000`, backfilled)
  instead of matching the description text — fixes it reappearing under the wallet filter and
  user transactions named "Opening Balance" disappearing
- [x] Goal/debt/statistics dates parsed as UTC (same fix as transactions had)

- [x] **What's New** panel in the header — full release history (v1.0.0 → v1.6.0) from
  `frontend/src/data/releases.ts`, red dot until the user opens the latest release

## UI/UX Redesign — v1.7.0 (Sep 2026) — ✅ COMPLETE

- [x] Token-based design system (CSS variables) — brand moved from amber to indigo for WCAG-AA
  contrast on buttons; income = emerald, expense = rose
- [x] Dark mode (light / dark / system), no flash on load; Appearance setting in Settings
- [x] New app shell: sidebar with user card, header with page title + "Add transaction",
  5-tab mobile nav, collapsible sidebar remembered
- [x] New **Overview** home: net worth, income/expense vs last month, savings rate, 6-month cash
  flow, wallets, recent transactions, top spending, budgets, goals
- [x] Split-screen login/register; landing page on the new brand
- [x] Bundle: route code-splitting + curated icon map — first load 427 KB → 167 KB gzip
- [x] Fixed: all category icons rendered as "Tag"; stale stats/calendar/budgets after adding a
  transaction; "Rs." wrapping onto its own line; E-wallet icon never matched

## Statements — v1.8.0 (Sep 2026) — ✅ COMPLETE

- [x] `GET /api/statements?accountId&walletId?&startDate&endDate` — bank-style ledger rebuilt from
  transactions: opening balance, debit/credit per row, running balance, totals, closing balance
  (Decimal math). One wallet, or all wallets included in the total (internal transfers net out;
  their fee is a debit).
- [x] Statements page (monthly or custom range, wallet picker, preview) + PDF (jsPDF, lazy-loaded)
  and CSV (UTF-8 BOM for Excel) downloads
- [x] Verified: every wallet's all-time closing = its current balance; combined closing = net worth;
  month opening = previous month closing

## Debt Reminders, Phase 1 — v1.9.0 (Sep 2026) — ✅ COMPLETE

- [x] `debts.dueDate`, `contactPhone`, `contactEmail` (migration `20260930000000`); validated in DTOs,
  `null` clears a field on update
- [x] In-app reminders: due/overdue chips on debt cards, header bell with count + list,
  "Debts due" card on Overview (overdue or due within 3 days)
- [x] Click-to-send WhatsApp (`wa.me`, PK numbers normalised to 92…) and email (`mailto:`) with
  editable Roman Urdu / English templates; offered right after creating a debt with a contact
- [ ] Phase 2 (not built): automatic emails via Resend + daily cron (GitHub Actions / cron-job.org)

## Tax Year Report & Audit — v1.10.0 (Sep 2026) — ✅ COMPLETE

- [x] `GET /api/tax-report?accountId&period=tax|calendar&year` — tax year = 1 Jul (N-1) – 30 Jun N
- [x] Income grouped under ITO 2001 heads (salary, property, business, capital gains, other sources);
  personal expenses under wealth-statement heads; loan, goal, transfer and opening-balance movements
  excluded as capital
- [x] Wealth reconciliation: opening net assets (wallets rebuilt from transactions + goals +
  receivables − payables) + income − expenses ± known adjustments = closing; residual must be 0
- [x] Audit checks: wallet mismatch, unreconciled wealth, uncategorised, duplicates, future-dated,
  negative wallets, non-cash loans, opening balances in period, large expenses without receipt,
  loans open > 1 year
- [x] Category → head mapping with keyword defaults + per-account overrides (`settings` table,
  `GET/PUT /api/tax-report/mapping`)
- [x] Page + PDF + CSV with ITO 2001 section references (`frontend/src/lib/fbr-references.ts`,
  last reviewed 30 Sep 2026) and a clear "not tax advice / not an FBR certification" disclaimer
- [x] Verified: 22 API checks — residual 0.00 for tax and calendar periods, closing wallets = live
  balances, loans/goals excluded from income, remap keeps reconciliation

### Still open from the review
- Attachments stored on Render's ephemeral disk and served without auth → move to cloud storage
- No automated tests; no wallet-balance reconciliation job
- Money math uses `Number()` in debt/goal services instead of Decimal
- Recurring transactions only run when executed manually
- Render free-tier cold starts; onboarding; privacy policy / account deletion / data export

---

## Split Module — v1.18.0 (Nov 2026) — ✅ BUILT, NOT RELEASED

Branch `feature/split-module` (not merged, not pushed). Plan and decisions: `docs/SPLIT_MODULE_PLAN.md`.

Phase 1 — groups
- [x] Tables `split_groups`, `split_group_members`, `split_invites` (migration `20261116000000_split_groups`)
- [x] Groups, members (incl. people added by name before they join), invite links, roles (owner / admin / member)
- [x] Start-screen preference (`GET/PUT /users/me/preferences`, stored in `settings`): Money Manager or Split opens first
- [x] Split in the sidebar and the phone tab bar; Calendar moved to a new phone "More" menu, which also gives phones Statements, Tax Report, Activity Log, Settings and Log out
- [x] Eye button on every password box (login, register, settings)

Phase 2 — bills
- [x] Tables `split_expenses`, `split_expense_items`, `split_expense_payers`, `split_shares`, `split_settlements`, `split_activity` (migration `20261116010000_split_bills`)
- [x] `split-math.ts`: all arithmetic in whole paisa — equal split, who-owes-whom per bill, pair balances, member totals. Unit tests: `npm run test:split` (Node's own test runner; jest is configured in package.json but not installed)
- [x] Bills (one amount or item by item; equal or exact shares; one or several payers), payments, balances, ledger between two members, activity log with the balance change of every action, unread counts
- [x] Anyone may edit any bill; delete is for the person who added it or an admin; every change is logged
- [x] Nobody leaves or is removed with a balance; people who leave stay on old bills as former members
- [x] Frontend: group screen with Bills / Balances / Activity / Members tabs, add/edit bill sheet, bill detail with history, settle-up sheet, pair ledger

Design pass (from the interactive UI prototype, `Split_Module_Interactive_Prototype.html`)
- [x] Kept the single Money Manager sidebar: Split is one item in it, no second sidebar (decided 21 Nov 2026)
- [x] Group banner with icon (new column `split_groups.icon`, migration `20261121000000_split_group_icon`, fixed list of 9 emojis), Overview tab (latest bills, who owes whom, Settle up / Invite), category filter on bills
- [x] Split home: "You are owed" / "You owe" totals kept apart by currency (the prototype added Rs. and AED together), Add bill from the home with a group chooser
- [x] Live "✓ Balanced / Short by" bar under paid amounts and exact shares
- [x] A payment cannot exceed what is owed: checked in the sheet and on the server
- [x] Not taken from the prototype: second sidebar, separate Invitations page, cross-group Balances and Activity pages (a global activity feed would need a new endpoint), 9–10px text

Access rule: every split request is checked against group membership; the module imports no finance module and creates nothing in a member's personal account.

Checked: backend and frontend typecheck and build; 10 arithmetic tests; 126 API checks (55 groups + 71 bills) and a browser run-through on desktop and phone size, all against a throwaway local Postgres. Production was not touched.

Before this reaches users:
- Merge and push; Render applies the three split migrations on deploy.
- Then add the nine split tables to `backend/scripts/lib/tables.ts` (parents first: groups, members, invites, expenses, items, payers, shares, settlements, activity) and re-run `npm run mirror:setup`. Doing it before production has the tables makes the nightly mirror sync fail.
- Rebuild the Android APK if the app should have Split.
- `npm run lint` cannot run in either project: ESLint is not installed.

Demo data (21 Nov 2026): `backend/scripts/demo/seed-demo.mjs` (`npm run demo:seed`) fills an EMPTY demo backend, through the
app's own API, with an invented person and family: 8 wallets, ~180 transactions, receipts, budgets, goals, debts,
recurring items, a second dollar account, and four Split groups. It refuses the real production host and non-local hosts
without `--allow-remote`. How to use it and what it covers: `docs/DEMO_DATA.md`.
`demo-local/` runs the whole demo on one PC with one command (`npm start`): own embedded database, backend, website, first-time seeding.

Not built (see the plan): link to the personal ledger (Phase 3), recurring bills and push notifications (Phase 4), percentage splits, an owner override for removing a member who still has a balance.

---

## Payment Auto-Capture (Android) — v1.19.0 (Dec 2026) — ✅ BUILT, NOT TESTED ON A PHONE

Details: `docs/PAYMENT_CAPTURE.md`.

- [x] Native NotificationListenerService + on-device queue + `PaymentNotifications` Capacitor plugin
- [x] Parser for Google Wallet / JazzCash / Easypaisa / bank alerts (`npm run test:capture`, 15 cases)
- [x] "Payments detected" banner + review sheet (wallet/category suggestions, duplicate warning, ignore app)
- [x] Settings → Auto-capture payments (access, pause, ignored apps, Android 13 restricted-settings help)
- [x] Privacy page disclosure
- [ ] **Java code not compiled yet** — no Android SDK on the dev PC; build and test on a phone
- [ ] Collect real (anonymised) bank/wallet notifications into the parser tests

---

## Bug Fixes Applied

| Bug | Root Cause | Fix |
|-----|-----------|-----|
| Calendar shows Rs. 0 | `@Max(200)` on limit DTO rejected `limit: 1000` with 400 | Changed to `@Max(1000)` in `query-transaction.dto.ts` |
| Transactions created but not shown | `new Date('2026-07-01T00:00:00')` parsed as local time (PKT) → UTC date shifts to June 30 | Append `.000Z` to force UTC in `buildDates` and `buildWhere` |
| Inline forms blocked empty state UI | Empty-state guard `budgets.length === 0 && !showForm` hid empty-state while form was modal | Removed `!showForm`/`!showCreate` guards from empty-state conditions |

---

## How to Run

### Prerequisites
- Node.js 18+
- PostgreSQL: a Neon branch, or `docker compose up -d postgres`
- (Optional) MySQL 8 or SQL Server for the local mirror

### Backend
```bash
cd backend
cp .env.example .env        # DATABASE_URL (Postgres), JWT_SECRET, optional MIRROR_DATABASE_URL
npm install
npx prisma migrate deploy
npm run start:dev            # http://localhost:3001
```

### Frontend
```bash
cd frontend
npm install
npm run dev                  # http://localhost:5173
```

### Local database mirror
```bash
cd backend
npm run mirror:setup         # once, and after every schema migration
npm run mirror:sync          # manual run; the scheduled task runs it daily
```

---

## Phase 5 — Proposed Scope (Awaiting Approval)
- File/photo attachments for transactions (upload, display, delete)
- Profile settings page (name, email, password change, currency preference)
- App-wide currency formatting using user's preferred currency
- Notification/reminder system for recurring transactions due
- Dark mode support
- PWA manifest + service worker for offline capability
