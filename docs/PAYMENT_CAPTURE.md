# Payment auto-capture (Android app)

Turns payment notifications — Google Wallet tap-to-pay, JazzCash, Easypaisa, bank alerts — into
"detected payments" the user confirms with one tap.

Google Wallet has no API that shares a user's payments, so the app reads the **notification** each
payment produces instead. This only works in the Android app, never on the website.

## How it works

```
Other app posts a notification
        │
        ▼
PaymentNotificationService (Java)     keeps it only if the text has a rupee amount
        │                              ("Rs 500", "PKR 1,250.00", "350 PKR"); everything else is ignored
        ▼
CaptureStore (SharedPreferences)       on-device queue, max 200, repeats within 10 min dropped
        │
        ▼  PaymentNotifications plugin (getPending / remove / captured event)
useCapturedPayments (web app)          parse.ts decides: payment or not, amount, income/expense, merchant
        │                              non-payments and ignored apps are removed from the queue
        ▼
Banner "3 payments detected" → review sheet → Save (POST /transactions) or Dismiss
```

| Piece | File |
|---|---|
| Listener service | `frontend/android/app/src/main/java/com/asifahsaan/moneymanager/capture/PaymentNotificationService.java` |
| Queue | `.../capture/CaptureStore.java` |
| Capacitor plugin | `.../capture/PaymentNotificationsPlugin.java` (registered in `MainActivity.java`) |
| Manifest entry | `frontend/android/app/src/main/AndroidManifest.xml` (`<service ... BIND_NOTIFICATION_LISTENER_SERVICE>`) |
| JS bridge | `frontend/src/lib/payment-capture/native.ts` |
| Parser (all the rules) | `frontend/src/lib/payment-capture/parse.ts` |
| Learned choices | `frontend/src/lib/payment-capture/prefs.ts` (app → wallet, merchant → category, ignored apps; localStorage) |
| UI | `frontend/src/components/capture/` (banner, review sheet, Settings section) |

### Parser rules (parse.ts)
- Ignored: OTPs, offers/adverts, reminders ("is due on"), failed/declined/reversed payments, plain balance updates.
- Amount: first rupee amount that is not right after "balance / avl / available / limit".
- Direction: strong words (received, credited, sent, debited, paid…) — the earlier one wins.
  Weak words (payment, pay, transfer) only count when no strong word is present.
  Google Wallet alerts with no verb are expenses.
- Merchant/person: Google Wallet's title, else the first "at / to / from / by <name>" that is a real name
  (masked numbers like `0300xxxx123` are skipped).
- Wallet suggestion: the wallet last used for that app, else the wallet whose brand
  (`wallet-brands.ts`) matches the app name or text.

**When a real notification is read wrongly**, add it (anonymised) to
`frontend/scripts/test-payment-parse.ts`, fix `parse.ts`, and run:

```bash
npm run test:capture
```

## Privacy
- Nothing is captured until the user switches on **Notification access** for Money Manager in Android settings.
- Only notifications mentioning a rupee amount are stored, on the phone. Only saved payments reach the server.
- Users can pause it (Settings → Auto-capture payments → On), ignore single apps, or revoke access.
- Disclosed on the Privacy page.

## Building and testing on a phone
The repo has no Android toolchain on the dev PC; build where Android Studio is installed.

```bash
cd frontend
npm run build
npx cap sync android
npx cap open android      # then Build → Build APK(s), or Run on a connected phone
```

On the phone:
1. Install the APK, sign in, open **Settings → Auto-capture payments → Turn on notification access**.
2. **Android 13+ with an APK (not Play Store):** the switch is greyed out. Settings → Apps → Money Manager →
   ⋮ → *Allow restricted settings*, then try again. The app shows these steps under "Switch is greyed out?".
3. Make a small JazzCash/Easypaisa/Google Wallet payment, or send yourself a test notification. A
   "payment detected" banner appears at the top of the app.

To try the review screen in a desktop browser without a phone (dev server only):
`localStorage.setItem('mm_capture_demo', '1')` and reload. Stripped from production builds.

## Play Store
Google reviews apps that use Notification access. The listing needs the reason (turning payment alerts
into transactions the user confirms), the in-app disclosure (Settings section + Privacy page), and a
privacy policy URL.

## Known limits
- Only alerts that say "Rs"/"PKR". Card payments in dollars are not picked up.
- Notification wording differs between banks and changes over time; collect misses in the test file.
- If the phone kills the app's background process, notifications arriving meanwhile are missed
  (Android restarts the listener on its own; some phone brands need battery optimisation off).
- SMS-only bank alerts are not read (Play Store restricts SMS access to default SMS apps).
