# AutoAssist upgrade plan

The stack stays: Express + MongoDB API, Flutter app (customer and mechanic), Next.js website (with the admin portal).
The version before the upgrade is saved in Git as the tag `checkpoint-before-upgrade`.

An item is ticked only when it is built **and** has been tested (automated tests or a browser run; not yet on a real phone or with real provider accounts).

## What the audit found

| # | Problem | Fixed by |
|---|---------|----------|
| 1 | Anyone could register as an administrator | Phase 1 |
| 2 | Any signed-in person could read any chat and write in someone else's name | Phase 1 |
| 3 | Mechanics saw the customer's phone, email and exact address before booking | Phase 2 |
| 4 | Mechanics could see competing offers | Phase 2 |
| 5 | A mechanic could change the final price and jump to any status | Phase 3 |
| 6 | A customer could review a mechanic who did not do the job | Phase 3 |
| 7 | Two bookings for one request were possible | Phase 2 |
| 8 | No limits on sign-in attempts, open CORS, built-in secret key, demo data in production | Phase 1 |
| 9 | `npm run seed` deleted every user in whichever database was configured | Phase 1 |

## Main decisions

- A booking stays in the same record as its request, so old requests keep working. Payments have their own records.
- Booking a mechanic runs in a database transaction. MongoDB must be a replica set (Atlas is one).
- The agreed price changes only when the customer approves a revised estimate.
- Before booking, mechanics get the customer's first name, the area and an approximate position.
- Cash is confirmed by both sides. Easypaisa and JazzCash show as not connected until merchant accounts exist.
- Commission starts at 10% and is a setting. **This number is a business decision for the owner.**

## Phases

### 1. Foundation
- [x] Sessions per device, suspension, admin roles and permissions
- [x] Registration, sign in, email and phone codes, password reset, Google sign-in (API)
- [x] Protected file storage for photos and identity documents
- [x] Categories, service areas and platform settings
- [x] Migration of existing data
- [x] App: splash, welcome, sign in, sign up, role, verification

### 2. Core marketplace
- [x] Garage with photo and default car
- [x] Complete request flow with map, landmark, schedule and review
- [x] Matching by category, distance, approval, availability and capacity
- [x] Offers: send, change, withdraw, decline, counter-offer, sort
- [x] One booking per request, also when two people act at once
- [x] Expiry, extension and repost

### 3. Service execution
- [x] Booking steps with start code and history
- [x] Live location only while the mechanic is on the way
- [x] Extra costs need the customer's approval
- [x] Chat with photos, location, read receipts, report and block
- [x] Notification centre and preferences
- [x] Reviews and disputes

### 4. Admin portal
- [x] Overview, customers, mechanic verification, requests and offers, live operations
- [x] Support tickets, categories, areas, settings, staff roles, audit log

### 5. Money and extras
- [x] Invoices, cash confirmation, commission, earnings, refunds, CSV and Excel
- [x] Emergency and scheduled requests
- [x] Urdu with right-to-left layout

### 6. Testing and deployment preparation
- [x] The 23 test scenarios
- [x] API documentation, setup and deployment guide, `.env.example`
- [x] List of finished features and of integrations that need an account
