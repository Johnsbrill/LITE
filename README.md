# LITE (Lighton Events)

Event ticketing and manual-payment verification platform for Tanzania-first events.

**Stack:** HTML5 · CSS3 · Vanilla JavaScript (ES Modules) · Firebase Auth · Cloud Firestore · Cloudinary (event image uploads) · Netlify/static hosting.

> **No Cloud Functions / no backend server.** This build uses direct Firebase Auth + Cloud Firestore operations from the frontend, protected by Firestore Security Rules. Manual mobile-money confirmation is the only attendee payment flow.

## What changed in this refactor

- Removed Firebase Cloud Functions usage (`httpsCallable`, Functions SDK, emulator wiring, and function-based business logic).
- Organizer registration now uses Firebase Auth `createUserWithEmailAndPassword` + Firestore `setDoc(users/{uid})` (UID from Auth).
- Event creation, ticket categories, bookings, manual payment submission, organizer review/approval, ticket issuing, QR check-in, activation-payment submission/review, master settings, and organizer/user management now run as direct Firestore reads/writes guarded by rules.
- Event-admin invite flow is handled via Firestore invite records (`eventAdminInvites/{code}`) + Auth sign-in/sign-up on the invited email.
- Firestore rules were rewritten for least-privilege direct-client access and to block self-assigned `master`/privileged roles.
- Cloudinary upload flow remains image-only and frontend-safe (unsigned preset + cloud name; no API secret in frontend).

## Manual mobile-money model (critical)

- Attendees select tickets, see organizer payment instructions, pay outside LITE, then submit confirmation text/reference details.
- Bookings move to pending verification; organizer/staff manually approves or rejects.
- Tickets are issued only on approval.
- Event activation also uses separate manual mobile-money verification by Master Admin.
- No Stripe/PayPal/card gateway/automated mobile-money/payouts/simulated auto-approval.

## Project structure

```text
LITE/
├─ index.html
├─ netlify.toml
├─ firebase.json              # Firestore rules/indexes + emulators (no functions)
├─ firestore.rules
├─ firestore.indexes.json
├─ storage.rules
├─ config/
│  ├─ firebase-config.js
│  └─ firebase-config.example.js   # Firebase keys AND the Cloudinary block live in firebase-config.js
├─ js/
│  ├─ app.js / router.js / store.js
│  ├─ firebase/               # Firebase init + SDK exports (Auth/Firestore only)
│  ├─ services/               # auth/data/backend/upload
│  ├─ pages/                  # public, organizer, event-admin, master admin
│  ├─ components/ / i18n/ / utils/
└─ css/ assets/ scripts/ tests/
```

## Firebase setup

1. Create/choose a Firebase project and enable **Authentication** (Email/Password) and **Cloud Firestore**.
2. Copy `config/firebase-config.example.js` values into `config/firebase-config.js` (or keep your existing local config structure).
3. Deploy Firestore rules and indexes:
   ```bash
   firebase deploy --only firestore:rules,firestore:indexes
   ```
4. Create the first Master Admin safely (do **not** self-assign from client):
   - Create an Auth user for the master email.
   - Create `users/{uid}` in Firestore with `role: "master"`, `status: "APPROVED"`, `email`, `fullName`.
   - You can use `scripts/create-master-admin.mjs` with a local Admin SDK credential (not included in deliverable ZIP).

## Cloudinary setup (images only)

Edit the `cloudinary` block inside `config/firebase-config.js` (`appConfig.cloudinary`) with your `cloudName` and unsigned `uploadPreset`. Do not put Cloudinary API secrets in frontend code.

## Local run / checks

```bash
npm install
npm run verify
npm test
node --test tests/frontend.test.mjs tests/boot.test.mjs
```

`npm run verify` checks structure/imports/i18n/Firestore query-index coverage. `npm test` runs verify + frontend/boot tests.

## Firestore collections used

- `users` — role/profile records (organizer/master/eventAdmin). Role is protected by rules.
- `platformSettings/main` — activation fee/manual payment destination/settings.
- `eventTypes` — organizer-created/shared event type labels.
- `eventSlugs/{slug}` — public slug -> eventId lookup.
- `events/{eventId}` — event details/status.
- `events/{eventId}/ticketCategories/{catId}` — ticket categories/counters.
- `events/{eventId}/private/payment` — organizer manual payment destination (staff-readable).
- `events/{eventId}/private/admin` — event-admin invite/setup metadata.
- `events/{eventId}/bookings/{reference}` — booking + manual confirmation + review state.
- `events/{eventId}/tickets/{ticketId}` — issued tickets / QR check-in state.
- `bookingLookup/{reference}` — public reference -> eventId/phone lookup index.
- `eventAdminInvites/{code}` — event-admin invite records.
- `activationPayments/{id}` — manual event-activation payments for master review.
- `invitations/{invId}` — invitation cards (design + event details). Status: DRAFT → PENDING_VERIFICATION → ACTIVE (or PAYMENT_REJECTED / SUSPENDED).
- `invitations/{invId}/guests/{guestId}` — guest name, phone, seats, RSVP and door check-in state.
- `invitationPayments/{id}` — payment for an invitation link (`provider: 'manual'` today).
- `activityLogs/{id}` — lightweight client-written audit records (master-readable).

