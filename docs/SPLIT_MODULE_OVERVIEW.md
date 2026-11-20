# Split Module — kya hai, kya karta hai, aur isay kya chahiye

Money Manager app ka ek hissa jo ghar walon ya dostoon ke mushtarka kharche baantne ke liye hai.
Version 1.18.0 (branch `feature/split-module`; abhi live nahi, Phase 3 aur 4 baqi hain).

## 1. Ek line mein

Ek banda bill ya shopping ka paisa de deta hai, baqi log apna apna hissa us ko wapas dete hain. Split
module har bill ka hissa nikalta hai, har banday ka hisaab rakhta hai, aur batata hai ke **kis ne kis ko
kitna dena hai, kis waja se, aur kab**.

## 2. Kis ke liye

- Bhai ghar ke bill (bijli, gas, internet), grocery aur shopping baantte hain.
- Trip ya dawat ka kharcha jis mein kai log alag alag paisa dete hain.
- Har banday ko apna account (email + password) milta hai aur sab ko wohi hisaab nazar aata hai.
- Jis ne Money Manager ke baqi features (wallets, budgets) nahi chahiye, wo sirf Split use kar sakta hai.

## 3. Features

### Groups
- Group banana (maslan "Ghar", "Umrah trip"): naam, currency (Rs., $, AED, SAR wagera).
- Group ka naam badalna, group delete karna (sirf owner; bills samet sab delete ho jata hai). Har group ka apna **icon** (🏡 ✈️ 🍕 ...).
- Ek banda kai groups mein ho sakta hai; ek group mein zyada se zyada 50 log.
- Groups ki list mein har group par: kitne member, **"you owe" / "you are owed"** (ya "Settled ✓"), aur naye changes ka count.
- Split ke home par sab groups ka jor: kitna lena hai aur kitna dena, **har currency alag** (Rs. aur AED kabhi jame nahi hote). Wahin se kisi bhi group mein bill add.

### Members aur roles
- Teen roles: **Owner** (ek hi), **Admin**, **Member**.
- Kisi ko sirf **naam se add** kar sakte hain (jis ka abhi account nahi). Us ke naam par bills baant sakte
  hain; jab wo invite link se aaye to wahi naam us ka ho jata hai, purane hisaab ke sath.
- Naam badalna (apna khud, ya admin kisi ka), admin banana/hatana, ownership kisi aur ko dena.
- Member ko remove karna, ya khud group chhorna: **jis ka hisaab baqi ho wo nahi ja sakta**, pehle settle
  karna parta hai. Jo chala jaye us ka naam purane bills par rehta hai.
- Ek group mein do active logon ka naam ek jaisa nahi hota (zaroorat par "Ali 2" ban jata hai).

### Invite links
- Do qism ke link: **kisi ek naam ke liye** (ek hi dafa chalta hai) aur **aam link** (jis ke paas ho wo join kare).
- Link 30 din chalta hai; admin kabhi bhi band kar sakta hai. Share karne ka button (WhatsApp wagera).
- Link kholne par pehle group ka naam dikhta hai, phir login ya naya account; us ke baad khud group mein shamil.
- Jo remove ho chuka ho wo purane link se wapas nahi aa sakta, naya link chahiye.

### Bills
- Bill ka naam, raqam, **date aur time** (default aaj ki local date/time), category (bills, groceries, food,
  rent, transport, shopping, health, travel, other), note.
- **Kis ne paisa diya**: ek banda, ya kai log alag alag raqam de kar.
- **Kaise split ho**: barabar (chune hue logon mein), apni apni raqam (exact), ya **item by item** (har item
  ke alag log).
- Bill tab save hota hai jab saare totals match karein (payers ka total = bill, shares ka total = raqam);
  form wajah bata deta hai ke kya kam ya zyada hai.
- Bill ki list din ke hisaab se, search aur category filter ke sath; har bill par "you lent / you borrowed".
- Form mein kai log paise dein ya exact raqam hon to ek bar foran dikhata hai "✓ Balanced" ya "Short by Rs. 500".
- Bill kholne par: total, kis ne diya, har ek ka hissa, items, note, aur poori history.

### Balances aur payments
- **You owe / You are owed / Your share of bills** group ke upar hamesha nazar aate hain.
- Har banday ke hisaab se: "Danish owes you Rs. 4,500", aur baqi logon ke aapas ke hisaab bhi.
- Kisi banday par tap karo to **un dono ke beech ka poora khata**: kis bill se kitna barha, kis payment se
  kitna kam hua, ab kitna baqi hai.
- **Settle up / Got paid**: jab paisa asal mein dia jaye to payment record karo; dono taraf balance kam.
  Payment us se zyada nahi ho sakti jitna asal mein dena hai. Payment undo bhi ho sakti hai.
- "What everyone spent": har banday ne kitna diya aur us ka apna kharcha kitna bana.

### Activity aur notifications
- Har bill ya payment ka add, edit, delete record hota hai: **kis ne, kab, kya badla**, aur us se kis ke
  balance par kya asar pada ("Bilal owes Asif Rs. 3,100, pehle Rs. 3,600").
