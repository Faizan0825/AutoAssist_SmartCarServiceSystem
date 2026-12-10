# Deployment guide

Nothing has been deployed yet. This is the order to do it in.

## 1. Database (MongoDB Atlas)

1. Create a cluster and a database user with access to this one database only.
2. Under *Network Access*, allow the address of the API server (not `0.0.0.0/0`).
3. Turn on backups.

## 2. API

Host it on any server that runs Node.js 20.19+ and supports WebSockets.

```bash
cd backend/express-api
npm ci
npm run build
NODE_ENV=production npm start
```

Required: `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` (random, 32+ characters), `ALLOWED_ORIGINS`
(the website's `https://` address). The server refuses to start in production without them.
Set `TRUST_PROXY=1` behind one proxy, so that sign-in limits see real addresses. Serve it over HTTPS only.

Health check: `GET /api/v1/health`.

Run **one** instance: live updates and rate limits are kept in memory. More instances need a shared store first.

Files (photos, documents) are stored in MongoDB. Watch the database size.

## 3. Website

```bash
cd backend/nextjs-portal
npm ci
NEXT_PUBLIC_API_URL=https://api.example.com/api/v1 NEXT_PUBLIC_SOCKET_URL=https://api.example.com npm run build
npm start
```

## 4. Mobile app

```bash
cd frontend/flutter-app
flutter build appbundle --dart-define=API_URL=https://api.example.com
```

Android needs a signing key and the Android SDK; iPhone needs a Mac with Xcode. Neither has been built or tried on a
real phone yet.

## 5. Accounts to create

| Feature | What to set up | Where it goes | State |
|---|---|---|---|
| Google sign-in | OAuth client IDs (web, Android with the signing key's SHA-1, iOS) | `GOOGLE_CLIENT_IDS` | Code ready, never run with a real account |
| Email codes | SMTP account | `SMTP_URL`, `MAIL_FROM` | Code ready, never sent |
| SMS codes | Twilio number | `TWILIO_*` | Code ready, never sent |
| Push messages | Firebase project and service account; then add `firebase_messaging` and its config files to the app | `FIREBASE_SERVICE_ACCOUNT` | Server ready; **the app does not receive pushes yet** |
| Easypaisa / JazzCash | Merchant accounts | not built | Cash only |

Without email or SMS, a production server cannot send verification codes.

## Upgrading an existing installation

- [ ] Back up the database and check that the backup can be restored
- [ ] Note the current version (`git rev-parse HEAD`)
- [ ] Update `.env` from `.env.example` (new: `ALLOWED_ORIGINS`, `AUDIT_SECRET`, integration values)
- [ ] `npm ci` in the API and the website (the API moved to Mongoose 9)
- [ ] Start one API instance and read the log: each `[Migration]` line runs once
- [ ] Sign in as a customer, a mechanic and an admin; open an old request and an old chat
- [ ] Publish the app update together with the API (spare-part orders now wait for the seller to accept)

Going back means restoring the backup and the old version: the upgrade changes data.

## Before real users

- [ ] A lawyer has reviewed the terms and privacy texts (they are drafts)
- [ ] The commission (10% placeholder) is decided
- [ ] A mechanic has reviewed the diagnosis rules
- [ ] The demo accounts do not exist in the production database
- [ ] Someone is responsible for tickets, disputes and removing bad spare-part listings
