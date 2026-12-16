# API reference

Base address: `/api/v1`. Bodies and answers are JSON. Every answer has `success`, `message` and `data`.

Sign in returns a short-lived `token` (send it as `Authorization: Bearer <token>`) and a one-use `refreshToken`.
Errors: 400 wrong input, 401 not signed in, 403 not allowed, 404 not found, 409 conflicts with the current state,
429 too many attempts, 503 not available.

Access: **public**, **user** (any signed-in account), **C** customer, **M** mechanic, **S** staff with the matching
permission. Staff may read marketplace routes only with `requests.read`.

## Accounts — `/auth`

| Method and path | Access | Purpose |
|---|---|---|
| POST `/register`, `/login`, `/google` | public | Create an account or sign in |
| POST `/refresh`, `/logout` | token | Renew or end a session |
| POST `/forgot-password`, `/reset-password` | public | Reset by email or SMS code |
| POST `/change-password`, `/verification-code`, `/verify` | user | Password and contact checks |
| GET, PATCH `/profile` | user | Own profile |
| PATCH `/availability` | M | Online or offline, with position |
| POST `/mechanic-verification` | M | Apply with identity documents: `CNIC_FRONT`, `CNIC_BACK`, `CNIC_SELFIE` (in front of the workshop, holding the CNIC) and at least one `WORKSHOP_PHOTO` are required; `CERTIFICATE` optional |
| POST, DELETE `/deletion` | user | Ask to delete the account, or withdraw |
| PUT, DELETE `/blocks/:userId` | user | Block or unblock |
| POST `/fcm-token` | user | Register a phone for push messages |
| GET `/mechanics/:id` | public | Public mechanic profile |

## Requests — `/requests`

| Method and path | Access | Purpose |
|---|---|---|
| GET `/` | user | Own requests; for mechanics, matching open jobs (emergency, urgent, nearest, oldest first) and own jobs |
| GET `/nearby` | user | Available mechanics near a place |
| GET `/price-guide?category&lng&lat` | user | `low`, `median`, `high`, `repairs`, or `null` with fewer than 10 paid repairs |
| POST `/` | C | New request (`diagnosisId` links a car check) |
| GET `/:id` | owner, mechanic, S | One request; contact details only after booking |
| PATCH `/:id` | C | Edit before the first offer |
| PATCH `/:id/offer` | C | New price, more time, or reopen |
| POST `/:id/repost` | C | Send a cancelled or expired request again |
| PATCH `/:id/cancel` | C, M | Cancel with a reason |
| POST `/:id/decline` | M | Not interested: the open request leaves this mechanic's list only (withdraw a live offer first) |
| PATCH `/:id/status` | M | `CONFIRMED` → `EN_ROUTE` → `ARRIVED` → `INSPECTION` (needs `startCode`) → `IN_PROGRESS` → `COMPLETED` (`confirmedFault`) |
| PATCH `/:id/location` | M | Position while on the way |
| POST `/:id/photos` | M | Before and after photos |
| POST `/:id/start-code` | C | New start code |
| POST `/:id/revisions` | M | Ask for an extra cost |
| PATCH, DELETE `/:id/revisions/:revisionId` | C approves or declines, M withdraws | |
| POST `/:id/dispute` | C, M | Report a problem with the booking |
| POST `/:id/customer-feedback` | M | Rate the customer |
| POST `/:id/warranty` | C | `description`, `photoIds` (`/files?purpose=COMPLAINT`): the same fault came back. Once per paid repair, within `warrantyDays` (setting, default 7) |
| PATCH `/:id/warranty` | M, S `requests.manage` | `status` `FIXED`; staff can also `REJECTED` with a `note` |
| PATCH `/:id/showcase` | M | `{ show }`: a finished job with before and after photos appears in the mechanic's gallery |

`GET /:id` also returns `warrantyUntil`, `warrantyClaim`, and `badges` on the mechanic (`VERIFIED`, `TOP_RATED`, `JOBS_50`, `EXPERIENCED`); offers carry the same `badges`. The public mechanic profile (`/auth/mechanics/:id`) returns `gallery`.

## Offers — `/bids`

| Method and path | Access | Purpose |
|---|---|---|
| GET `/my` | M | Own offers |
| GET `/request/:requestId` | C | Ranked offers with distance, labels and `priceCheck` (`HIGH`, `LOW`, `USUAL`) |
| POST `/` | M | Send an offer or accept the customer's price (`acceptCustomerBudget`) |
| PATCH `/:bidId`, POST `/:bidId/withdraw` | M | Change or withdraw |
| POST `/:bidId/counter` | C | Suggest another price |
| POST `/:bidId/counter/answer` | M | Agree or refuse |
| PATCH `/:bidId/reject` | C | Decline |
| POST `/accept` | C | Book one offer (only one booking per request) |

