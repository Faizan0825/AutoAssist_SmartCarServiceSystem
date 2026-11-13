# AutoAssist - Smart Car Service System

A modern, scalable, cross-platform Smart Car Service & Workshop Management System designed with clean separation of concerns.

## System Architecture Overview

```
AutoAssist_SmartCarServiceSystem/
├── backend/
│   ├── express-api/       # High-performance Core REST & WebSocket API (TypeScript)
│   └── nextjs-portal/     # Admin, Workshop Manager & Customer Web Portal (Next.js 14/15 App Router)
├── frontend/
│   └── flutter-app/       # Cross-platform Mobile App for Car Owners & Mechanics (iOS & Android)
└── docker-compose.yml     # Local orchestration for PostgreSQL, Redis, and services
```

---

## Tech Stack

| Layer | Technology | Primary Role |
| :--- | :--- | :--- |
| **Mobile Client** | **Flutter (Dart)** | Cross-platform app for vehicle owners (booking, live tracking, SOS) & mechanics |
| **Web Portal** | **Next.js (React/TypeScript)** | Workshop management, service center dashboard, scheduling & analytics |
| **Core Backend** | **Express.js (TypeScript)** | REST API, JWT auth, business logic, WebSocket real-time updates, ORM |
| **Database** | **PostgreSQL (or MongoDB)** | Relational storage for users, vehicles, service records, and invoices |
| **Cache / Queue** | **Redis** | Session management, job queue (BullMQ), and real-time pub/sub |

---

## Getting Started

### 1. Backend Core API (Express.js)
```bash
cd backend/express-api
npm install
cp .env.example .env
npm run dev
```
Default URL: `http://localhost:5000`

### 2. Backend Web / Admin Portal (Next.js)
```bash
cd backend/nextjs-portal
npm install
cp .env.example .env.local
npm run dev
```
Default URL: `http://localhost:3000`

### 3. Frontend Mobile App (Flutter)
```bash
cd frontend/flutter-app
flutter pub get
flutter run
```

---

## Implementation Roadmap
Refer to the detailed [Implementation Plan](./docs/IMPLEMENTATION_PLAN.md) or generated project artifact for phase-by-phase development instructions.
