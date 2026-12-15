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

### API on Render

`render.yaml` in the repository root sets up the API. In Render choose **New → Blueprint**, pick this repository, and fill in `MONGODB_URI` (Atlas) and `ALLOWED_ORIGINS` (the Vercel address). `JWT_SECRET` is generated.

By hand instead (**New → Web Service**):

| Setting | Value |
|---|---|
| Root Directory | `backend/express-api` |
| Runtime | Node |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/v1/health` |
| Environment | `NODE_ENV=production`, `NODE_VERSION=22`, `TRUST_PROXY=1`, `JWT_SECRET`, `MONGODB_URI`, `ALLOWED_ORIGINS` |

In MongoDB Atlas, **Network Access** must allow Render (`0.0.0.0/0`, since Render's free plan has no fixed address).

### On Vercel

The website can run on Vercel (settings in `backend/nextjs-portal/vercel.json`). The API cannot: it keeps Socket.IO connections and in-memory state, so host it as in step 2.

1. Import the GitHub repository in Vercel and set **Root Directory** to `backend/nextjs-portal`.
2. Add the environment variables `NEXT_PUBLIC_API_URL` (`https://<api host>/api/v1`), `NEXT_PUBLIC_SOCKET_URL` (`https://<api host>`) and, if used, `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.
3. Add the Vercel address (for example `https://autoassist.vercel.app`) to `ALLOWED_ORIGINS` in the API's `.env`, then deploy.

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
| AI assistant (chatbot) | Google Gemini key (aistudio.google.com), or an Anthropic key | `GEMINI_API_KEY` + `GEMINI_MODEL` (default `gemini-flash-lite-latest`, ~1.5 s per answer); or `ANTHROPIC_API_KEY` + `ASSISTANT_MODEL` | Works with Gemini (tested live 2026-12-13); the key stays on the API server |

## Live demo on three devices

1. Deploy the API and the website as above (or run both on one laptop and open the website from the other devices on
   the same Wi-Fi: set `ALLOWED_ORIGINS` and `NEXT_PUBLIC_API_URL` to the laptop's network address).
2. GPS in browsers needs **HTTPS** (or `localhost`). On phones, open the website over HTTPS, or the request form falls back
   to typing the address.
3. Accounts on a database with the demo data (development only, `npm run seed` on an empty database):
   customer `customer@autoassist.com` / `customer123`, verified mechanic `mechanic@autoassist.com` / `mechanic123`,
   admin `admin@autoassist.com` / `admin123`. Never use these on a production database.
4. The scripted rehearsal of the whole demo: `node backend/nextjs-portal/e2e/demo.e2e.mjs` (see its header).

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
