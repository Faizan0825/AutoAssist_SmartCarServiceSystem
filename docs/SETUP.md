# Setup

## What you need

- Node.js 20.19 or newer
- Flutter SDK (the app was checked with 3.50.2)
- A MongoDB replica set: MongoDB Atlas, or Docker. Without either, the API starts a **temporary** database with demo data.
- Microsoft Edge, only for the end-to-end check

## API (port 5000)

```bash
cd backend/express-api
npm install
cp .env.example .env     # then fill it in
npm run dev
```

**Before pointing it at a database that already has data, make a backup.** On start the API upgrades old records
(see "Upgrading" in [DEPLOYMENT.md](DEPLOYMENT.md)).

If the database in `MONGODB_URI` cannot be reached, a development server falls back to a temporary database and
says so in its log. Everything saved there is lost when it stops. A production server stops with an error instead.

### Local database with Docker

```bash
docker compose up -d
```

Then set `MONGODB_URI=mongodb://127.0.0.1:27017/autoassist_db?replicaSet=rs0`.

### Demo accounts (temporary database only)

| Role | Email | Password |
|---|---|---|
| Customer | customer@autoassist.com | customer123 |
| Customer | customer2@autoassist.com | customer456 |
| Mechanic | mechanic@autoassist.com | mechanic123 |
| Mechanic | mechanic2@autoassist.com | mechanic456 |
| Mechanic | mechanic3@autoassist.com | mechanic789 |
| Admin | admin@autoassist.com | admin123 |

### First administrator on a real database

```bash
npm run create-admin -- you@example.com 03001234567 "Your Name"
```

It prints a one-time password. Sign in and change it.

## Website and admin portal (port 3000)

```bash
cd backend/nextjs-portal
npm install
cp .env.example .env.local
npm run dev
```

The admin portal is at `http://localhost:3000/admin`.

## Mobile app

```bash
cd frontend/flutter-app
flutter pub get
flutter run                                                     # Android emulator
flutter run --dart-define=API_URL=http://192.168.1.10:5000      # real phone on the same Wi-Fi
```

## Tests

```bash
cd backend/express-api && npm run typecheck && npm test         # API, on a temporary database
cd frontend/flutter-app && flutter analyze && flutter test      # app
```

End-to-end check of the app (two "phones" in a headless browser, on its own temporary database; uses ports 3200 and 5100):

```bash
cd frontend/flutter-app
flutter build web --no-web-resources-cdn --dart-define=E2E=true --dart-define=API_URL=http://localhost:5100
cd e2e && npm install && npm test
```

Screenshots are written to `e2e/screens/`.

## Smart diagnosis rules

The starting rules are in `backend/express-api/src/config/diagnosisRules.ts` and are copied into the database once.
They are general automotive guidance: **have a qualified mechanic review them** before real customers use them.
Staff with the catalog permission change them through `POST /api/v1/diagnosis/rules` and
`PATCH /api/v1/diagnosis/rules/:id` (there is no portal screen yet).

## Price warnings

"Usual price" and the high/low warnings use only payments confirmed on this platform (same repair type, last
12 months, within 50 km), with the median and inter-quartile range. They stay hidden until there are 10 such repairs.