## Invitation system

Organizer flow: **Create event → Invitation System** (or sidebar *Invitations*) → fill event details and design the card (style, colour, front photo, live preview) → **Get your link** → pay → Master approves → the organizer manages guests: add names and phones (one by one or paste a list), send each guest a personal link by WhatsApp or normal SMS, see RSVPs and scan QR codes at the door.

- Guest flow: the guest opens the personal link, sees the card with their name, taps *I will attend* / *Can't make it*; after confirming they get a ticket (photo, details, personal QR) and can download it as a PNG image. The QR is only shown after confirming.
- Map: set automatically from the venue name and area (Google Maps embed, no API key or link needed).
- Messages: organizer edits the Swahili/English invitation text (placeholders `{name} {event} {date} {time} {venue} {link} {contact} {organizer}`); each guest can be sent via WhatsApp or SMS, or saved without sending.
- Guest card: `#/i/<invitationId>/<guestId>` (clean form `/i/<id>/<guestId>` on Netlify). Shows the guest's name, seats, RSVP buttons, personal QR code, map and calendar buttons. The link without a guest id shows the card only.
- QR payload: `LITE-INV:<invitationId>:<guestId>`. Scanning is done from the organizer's own login (Invitations → open invitation → *Scan at the door*). Each code works once.
- Pricing is per card: Master Admin → Invitations → *Price* sets `platformSettings/main.invitationUnitPrice` (e.g. 1,000 per card), `invitationCurrency`, `invitationMinCards`, `invitationMaxCards`. The organizer picks the number of cards while designing and the total (unit × cards) is calculated automatically; *Buy more cards* creates a top-up payment that Master approves.
- Designs: 8 animated card styles (royal, emerald, floral, blush, wine, gold, cream, minimal) chosen from a live gallery; animations respect `prefers-reduced-motion`.
- Guests: organizer marks each guest Single or Double and creates tables (group, name, capacity). When a guest taps *I will attend* they choose who they attend as and are seated automatically; the ticket shows the table. Table counters are trusted from the client; the organizer view recomputes occupancy from guests.
- Guest card buttons: attend, decline, *Create like this* (main LITE site), and feedback (stored in `invitationFeedback`, visible to Master).
- Link preview: `netlify/functions/invite.mjs` serves Open Graph tags (cover photo, title) for `/i/*` so WhatsApp/Telegram show a picture. It needs Netlify (not plain static hosting) and reads the project id from `config/firebase-config.js` (or the `FIREBASE_PROJECT_ID` env var). Deploy the updated `firestore.rules`. Plain SMS never shows a picture.
- Palettes: the whole interface can switch colour palette (blue, emerald, violet, rose, amber, teal, slate) in addition to light/dark; stored in `localStorage` (`lite.palette`).
- Payments are manual (same model as event activation). Each payment record has `provider: 'manual'`; to automate later, have a payment gateway webhook (Cloud Function) set the payment APPROVED and the invitation ACTIVE, and tighten the rules so only the server can do so.
- Limits: the guest cap per invitation is enforced in the app, not by Firestore rules. Door scanning requires an organizer or Master login (no separate door-staff accounts yet).

## Contribution system (free)

Organizer flow: **Contributions → New contribution** (title, category, optional goal and deadline, cover photo, how people pay: provider, number, account name) → add members one by one or paste many (`name, phone, pledge`) → share the single public link. Every member also has a personal link (`#/c/<id>/<memberId>`) that shows their pledge, what they paid and the balance, and lets them send a payment confirmation (amount, reference, SMS text).

