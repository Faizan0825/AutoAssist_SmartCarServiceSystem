# AutoAssist – Implementation status

Updated: 2026-12-10. Everything is committed locally and not pushed.
Git checkpoints: `checkpoint-before-upgrade`, `checkpoint-before-fyp-completion`.

## Checks

| Check | Result |
|---|---|
| API automated tests (temporary database) | 38 pass |
| App analysis and tests | clean, 15 pass |
| App end-to-end in a headless browser: sign-up → request → counter-offer → booking → extra cost → repair → cash → review, car check, history, spare parts, Urdu | passes, no browser errors |
| API production dependencies | `npm audit`: no known vulnerabilities |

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

- Optional ChatGPT/Ollama symptom extraction.
- Nothing has been built or tried on a real Android or iPhone (no Android SDK or Java on this computer).
- Google sign-in, real email, SMS and push were never run with real accounts.
- The website's full customer flow was last run in a browser before the changes of 2026-12-10; its changed pages
  type-check. The website and portal are English only.
- Invoices are shared as text, not PDF. The Inter font is not bundled.
- The Docker file was not run (Docker is not installed here).

## Needs the owner

- Accounts: see the table in [DEPLOYMENT.md](DEPLOYMENT.md).
- Back up the Atlas database before the first start of this version.
- Decide the commission (10% is a placeholder); have the legal texts and the diagnosis rules reviewed.
