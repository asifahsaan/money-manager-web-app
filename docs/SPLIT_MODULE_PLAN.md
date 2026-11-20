# Split Module — Plan for Phase 1 and Phase 2

Status: **approved 16 Nov 2026. Phases 1 and 2 are built on branch `feature/split-module` (v1.18.0, not released).**
Where the build differs from this plan is listed in section 11.
Written: 16 Nov 2026 · App version at time of writing: 1.17.0

## 1. What we are building

A "Split" module inside Money Manager for sharing costs inside a group (first use: brothers
sharing household bills and shopping).

- One person pays a bill, the module works out each person's share and who owes whom.
- Every member has their own login and sees the same group ledger.
- It must work fully on its own. A member who never touches wallets, budgets or statistics still
  sees everything about the split: what they owe, to whom, for what, on which date and time.
- It replaces the separate Umrah Expenses app (Firebase) as the pattern, with a better UI.

### Phases

| Phase | Scope | In this plan |
|---|---|---|
| 1 | Groups, members, invites, roles, start screen | Yes — built |
| 2 | Bills, shares, balances, settle up, activity | Yes — built |
| 3 | Optional link to the personal ledger (auto transaction + debt entries) | Later |
| 4 | Recurring bills, reminders, push notifications | Later |

## 2. Rules the design follows

1. **Private stays private.** Split endpoints never read or return wallets, transactions, budgets,
   goals or personal debts. Every split request is checked against group membership, not account
   ownership.
2. **The split ledger is the source of truth.** Phase 3 entries in a personal account will be
   copies made from it, never the other way round.
3. **Money is `Decimal(18,2)`, and shares are stored.** Each person's share of each item is saved
   as an exact amount, so the numbers never drift from rounding (the Umrah app recalculated with
   floating point on every screen).
4. **Nothing with history is hard-deleted.** Bills and payments are soft-deleted; members are
   marked as left. This avoids the Umrah bug where removing a member made money disappear.
5. **Schema stays portable** to MySQL and SQL Server for the mirror: no arrays, no `Json` columns
   in the new tables.
6. **Business logic lives in the backend**, per `docs/CLAUDE.md`. The frontend only displays.

## 3. Database (one migration per phase)

### Phase 1 tables