- Payments are never processed by LITE: people pay the organizer's number directly. A member's confirmation stays *pending* until the organizer approves it; the organizer can also record a payment directly (cash, M-Pesa seen on phone).
- Public page: progress ring and bar, group status (names with Paid / Partial / Not paid, optional via *Show members*), pay instructions, optional self-join, WhatsApp share and *Create like this*.
- Reminders: editable Swahili/English message with `{name} {title} {pledge} {paid} {balance} {link} {pay} {organizer}`; one tap per member opens WhatsApp or SMS. CSV export of all members.
- Data: `contributions/{id}` (counters `raised`, `membersCount` maintained by the organizer's app), `members`, `private` (phones, readable only by the organizer/Master) and `payments` sub-collections. Master Admin → Contributions can suspend a campaign.
- Link preview for `/c/*` is served by the same Netlify function as invitations.
- Limits: totals are counters written by the organizer's browser (no Cloud Functions); the member list is public only when *Show members* is on (Firestore rules cannot hide single fields, so phones live in a separate private collection).

## Invitation updates (V5)

- Ticket: landscape guest pass (photo, name, date, venue, table, attending-as, masked phone, QR, Single/Double pill) rendered to a PNG; *Save to gallery* uses the phone's share sheet when available, otherwise downloads.
- Once a guest confirms *I will attend* the response is locked (also in `firestore.rules`); a guest who declined can still change to attending.
- Card: photo-first layout, mini countdown, compact map with *Directions*, envelope intro on the personal link, text colours adapt so titles stay readable on any card colour.
- Changing language keeps what was typed in forms and the invitation editor draft.
- Feedback goes to Master Admin → Invitations → Feedback and, if the platform WhatsApp number is set (Master → Settings), the guest gets a one-tap *Also send on WhatsApp* button.

## Security notes (important)

- Frontend direct Firestore access means rules are the real backend. Review rules before production.
- Rules block self-assigned `master` role and restrict role/status/event ownership changes.
- Booking/payment confirmation endpoints are public by design for attendee flow; rules constrain allowed fields/status transitions.
- This no-functions architecture cannot safely perform some privileged operations that previously required Admin SDK (for example truly deleting Firebase Auth users, server-side secrets, trusted SMS parsing, or tamper-proof server timestamps/aggregations). Those are listed as limitations.

## Known limitations

- No Cloud Functions means no Admin SDK privileged actions; "delete organizer account" disables access in Firestore but cannot delete the Firebase Auth user from browser code.
- Booking/ticket counters are updated by client transactions and protected by rules, but high-assurance financial/reconciliation systems should still use a trusted backend.
- Manual payment confirmation is text-based and human-verified; no SMS provider/webhook verification.
- No live end-to-end test was run against real Firebase/Cloudinary credentials in this environment.

## Ticket system updates (V6)

- Create-event wizard shows a **live preview** of the professional ticket website (desktop/phone toggle) while you type.
- **Max per customer** fills **Quantity** automatically (until you edit quantity yourself).
- Event admin now has an **email + password**. The account is created through a second Firebase app instance so the organizer stays signed in. The password is shown **once** (copy / WhatsApp) and is never stored.
- Public site footer has a discreet **Event admin** button that opens the admin login.
- Organizers can **preview** a website before activation (`#/e/<slug>?preview=1`, owner/master only, enforced by the existing Firestore rules).
- Buyer tickets are rendered as designed pictures (poster panel, gold QR frame) — save PNG to gallery, share, PDF or print.
- Needs Email/Password sign-in enabled in Firebase Auth (already required).

## Ticket websites V7 — independent, secure, self-expiring

- Each ticket website is independent: its own header, sign-in, register, booking, payment, account and ticket pages (`#/e/<slug>/…`). No platform menu, no "My tickets".
- Buyers must **create an account on the website** (role `customer`) before booking. Their dashboard shows orders, a 4-step tracker and their tickets (PNG for the gallery, PDF, share, print).
- Roles are separated: customers cannot use organizer / event-admin logins (they are signed out with a message) and cannot open their dashboards; Firestore rules key every booking to `customerUid`.
- Ticket sales **start** when the organizer says (manage page); they **close automatically** when the event ends.
- Date and time are locked after creation (rules + backend), so a website cannot be reused for another event.
- The website works until **2 days after the event** (`expiresAt`, enforced in Firestore rules). After that it is suspended and the organizer gets a **Delete website** button (removes bookings, tickets, slug, invites).
- Map is built automatically from venue + location (also in the live preview).
- Payment details are readable only by signed-in customers; the old public booking lookup was removed.
- Without Cloud Functions, stock counters are still changed from the browser; rules bound each change (±20, never above quantity) but a Cloud Function would be the stricter option.

## Deploy: GitHub + Vercel (link previews for invitations, contributions and ticket websites)

1. Put your real Firebase/Cloudinary values in `config/firebase-config.js` (commit it: Firebase web config is public by design; security is in `firestore.rules`).
2. `git init -b main && git add . && git commit -m "LITE" && git branch -M main`, create an empty GitHub repo, then `git remote add origin <url> && git push -u origin main`.
3. Vercel → Add New → Project → import the repo. Framework: **Other**. `vercel.json` already sets build command `npm run build:web`, output `dist`. No env vars needed (optional: `FIREBASE_PROJECT_ID`).
4. Add your domain in Vercel → Settings → Domains, and add it in Firebase → Authentication → Settings → **Authorized domains** (also the `*.vercel.app` URL while testing).
5. Link previews: `/i/*`, `/c/*` and `/e/<slug>` are rewritten to `api/og.js`, which reads the public document from Firestore (only ACTIVE invitations, non-suspended contributions, ACTIVE non-expired ticket websites) and returns Open Graph tags, then opens the app. WhatsApp caches previews: test with a fresh link, or re-scrape with the Facebook Sharing Debugger.

## Updating the project from a new zip (keeps your config, git history and node_modules)

Put the new zip in the `updates/` folder (or pass its path) and run `npm run update`. Use `npm run update -- --dry` to preview. It never touches `config/firebase-config.js`, `.git`, `node_modules`, `dist`, `.env`, `package-lock.json`. Then `git status`, commit, push.

## Fix: Missing or insufficient permissions

This message always comes from `firestore.rules`. Check in this order:
1. **Publish the rules**: Firebase Console → Firestore Database → Rules → paste the whole `firestore.rules` → Publish (or `firebase deploy --only firestore:rules`). Old rules from earlier versions do not know the `customer` role or ticket websites.
2. **Email/Password sign-in** enabled (Authentication → Sign-in method).
3. **Master admin exists**: `npm run create-master` (needs a service account key, never commit it).
4. **Master → Settings**: save the payment settings and Invitations pricing once.
5. Use **different emails** for organizer, event admin and ticket customers; each account has one role.
6. The account must have a user document in `users/{uid}` with the right `role` (master, organizer, eventAdmin, customer).

## Vendor Connect (MCs, DJs, photographers, content creators)

- Any approved organizer opens **Become a LITE vendor** in the dashboard, fills the profile (category, city, contacts, GPS location, photo, packages, portfolio) and submits. Status starts `PENDING`.
- Master Admin → **Vendors** verifies (`VERIFIED`), rejects with a reason, or suspends. Only verified vendors are public.
- Public directory: `#/vendors` (anyone can browse, filter by category, search, sort by distance with the visitor's GPS). Organizers book from `#/organizer/vendors/<id>`; vendors accept, decline or complete from **Vendor bookings**; both sides get WhatsApp links with the details prefilled.
- **Commission**: Master Admin → Settings → System → "Vendor commission (%)" (0-50). Each booking stores the percentage and amount at request time (enforced by the rules), and the Master vendors page totals the commission of completed bookings. Collecting the commission from vendors is done outside the app for now (no payout accounting yet).
- Collections: `vendors/{uid}`, `vendorBookings/{id}`; the rules are in `firestore.rules` (publish them again after updating).

## Git workflow (avoid merge conflicts)

- One place edits the code at a time. Before applying any new zip: `git status` must be clean and `git pull` must say "Already up to date". Then `npm run update`, `npm run check`, commit, push.
- Never leave a rebase or merge half done (`git status` saying "rebase in progress" or "Unmerged paths"). Finish it (`git rebase --continue`) or cancel it (`git rebase --abort`, `git merge --abort`).
- `npm run verify` (also run automatically by `npm run build:web` on Vercel/Netlify) fails with a clear message when a file still contains `<<<<<<<` conflict markers, a BOM, or invalid JSON.
- `.gitattributes` keeps line endings as LF so Windows does not show every file as changed.


## LITE Vendor dashboard and commission

- **Vendors** (`/vendor`): overview with progress toward the payout target, bookings, earnings per customer, packages with a private link each (`/vendors/<id>?pkg=N`), and settings (profile, location with map pin, how clients pay, commission payout number, online/offline).
- **Clients** book in three steps. The package price is split clearly: the vendor fee is paid directly to the vendor, the LITE part is paid online in LITE. A request is saved in LITE and opened on the vendor's WhatsApp.
- **Commission** = LITE price sold x the percentage Master sets per system (Master > System settings). It is created when Master approves an invitation or ticket activation payment that came through a vendor booking (`vendorCommissions/{paymentId}`).
- **Payout**: a vendor is paid only after `vendorPayoutThreshold` (default 10) distinct real customers. Master marks vendors paid on Master > Vendors (creates `vendorPayouts`, commissions become PAID, the vendor sees it). Money is sent manually to the vendor's payout number; LITE records it.
- **Master > Revenue**: daily / monthly / yearly records, profit per service, commission earned and paid out, net profit.
- Publish `firestore.rules` after updating (new collections: `vendorCommissions`, `vendorPayouts`, `vendorPayoutInfo`).