## Car check — `/diagnosis`

| Method and path | Access | Purpose |
|---|---|---|
| POST `/run` | user | `symptoms[]`, `description`, `vehicleId` → causes, `severity`, `urgent`, `serviceCategory` |
| GET `/history` | user | Earlier checks |
| GET `/` | user | Active rules |
| POST `/rules`, PATCH `/rules/:id` | S `catalog.manage` | Manage rules |

## Spare parts — `/parts`

| Method and path | Access | Purpose |
|---|---|---|
| GET `/?search&category&condition&make&model&minPrice&maxPrice&sort&page` | public | Parts for sale |
| GET `/:id`, `/:id/compare` | public | One part; other listings of it, cheapest first |
| POST `/`, PATCH and DELETE `/:id` | user (own) | Sell; `photoIds` come from `/files?purpose=PART` |
| POST `/:id/purchase` | user | Ask to buy (`deliveryAddress`, `buyerPhone`, cash on delivery) |
| GET `/my/listings`, `/orders/my`, `/orders/:orderId` | user | Own listings and orders |
| PATCH `/orders/:orderId/status` | seller, buyer | `REQUESTED` → `CONFIRMED`/`DECLINED` → `SHIPPED` → `DELIVERED`, or `CANCELLED` |
| GET `/orders/all` | S | All orders |

## Other

| Path | Access | Purpose |
|---|---|---|
| GET `/health`, `/config` | public | Status; repair types, areas, settings |
| GET `/repair-history`, `/repair-history/vehicle/:vehicleId` | user | Finished repairs with parts, labour and confirmed fault |
| GET `/vehicles`, POST `/vehicles`, GET/PATCH/DELETE `/vehicles/:id` | C | Garage |
| GET `/vehicles/:id/health` | C | Health `score` (100 minus overdue, due-soon and unknown services) and each regular service (`OIL_CHANGE`, `BRAKES`, `TYRES`, `AC`, `BATTERY`, `TUNE_UP`) with `status`, last and next date and reading. Reminders (`REMINDER` notifications) are sent every six hours |
| POST `/vehicles/:id/maintenance` | C | `item`, `doneAt`, `mileage?`: a service done elsewhere |
| POST `/assistant/photo` `{ fileId, language: en\|ur\|roman, note? }` | user | A photo (`/files?purpose=REQUEST`) checked by the assistant's model: `seen`, `problems[]`, `safeToDrive` (`YES`, `CAREFUL`, `NO`), `advice`, `category` |
| POST `/files?purpose=…` (raw bytes), GET `/files/:id` | user | Private files |
| GET `/chat/conversations`, `/chat/:conversationId`, `/chat/:conversationId/info`, POST `/chat` | participants | Messages |
| GET `/payments/my`, `/earnings`, `/:id`; POST `/:id/paid`, `/:id/confirm`, `/:id/not-received` | C, M | Cash invoices |
| GET `/reviews/mechanic/:id`; POST `/reviews`, `/reviews/:id/report` | public / user | Reviews |
| GET `/notifications`, `/unread-count`; PATCH `/read-all`, `/:id/read` | user | Notifications |
| POST `/complaints`, GET `/complaints/my` | user | Support |
| POST `/assistant` `{ messages: [{ role, content }], page? }` | C, M | AI assistant; answers in English, Urdu or Roman Urdu and looks up only the caller's own requests and verification. 503 until `ANTHROPIC_API_KEY` is set |
| `/services` | user | Older workshop bookings, kept for compatibility |
| GET `/admin/analytics?from&to` | S `overview.read` | Request funnel, median minutes to the first offer and to a finished repair, requests per weekday and hour, a heat map of ~1 km squares, top mechanics, ratings and warranty rate |
| GET `/admin/warranty-claims?status` | S `requests.read` | Warranty claims, open ones first |
| `/admin/*` | S | Portal: overview, people, verification, requests, payments, tickets, reviews, categories, areas, settings, staff, audit log, export |

## Live updates (Socket.IO)

Connect with `auth: { token }`. Events only say *what* changed; load the details through the API:
`new_bidding_request`, `request_updated`, `bid_received`, `bid_updated`, `bid_accepted`, `new_message`,
`messages_read`, `mechanic_location`, `notification`, `verification_updated` (staff and the mechanic concerned).
Staff also receive `request_updated` the moment a request is created.