- **Bill edit karne ka haq sab ko hai**, is liye har change baqi sab ko nazar aata hai (naye changes ka
  nishan aur count), taake koi ghalti ho to pakri jaye aur theek ho sake.
- Mita hua bill bhi log se khul sakta hai ("deleted" likha hota hai), lekin hisaab mein nahi ginta.

### Baqi
- **Start screen**: Settings se chunein ke login ke baad Money Manager pehle khule ya Split. Dono hamesha
  menu mein rehte hain. Invite se register karne wale ke liye Split pehle khulta hai.
- **Password mein eye icon**: login, register aur settings mein likha hua password dekh sakte hain.
- **Refresh button**: sirf data dobara load karta hai, page nahi. Split ki screens har 30 second mein khud
  bhi naya data le leti hain.
- Group ki screen par pehle **Overview**: latest bills, kis ne kis ko dena hai, aur Settle up.
- Phone par neeche ki bar mein Split; baqi screens (Calendar, Statements, Tax Report, Settings, Log out)
  upar ke "More" menu mein.
- Light/dark theme, phone aur computer dono par theek chalta hai.

## 4. Hisaab ke usool

1. Saari raqam **paisay (paisa) mein poore adad** ban kar chalti hain, is liye koi rounding ghalti nahi
   aati aur total hamesha poora milta hai. (100 ko 3 mein baantein to 33.34 + 33.33 + 33.33.)
2. Har bill mein: **jis ne apne hisse se zyada diya wo lene wala, jis ne kam diya wo dene wala.** Dene walay
   lene walon ko un ke zyada diye hue ke hisaab se dete hain.
3. Payment sirf un do logon ka hisaab kam karti hai.
4. Sab logon ke balances ka jor hamesha **zero** hota hai.
5. Balance har baar bills aur payments se nikalta hai, alag se save nahi hota, is liye kabhi bill se
   mel khana band nahi hota.

## 5. Kaun kya kar sakta hai

| Kaam | Owner | Admin | Member |
|---|---|---|---|
| Group ka sab kuch dekhna (bills, balances, activity) | ✓ | ✓ | ✓ |
| Bill add karna, **edit karna** | ✓ | ✓ | ✓ |
| Bill delete karna | koi bhi | koi bhi | sirf apna |
| Payment record karna | kisi ki bhi | kisi ki bhi | sirf jo us ne di ya li |
| Payment undo karna | koi bhi | koi bhi | sirf apni |
| Naam se add, invite link banana/band karna, member remove | ✓ | ✓ | — |
| Group ka naam badalna | ✓ | ✓ | — |
| Roles badalna, ownership dena, group delete karna | ✓ | — | — |

## 6. Requirements

### Kya chahiye (functional)
- Har banday ka apna account; group mein sab ko wohi bills aur balances nazar aayein.
- Bill add/edit/delete, payments, balances, har change ka record aur us ka balance par asar.
- Link se join, naam se add, roles, aur kisi ke hisaab baqi ho to group se nikalne par rok.
- Date/time sahi (device ki local date, raat ko bhi), aur amounts hamesha paisay tak durust.

### Privacy aur hifazat
- **Group sirf apne bills dekhta hai.** Split ka koi hissa kisi ke wallets, transactions, budgets ya
  personal debts ko padhta ya likhta nahi.
- Jo group ka member nahi, usay group, bills ya balances ka kuch nahi milta (group "maujood hi nahi" jaisa).
- Dusre members ko email nahi dikhti, sirf group mein rakha hua naam.
- Link ka code random hai, aur bahut zyada koshish par rok lag jati hai.
- Har nayi cheez server par check hoti hai (frontend par bharosa nahi): permissions, totals, members.

### Technical
- Frontend: React + TypeScript; backend: NestJS + Prisma; database: PostgreSQL. Money Manager ke
  design system (light/dark) ke mutabiq.
- Nayi tables: groups, members, invites, bills, items, payers, shares, payments, activity.
  Paisay ke columns `Decimal(18,2)`; roz ke mirror (MySQL/SQL Server) ke sath chalne wali tables.
- Android app ka wohi frontend hai, is liye Split us mein bhi aayega jab nayi APK banegi.
- Backend Render ke free plan par hai: kuch der use na ho to so jata hai aur pehli request dheemi hoti hai.

## 7. Abhi nahi hai (aage ka kaam)

- **Money Manager se link** (Phase 3): bill par aap ka hissa khud aap ke personal expense mein, aur
  baqi logon ka hissa receivable/payable debt mein. Abhi Split aap ke personal record mein kuch nahi likhta.
- **Mahana bills ka recurring split, push notifications** (Phase 4). Abhi naye changes khud 30 second
  mein ya screen dobara kholne par nazar aate hain.
- Percentage split; ek hi group mein alag alag currency ka hisaab; invite link phone par Android app
  ke bajaye website kholta hai.

## 8. Kaise test hua

10 hisaab ke unit tests, 126 API checks (permissions, links, roles, bills, payments, balances, activity),
dono projects ka typecheck aur build, aur browser mein poora flow (desktop aur phone size). Sab alag
temporary database par; production ko nahi chhua.
