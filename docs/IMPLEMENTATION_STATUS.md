# AutoAssist – Implementation status

Updated: 2026-12-09. Everything below is local only (not pushed). A Git checkpoint exists: tag `checkpoint-before-upgrade`.

## Done and tested

| Part | What exists | How it was checked |
|---|---|---|
| **Backend API** (`backend/express-api`) | Sign-up and sign-in with sessions, email/SMS codes, password reset, no public admin sign-up. Private file storage, cars, requests, bidding with counter-offers, booking steps with start code, extra costs that need customer approval. Cash payments with invoices and commission, reviews, chat, notifications, support tickets. Admin API with six staff roles and a tamper-checked audit log. Automatic upgrade of old data. | 32 automated tests pass (covers the 23 scenarios). No known security vulnerabilities. Committed locally. |
| **Website** (`backend/nextjs-portal`) | Home, sign-in, sign-up, forgot password, request flow, offer comparison, booking screen, chat, mechanic application and job screens, settings, support, legal pages. | Full customer → mechanic → payment → review flow ran in a real browser, no errors. |
| **Admin portal** (`/admin`) | Overview with charts, live map, requests and offers, customers, mechanics with documents and approval, money and refunds, tickets, reviews, repair types, areas, settings, staff, audit log, CSV/Excel export. | All pages opened and used in the browser, including phone width. Committed locally. |

## Written, not fully proven

**Flutter app** (`frontend/flutter-app`): every screen on the list, with Urdu and right-to-left.
- Analysis is clean; 12 tests pass.
- In the browser: sign-up and mechanic sign-in work. The request form is being tested (one scroll bug already found and fixed).
- Not yet run in a browser: sending a request, offers, booking steps, payment, review.
- Not committed yet.

## Still to do

1. Finish the app's browser test, fix what it finds, commit it.
2. Write `docs/SETUP.md`, a deployment guide, API documentation, updated `.env.example`, a Docker file for the database, and tick the boxes in `docs/UPGRADE_PLAN.md`.
3. Final security review.

## Needs the owner

- **Google sign-in:** a Google client ID.
- **Email and SMS:** an email account; Twilio (code is ready).
- **Push messages:** a Firebase project (the Firebase package is not in the app until the config files exist).
- **Easypaisa / JazzCash:** merchant accounts. Only cash works today.
- **Database:** allow network access on Atlas and **back it up before the first start** – the upgrade changes the data.
- **Phone builds:** Android/iOS tools and signing. This computer has no Java or Android SDK, so nothing was built or tested on a real phone.
- **Business decisions:** the 10% commission is a placeholder; the terms and privacy texts are drafts for a lawyer.

## Known gaps

- Urdu covers the app only; the website and portal are English.
- Requests accept photos only in the app (the server also accepts video).
- Invoices are shared as text, not PDF.
- The Inter font is not bundled yet.
- The spare-parts, diagnosis and service-history pages were not reworked.
- Google sign-in, real email/SMS/push and the Figma import were never run with real accounts.