**`split_groups`** — id, name, currency (default from the creator's account), icon, color,
createdByUserId, archived, createdAt, updatedAt.

**`split_group_members`** — id, groupId, userId (nullable), displayName, role, status, lastSeenAt,
joinedAt, createdAt.
- `userId` is null for a **placeholder**: a person added by name before they register. Bills can
  already be split with them. When they join, the placeholder is claimed and keeps its history.
- `role`: `OWNER`, `ADMIN`, `MEMBER`.
- `status`: `ACTIVE`, `LEFT`, `REMOVED`.
- Unique on (groupId, userId).

**`split_invites`** — id, groupId, code (unique, random), memberId (nullable: which placeholder
this invite claims), createdByMemberId, expiresAt, usedAt, revokedAt.

### Phase 2 tables

**`split_expenses`** (a bill) — id, groupId, title, totalAmount, date, time, datetime, category,
note, createdByMemberId, updatedByMemberId, deletedAt, createdAt, updatedAt.

**`split_expense_items`** — id, expenseId, name, amount, splitType (`EQUAL` or `EXACT`),
sortOrder. A simple bill has one item.

**`split_expense_payers`** — id, expenseId, memberId, amount. One row per person who paid.
Payers must add up to the bill total.

**`split_shares`** — id, itemId, memberId, amount. One row per person per item. Shares must add
up to the item amount.

**`split_settlements`** (a payment between two members) — id, groupId, fromMemberId, toMemberId,
amount, date, time, note, createdByMemberId, deletedAt, createdAt.

**`split_activity`** — id, groupId, actorMemberId, entity (`EXPENSE`, `SETTLEMENT`, `MEMBER`,
`GROUP`), entityId, action, summary (text), balanceNote (text), createdAt. Insert-only.

Equal splits are rounded to 2 decimals; leftover paisa go one each to the first members in a
fixed order, so the shares always add up exactly.

## 4. Roles

| Action | Owner | Admin | Member |
|---|---|---|---|
| See all bills, balances, activity in the group | ✓ | ✓ | ✓ |
| Add a bill | ✓ | ✓ | ✓ |
| Edit a bill | any | any | any |
| Delete a bill | any | any | own only |
| Record a payment | any | any | only where they pay or receive |
| Undo a payment | any | any | own only |
| Invite, add placeholder, remove member | ✓ | ✓ | — |
| Change a member's role | ✓ | — | — |
| Rename, archive group | ✓ | ✓ | — |
| Delete group, transfer ownership | ✓ | — | — |

- A member with an unsettled balance cannot be removed or leave until it is settled (an owner can
  override; the member is then kept in the history as "left").
- Anyone in the group can correct any bill. Every edit and delete is written to the activity log
  with who, when, what it was before and how balances changed, and every other member is notified,
  so a wrong change is seen and can be put right.

## 5. Start screen (replaces "split-only mode")

Decided: nobody loses any part of the app. Every user sees both Money Manager and Split in the
menu; the only choice is which one opens first after signing in.

- Per-user preference `homeScreen` = `overview` or `split`, stored in the existing `settings`
  table and read through `GET/PUT /users/me/preferences`, so it follows the user to every device.
- A person who signs up from an invite link starts with `split`; everyone else with `overview`.
- Changed any time in Settings → Start screen.

## 6. Backend

New module `backend/src/split/`:

- `split-math.ts` — pure functions, no database: equal-share rounding, pairwise balances, pair
  ledger. Ported from the Umrah app's `balances.js`, which passed 14 consistency checks. Covered by
  unit tests.
- `split-access.service.ts` — `member(groupId, userId, minRole)`: the caller's active membership,
  404 for non-members (same as a missing group), 403 below the needed role. Every service call
  starts with it.
- `groups`, `members`, `invites`, `expenses`, `settlements`, `balances`, `activity` services and
  controllers.

### Endpoints (all under JWT)

Phase 1
- `GET /split/groups` · `POST /split/groups` · `GET|PATCH|DELETE /split/groups/:groupId`
- `GET /split/groups/:groupId/members` · `POST …/members` (placeholder) ·
  `PATCH …/members/:memberId` (name, role) · `DELETE …/members/:memberId` · `POST …/leave`
- `POST …/invites` · `GET …/invites` · `DELETE …/invites/:id`
- `GET /split/invites/:code` (preview: group name, who invited) · `POST /split/invites/:code/accept`

Phase 2
- `GET|POST …/expenses` · `GET|PATCH|DELETE …/expenses/:id`
- `GET|POST …/settlements` · `DELETE …/settlements/:id`
- `GET …/balances` — per-pair debts, each member's totals, my summary
- `GET …/balances/pair?a=&b=` — everything between two members
- `GET …/activity` · `POST …/activity/seen`
- `GET /split/summary` — across all my groups: total I owe, total owed to me

Balances are calculated on read from stored shares and payments. A household group has a few
hundred rows, so no stored running totals are needed.

Not touched: the existing audit log (it is per finance account; the split module has its own
activity table) and every existing module.

## 7. Frontend

New folder `frontend/src/pages/split/`, new `services/split.service.ts`, types in `types/`.
Uses the existing design system (semantic classes, `formatCurrency`, light and dark).

| Route | Screen |
|---|---|
| `/split` | My groups, with "you owe" and "you are owed" totals across groups |
| `/split/:groupId` | Group screen with tabs: Bills, Balances, Activity, Members |
| `/join/:code` | Invite landing: shows the group, then login or register, then join |

Group screen
- **Header**: three numbers — you owe, you are owed, your share of spending.
- **Bills tab**: list grouped by date; each row shows title, total, who paid, your share, date
  and time. Search and category filter. Tap for the full breakdown and its history.
- **Add bill** (3 short steps): what and how much → who paid → how to split (equal, exact
  amounts, or item by item). Running totals show at each step and the form cannot be saved while
  totals do not match.
- **Balances tab**: "you owe X to …" and "… owes you Y" with a Settle Up button; tap a person for
  the full ledger between the two of you (which bill raised it, which payment lowered it).
- **Activity tab**: who added, edited or deleted what and when, with the balance change. Unread
  count on the bell.
- **Members tab**: members, roles, placeholders, invite link (copy / share to WhatsApp).

Behaviour
- Errors stay on screen: a failed save keeps the form open with the message (the Umrah app closed
  the form first and lost the entry).
- Other members' changes appear by refetching on focus and every 30 seconds on split screens,
  and at once with the Refresh button already in the header (it reloads data, not the page).
  (No live push; the Umrah app had it from Firebase.)
- Dates default to the device's local date, not UTC.

## 8. Build order

Work happens on a new branch `feature/split-module`; nothing is pushed until asked.

Phase 1
1. Migration + Prisma models for groups, members, invites.
2. Guard, groups and members API.
3. Invites API (create, preview, accept, claim placeholder).
4. `appMode` setting and navigation changes.
5. Frontend: groups list, group shell with Members tab, invite and join flow.
6. Checks: backend build, frontend typecheck and build, manual run with two test users.

Done when: two users can register, one creates "Ghar", invites the other by link, both see the
same members list, and a split-only user sees only the Split screens.

Phase 2
1. Migration + models for expenses, items, payers, shares, settlements, activity.
2. `split-math.ts` with unit tests (the backend has a jest config but no tests and no `ts-jest`
   installed, so the test runner is set up in this step).
3. Expenses API with validation, then settlements, balances, pair ledger, activity.
4. Frontend: Bills, Add bill, bill detail, Balances, Settle Up, pair ledger, Activity.
5. Checks as above, plus a scripted scenario comparing API balances with hand-worked numbers.
6. Release notes entry, version 1.18.0, `PROJECT_PROGRESS.md`, re-run `npm run mirror:setup`.

Done when: the 20K example works end to end — one member pays 20,000 split four ways, the other
three each see 5,000 owed, one settles, and both sides show the reduced balance and the history.

## 9. Decisions (settled 16 Nov 2026)

1. **Who can edit a bill?** Everyone in the group. Each change is logged and all members are
   notified. Considered and not chosen for now: holding an edit until an admin approves it — it
   would block honest corrections whenever the admin is not around. It can be added later as a
   per-group setting if wrong edits become a problem.
2. **Mobile bottom bar.** Split takes Calendar's place. Calendar moved to a new "More" menu in the
   phone header, together with Statements, Tax Report, Activity Log, Settings and Log out.
3. **Placeholder members.** Yes: add a person by name now, they take the name over when they join.
4. **Split types in the first version.** Equal, exact amounts and item-by-item. Percentages later.
5. **Both parts for everyone.** Money Manager and Split are both always available; see section 5.

## 10. Known limits

- The backend runs on Render's free tier and sleeps when idle, so the first request after a quiet
  period is slow. With four people using it daily this will be noticed.
- One currency per group, no conversion.
- No push notifications until Phase 4.
- Until Phase 3, a split does not create any entry in a member's personal Money Manager account.
- An invite link opened on a phone opens the website, not the Android app.
- If an account is deleted by an admin, its group memberships turn back into unclaimed names.

## 11. Where the build differs from the plan

- **Who owes whom is worked out per bill, not per item.** For each bill, a person's position is
  what they paid minus their share of all its items; those who are short owe those who paid
  extra. The totals are the same as the Umrah app's per-item method, the explanation is simpler
  ("on this bill you were 5,000 short"), and it stays exact in whole paisa.
- **Bills have `date` and `time` columns, no separate `datetime`.**
- **Item-by-item bills split each item equally** between the people chosen for it. Exact amounts
  are for one-amount bills. (The API accepts exact shares per item.)
- **No owner override** for removing a member who still has a balance: they must be settled first.
  A payment can be recorded on their behalf by an admin.
- **Deleting a bill**: the person who added it, or an admin. Editing is open to everyone.
- **No `GET /split/summary`**: the groups list already carries each group's "you owe / you are
  owed" and unread count.
- **Categories** are a fixed list: bills, groceries, food, rent, transport, shopping, health,
  travel, other.
- **Tests** use Node's built-in runner (`npm run test:split`), not jest.
- **Look and feel was refined from an interactive UI prototype (21 Nov 2026).** Taken: group banner
  and icon, Overview tab, category filter, "Balanced" bar in the bill form, per-currency totals on the
  Split home, "Add bill" from the home. Not taken: a second sidebar (Split stays one item in the
  Money Manager sidebar, so nothing is split into two navigations), a separate Invitations page, and
  cross-group Balances / Activity pages.
- **A payment cannot be more than what the payer currently owes the payee**; paying someone who is
  owed nothing is refused.
