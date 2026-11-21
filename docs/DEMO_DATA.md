# Demo data — show the app to clients without showing real data

Everything in the demo is **invented**: a made-up person (Adeel Rauf), his made-up family and friends,
made-up balances and bills. The script reads nothing from any real account, and it must never be run
against the real application.

## How to run it

The demo needs its **own empty backend and database**. Two ways:

1. **On your PC, with one command (the easy way for a meeting or a screen share).**
   `demo-local/` starts everything the demo needs on your own computer: its **own small database** (kept
   in `demo-local/data`), the backend and the website. Your real database is never used: the backend there is
   given the demo database's address directly, whatever `backend/.env` says.

   ```bash
   cd demo-local
   npm install        # only the first time
   npm start
   ```

   The first start fills the demo data (about 3 minutes). It then opens the website at
   `http://localhost:5173` and prints the login:

   - Email `adeel.rauf@example.com`, password `Demo@2026` (set `DEMO_PASSWORD` before `npm start` to choose another).
   - Press **Ctrl+C** in that window to stop it. The data stays, so the next `npm start` is quick.
   - `npm run reset` (after stopping) throws the demo data away, so the next start builds it again with
     fresh dates. Do this a day or two before an important meeting, because the Activity Log shows the
     day the data was created.

   It uses ports 3001 (backend), 5173 (website) and 54330 (database). **Stop your normal `npm run dev`
   backend and website first**, or it will tell you the port is busy. Use it for the demo only: do not
   put real data in it.

   If you prefer to point a backend you already run at an empty local database yourself:

   ```bash
   cd backend
   npm run demo:seed -- --api http://localhost:3001/api
   ```

2. **A separate demo deployment**, so clients can open it and try it themselves. Follow
   "[Setting up a separate demo deployment](#setting-up-a-separate-demo-deployment)" below, then run:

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

## Setting up a separate demo deployment

The demo is a **second copy of the whole app**, with its own database, backend and website. It shares
nothing with the real one, so no client can ever reach real data. Everything fits the free plans, with the
same limits as the real app (the free backend sleeps when idle, so the first open takes up to a minute).

**The one rule that matters:** the demo database must be a brand-new empty database. In Neon, a *branch*
of your real project **copies the real data**. Make a new *project* instead.

### 1. A new empty database (Neon)

1. In Neon, create a **new project** (for example `money-manager-demo`). Not a branch of the real one.
2. Copy its connection string (the one that starts with `postgresql://` and ends with `?sslmode=require`).
   You will paste it only into the demo backend in step 2.
3. Check that it is really empty and really the demo: in Neon's SQL editor for *this* project, run
   `select count(*) from information_schema.tables where table_schema = 'public';` and expect `0`.

### 2. A second backend (Render)

1. In Render choose **New → Web Service** and connect the same GitHub repository.
2. Name it for example `money-manager-demo-backend`. Root directory `backend`. Runtime Node. Plan Free.
3. Build command: `npm install --include=dev && npx prisma generate && npm run build && npx prisma migrate deploy`
   Start command: `node dist/main`  (these are the same as in `render.yaml`; the build also creates the tables).
4. Environment variables:

   | Name | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `DATABASE_URL` | the connection string of the **demo** Neon project from step 1 |
   | `JWT_SECRET` | a new random value of 32+ characters, **different from the real app's** |
   | `FRONTEND_URL` | the demo website's address from step 3 (add it after step 3, then redeploy) |

5. After it deploys, open `https://YOUR-DEMO-BACKEND.onrender.com/api/auth/me` in a browser. Seeing a
   "401 Unauthorized" message means it is running.

### 3. A second website (Vercel)

1. In Vercel choose **Add New → Project**, import the same repository, and set **Root Directory** to `frontend`.
2. Name it for example `money-manager-demo`.
3. Environment variable: `VITE_API_URL` = `https://YOUR-DEMO-BACKEND.onrender.com/api`
   (a value set in Vercel overrides the one in `frontend/.env.production`, which points at the real backend).
4. Deploy. Copy the website's address, put it into the backend's `FRONTEND_URL` (step 2.4), and let Render redeploy.
5. Open the demo website and confirm the login page appears. **Do not log in or register yet.**

### 4. Fill it with the demo data

1. Open the demo backend address from step 2.5 once, so the free backend wakes up.
2. On your PC, in the `backend` folder:

   ```bash
   npm run demo:seed -- --api https://YOUR-DEMO-BACKEND.onrender.com/api --allow-remote --password "ChooseSomethingEasy1"
   ```

   Choose the password you want clients to type. If the run stops with an error about the server being
   slow, wait a minute and run the same command again (the script stops safely if nothing was created
   yet; if it stopped half-way, delete the demo Neon project's data by making a new project, see below).
3. When it prints "Done", open the demo website and log in as `adeel.rauf@example.com`.
4. Click through once before the meeting: Overview, Wallets & Plans, Split.

### Giving it to a client

- Send the demo website's address, the email `adeel.rauf@example.com` and the password you chose.
  To show Split from another person's side, also give `danish.rauf@example.com` (same password).
- Anyone with the address can also create their own account on it, like on the real app. That is fine:
  it holds nothing real.
- Do **not** log in to the demo with your real email, and do not add real people or real numbers to it.

### Starting the demo again from scratch

The seed refuses to run twice on the same database, so to reset: create a **new empty Neon project**,
put its connection string into the demo backend's `DATABASE_URL`, let Render redeploy, and run the seed
again. (The API also allows only 5 new sign-ups an hour from one address, so a second run within the hour
needs the backend restarted first.) Delete the old demo project afterwards.

### Taking the demo down

Delete the demo Vercel project, the demo Render service and the demo Neon project. The real app is untouched.

### Before you run the seed: three checks

1. The address after `--api` is the **demo** backend (its name contains "demo"), not the real one.
2. The demo backend's `DATABASE_URL` is the new demo Neon project (step 1.2).
3. `select count(*) from users;` in the demo Neon project returns `0`.

The seed also refuses the real backend's address on its own, but checks 2 and 3 are yours to make.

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
