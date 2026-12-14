# AutoAssist – Implementation status

Updated: 2026-12-13.
Git checkpoints: `checkpoint-before-upgrade`, `checkpoint-before-fyp-completion`.

## Checks

| Check | Result |
|---|---|
| API automated tests (temporary database) | 43 pass |
| App analysis and tests | clean, 15 pass |
| Website type check and production build | clean |
| Website live demo in 4 separate browser profiles (`backend/nextjs-portal/e2e/demo.e2e.mjs`): customer request with GPS → mechanic sees it (~0.2 s) → mechanic accepts → customer sees it (~0.1 s) and books → second booking refused → admin follows every step → completed on all three; assistant in English, Urdu, Roman Urdu; Urdu right-to-left on all portals; new mechanic applies with all photos and the admin approves | passes, no browser errors (assistant against a stand-in model) |
| App end-to-end in a headless browser (2026-12-10) | passed then; its mechanic application now sends the two new photos, not re-run |
| API production dependencies | `npm audit`: no known vulnerabilities |

## Added on 2026-12-13

- **Assistant (chatbot)** on every customer and mechanic page: `POST /api/v1/assistant`, Anthropic API called from the
  server only, with Google Gemini (`GEMINI_API_KEY`) or Anthropic Claude (`ANTHROPIC_API_KEY`). It answers in the user's
  language (English, Urdu, Roman Urdu) and looks up only the caller's own requests and verification. Tested live with
  Gemini `gemini-flash-lite-latest`: real request status in all three languages, refuses CNIC and phone requests.
- **Mechanic verification**: a photo in front of the workshop holding the CNIC and at least one workshop photo are now
  required (API, website and app); the website places the workshop with GPS or a click on the map.
- **Mechanics can decline** an open request (`POST /requests/:id/decline`, "Not interested").
- **Live admin screens**: new requests reach staff at once; request list, request page and mechanics list reload on
  changes; applications and decisions are announced live.
- **Website in Urdu**: EN/اردو switch on every portal, right-to-left layout and an Urdu font, kept after reload and
  saved to the account. Shares the app's 690 texts plus ~710 website texts. Names, user text and a few sentences built
  from several parts stay as typed.

## The five phases of the implementation plan

| Phase | State | Remaining |
|---|---|---|
| 1. Environment and base setup | Done | – |
| 2. Database and authentication | Done: accounts, sessions, codes, roles, private files, migrations | Real Atlas database not yet used with this version; Google sign-in, email and SMS need accounts |
| 3. Core service operations and booking | Done: live search and offers, price negotiation, one booking per request, booking steps, car check to booking, repair history, spare parts, emergencies | No portal screens for diagnosis rules or spare-part moderation |
| 4. Real-time and notifications | Live updates and in-app notifications done | Phone push: needs Firebase, and the app does not include the Firebase package yet |
| 5. Billing, reporting and deployment | Cash invoices, commission, earnings, exports, unusual-price warnings, guides | Digital payments (merchant accounts), deployment, builds for real phones |

## Algorithms

| Algorithm | Where |
|---|---|
| Rule-based diagnosis with spelling tolerance | `services/diagnosis.service.ts`, `config/diagnosisRules.ts` |
| Priority queue (binary heap) | `utils/priorityQueue.ts`: diagnosis results, the mechanic's job list |
| Haversine distance | `utils/distance.ts` |
| Search-radius escalation | `services/matching.service.ts`: doubles until 3 mechanics or the area's limit |
| Linear search | rule matching and mechanic filtering |
| Median and inter-quartile range | `services/pricing.service.ts` |

The app's own "newest / nearest / highest price" sorting replaces the server's priority order on the mechanic's screen.

## About the supplied workshop dataset

The 1,000 rows look generated: complaints do not match the service type, every service costs anything from about
10,000 to 120,000, and the places and currency are not Pakistani. It is **not** used for diagnosis or prices. Only its
misspellings ("Brake Falure", "engine knoking", "oilchng") are used, to understand how people type. The file contains
names and phone numbers and is not in the repository.

## Not done

- Nothing has been built or tried on a real Android or iPhone (no Android SDK or Java on this computer).
- Google sign-in, real email, SMS and push were never run with real accounts.
- On the website, payment and review after the repair were not part of the 2026-12-13 browser run (the app's run covers them).
- Invoices are shared as text, not PDF. The Inter font is not bundled.
- The Docker file was not run (Docker is not installed here).

## Needs the owner

- Accounts: see the table in [DEPLOYMENT.md](DEPLOYMENT.md).
- Back up the Atlas database before the first start of this version.
- Decide the commission (10% is a placeholder); have the legal texts and the diagnosis rules reviewed.
