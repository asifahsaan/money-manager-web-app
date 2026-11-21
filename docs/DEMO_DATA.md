# Demo data — show the app to clients without showing real data

Everything in the demo is **invented**: a made-up person (Adeel Rauf), his made-up family and friends,
made-up balances and bills. The script reads nothing from any real account, and it must never be run
against the real application.

## How to run it

The demo needs its **own empty backend and database**. Two ways:

1. **On your PC (for a screen share or a recording).** Point a backend at a throwaway local database,
   then run:

   ```bash
   cd backend
   npm run demo:seed -- --api http://localhost:3001/api
   ```

2. **A separate demo deployment** (so clients can try it themselves): create a second Neon database
   and a second Render service for it, and a second Vercel deployment pointing at that service. Then:

   ```bash
   npm run demo:seed -- --api https://YOUR-DEMO-BACKEND.onrender.com/api --allow-remote
   ```

Optional: `--password "Something-You-Remember"` to choose the password of the demo accounts. Without it a
random one is made and saved, together with the logins, in `backend/demo-credentials.txt` (git-ignored).

It takes two to three minutes: it goes through the app's own API, one careful step at a time, so every
balance, debt and activity entry is produced by the app's real rules.

### Safety

- It **refuses the real application's address** and any non-local address unless you add `--allow-remote`.
- It refuses to continue if the demo person already has wallets, so it cannot be run twice on one database.
  To start again, use a fresh database.
- It creates 5 accounts. The API allows 5 sign-ups an hour per address, so a second run within the hour
  needs the backend restarted (or a wait).
- Dates are relative to the day you run it, so the data always looks current: four months of history up to today.
- The **Activity Log** (and Split's activity) stamps everything with the moment the demo was created, because it
  records when something was added, not the date of the bill. Run the seed shortly before a demo.

## Who is in it

| Person | Role in the demo | Login |
|---|---|---|
| **Adeel Rauf** | The main demo account. Log in as him. | `adeel.rauf@example.com` |
| Danish Rauf | Brother, admin of the family group | `danish.rauf@example.com` |
| Bilal Rauf | Brother | `bilal.rauf@example.com` |
| Asad Rauf | Brother | `asad.rauf@example.com` |
| Hamza Sheikh | Friend (trip and office groups) | `hamza.sheikh@example.com` |

All use the same password (see above). Log in as the others to show how the same group looks to
somebody else.

## What it covers

### Personal finance (Adeel's "Personal" account, Rs.)

| Area | What is in it |
|---|---|
| **Wallets** | Cash in Hand, Meezan Bank, UBL Savings, JazzCash, Easypaisa (bank and mobile-wallet themes); an Alfalah **credit card** that runs negative; a **Zakat Fund** left out of the total; an **archived** old account |
| **Categories** | The defaults plus custom ones and **sub-categories** (Food → Groceries / Restaurants / Chai; Bills → Electricity / Internet / Mobile / Gas; Transport → Fuel / Ride-hailing) |
| **Transactions** | About 180 over four months: salary, freelance, rent, bonus, dividends, groceries, restaurants, fuel, bills, shopping, health, gifts, a car instalment, and **transfers** between wallets (with ATM fees). Times and memos included |
| **Receipt photos** | A handful of transactions have an attached receipt image |
| **Budgets** | Nine: eight monthly (some over their limit, some close, some fine; one counts **weekdays only**) and one **custom period** |
| **Goals** | Five: on track, almost there, just started, **completed**, and one **past its date**; includes a withdrawal |
| **Debts (udhaar)** | Eight: money lent and borrowed, part-paid, fully paid, **overdue**, **due soon**, with phone and email for reminders, with and without a wallet |
| **Recurring** | Twelve: monthly, weekly (on a chosen day), daily with a time, yearly, a transfer, one with an end date, one **paused** |
| **Reports** | Overview, statistics, calendar, statements (also per person for debts) and the tax-year report fill in by themselves from the above |
| **Activity log** | Every add above is recorded (all stamped with the day the demo was created) |

### A second account (Freelance Studio, $)

Shows that one login can hold several accounts in different currencies: a Payoneer wallet, client income,
subscriptions, a budget, a goal, an unpaid invoice (debt) and a recurring bill.

### Split

| Group | Currency | Shows |
|---|---|---|
| **Ghar – Family House** | Rs. | Five people, one admin, one (Areeba) who **has not joined yet**; electricity, internet, gas, water, grocery bills; a **two-payer** bill; **exact amounts**; an **item-by-item** bill with items for only some people; a bill someone **paid without being in the split**; a surprise bill that leaves one person out; **edits** (who changed what, and how it moved balances); a **deleted** bill; **payments**, one **undone**; unread "new" changes; an open invite link, a revoked one, and one waiting for Areeba |
| **Dubai Weekend** | AED | A trip in another currency; one person with no account who paid and owes; money still outstanding |
| **Office Lunch Club** | Rs. | **Fully settled** ("Settled ✓"), with a **former member** who left and stays on the old bills |
| **Eid Gifts** | Rs. | A brand-new group with nothing in it (the empty state) |

The Split home adds up what Adeel owes and is owed **per currency** (Rs. and AED apart).

## What it does not cover

- The **Admin panel** (it needs an account whose role is set to admin in the database).
- The Android app (it uses the same data; open the demo deployment in it).
- Live **sync between two phones** at the same moment (screens refresh every 30 seconds).
- Currency conversion: each group and each account keeps its own currency.

## Showing it

1. Log in as Adeel. The Overview has a month-end forecast, wallets, budgets near their limit and debts due.
2. **Wallets & Plans** → wallets, budgets, goals, debts (overdue and due soon), recurring.
3. **Statements** and **Tax Report** for the reports. **Activity Log** for the audit trail.
4. **Split** → Ghar: Overview, Bills, Balances (tap a person for the full history between two people),
   Activity (the edits and the deletion).
5. Open a second window logged in as **Danish** to show the same group from another person's side.
