# AutoAssist Express API

The core backend service for the AutoAssist Smart Car Service System. Handles authentication, vehicle registration, service appointment booking, real-time vehicle repair status tracking (via Socket.io), and workshop operations.

## Features
- **TypeScript**: Type-safe development with ES modules.
- **MVC + Layered Architecture**: Routes, Controllers, Services, and Models separated cleanly.
- **JWT Authentication & RBAC**: Roles include `CUSTOMER`, `MECHANIC`, `ADMIN`.
- **Validation**: Strict schema validation using `Zod`.
- **Real-Time Updates**: Socket.io integration for live mechanic assignments and service stage changes.

## Directory Structure
```
src/
├── config/       # Env variables and database connection logic
├── controllers/  # Request validation and response dispatching
├── middlewares/  # Authentication, Error handling, and Zod validator
├── models/       # Entity definitions and data interfaces
├── routes/       # API route mappings (v1)
├── services/     # Core business logic
├── sockets/      # Real-time vehicle tracking socket handlers
├── utils/        # API response helpers and loggers
├── app.ts        # Express app configuration & middleware
└── server.ts     # HTTP & WebSocket server entrypoint
```

## Running Locally
```bash
npm install
npm run dev
```
Server runs on `http://localhost:5000`
