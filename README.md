# AutoAssist - Smart Car Service System

A modern, scalable, cross-platform Smart Car Service & Workshop Management System designed with clean separation of concerns.

## Parts of the project

```
backend/express-api/     REST and live-update API (Express, TypeScript, MongoDB)
backend/nextjs-portal/   Website and admin portal (Next.js)
frontend/flutter-app/    Mobile app for customers and mechanics (Flutter, English and Urdu)
docker-compose.yml       A local database for development
```

## Run it in the browser

```bash
cd backend/express-api && npm install && npm run dev     # API on http://localhost:5000
cd backend/nextjs-portal && npm install && npm run dev   # website on http://localhost:3000
```

- Website: http://localhost:3000
- Admin portal: http://localhost:3000/admin. Create the first admin with `npm run create-admin` in `backend/express-api` (see [Setup](./docs/SETUP.md)).

Without a reachable database in `MONGODB_URI`, the API starts a temporary database with demo data.

## Approving mechanics

A new mechanic account cannot go online or send offers until staff approve it.

1. The mechanic signs up. The status is **No application yet**.
2. In the app, the mechanic sends the CNIC, a workshop photo and a photo holding the CNIC. The status becomes **Waiting for a decision**.
3. In the admin portal, open **Mechanics**. A notice shows how many mechanics are waiting. Each row has a **Review and approve** button (or **Review** for everyone else).
4. The review panel shows the profile, CNIC and documents. Choose **Approve**, **Ask for documents** or **Reject**. The last two need a message that the mechanic reads.

Approve is only possible once the documents have been sent. Only a Super Admin or a Verification Officer sees these buttons.

## Documentation

- [Setup and tests](./docs/SETUP.md)
- [Deployment and upgrade checklist](./docs/DEPLOYMENT.md)
- [API reference](./docs/API.md)
- [What is finished and what is not](./docs/IMPLEMENTATION_STATUS.md)
- [Original implementation plan](./docs/IMPLEMENTATION_PLAN.md)
