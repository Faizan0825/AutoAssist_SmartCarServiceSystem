# AutoAssist: Smart Car Service System - Implementation Plan

## 1. Executive Summary & Architecture Overview

The **AutoAssist Smart Car Service System** is an enterprise-grade automotive service management platform built with strict separation of concerns across its frontend and backend tiers:

- **Core Backend (`backend/express-api/`)**: Built with **Node.js, Express.js, TypeScript, and Socket.io**. Serves as the central REST API engine, authentication provider (JWT + RBAC), business logic handler, and real-time event dispatcher for live vehicle repair progress.
- **Web Admin & Workshop Portal (`backend/nextjs-portal/`)**: Built with **Next.js 14+ (App Router), React, TypeScript, and Tailwind CSS**. Empowers workshop managers and service advisors to track bay occupancy, assign mechanics, process work orders, and review analytics.
- **Mobile Frontend (`frontend/flutter-app/`)**: Built with **Flutter (Dart)** for cross-platform iOS and Android deployment. Designed for vehicle owners and mechanics to book service appointments, monitor real-time repair stages, view diagnostic history, and trigger roadside SOS assistance.

```mermaid
flowchart TD
    subgraph Clients["Frontend Tier"]
        Flutter["Flutter Mobile App (iOS / Android)<br/>• Vehicle Garage & Diagnostic Log<br/>• Service Booking Wizard<br/>• Live Repair Progress Tracker<br/>• Roadside SOS Dispatch"]
    end

    subgraph WebAdmin["Web Management Tier"]
        NextJS["Next.js Web Portal (App Router + Tailwind)<br/>• Service Bay & Queue Board<br/>• Mechanic Assignment & Work Orders<br/>• Inventory & Invoice Analytics"]
    end

    subgraph CoreBackend["Backend Tier (Express.js + TypeScript)"]
        Gateway["Express API Gateway & Router (/api/v1)"]
        AuthMiddleware["JWT Authentication & RBAC Middleware"]
        SocketServer["Socket.io Real-Time Event Hub"]
        Controllers["Controllers (Auth, Bookings, Vehicles, Diagnostic)"]
        Services["Business Logic & Service Layer"]
    end

    subgraph DataStorage["Data & State Tier"]
        Postgres[(PostgreSQL Database<br/>Users, Vehicles, Bookings, Parts)]
        Redis[(Redis Cache & Pub/Sub<br/>Active Bay Sessions, Rate Limiting)]
    end

    Flutter -- "REST (JSON) / WebSockets" --> Gateway
    NextJS -- "Server/Client Fetch (REST)" --> Gateway
    Gateway --> AuthMiddleware
    AuthMiddleware --> Controllers
    Controllers --> Services
    Services --> Postgres
    Services --> Redis
    SocketServer <--> Flutter
    SocketServer <--> NextJS
```

---

## 2. Project Directory Structure

```
AutoAssist_SmartCarServiceSystem/
│
├── .gitignore                           # Unified git ignore for Node, Next.js, and Flutter
├── docker-compose.yml                   # PostgreSQL and Redis services for local dev
├── README.md                            # Workspace quickstart and environment summary
│
├── backend/
│   ├── express-api/                     # Core REST & Real-Time API (Port 5000)
│   │   ├── src/
│   │   │   ├── config/                  # Environment variables & DB connection
│   │   │   ├── controllers/             # Auth, Service Booking, Vehicle controllers
│   │   │   ├── middlewares/             # JWT auth, RBAC, error handler, Zod validation
│   │   │   ├── models/                  # Domain entity interfaces & database models
│   │   │   ├── routes/                  # Express v1 modular routes (/auth, /services, /vehicles)
│   │   │   ├── services/                # Business logic, pricing calculator, status state machine
│   │   │   ├── utils/                   # Standardized ApiResponse wrapper and logger
│   │   │   ├── app.ts                   # Express application setup, CORS & Helmet security
│   │   │   └── server.ts                # HTTP and Socket.io server bootstrap
│   │   ├── .env.example                 # Environment configuration template
│   │   ├── package.json                 # Express dependencies and build scripts
│   │   ├── tsconfig.json                # TypeScript compiler configuration
│   │   └── README.md
│   │
│   └── nextjs-portal/                   # Management & Workshop Dashboard (Port 3000)
│       ├── src/
│       │   ├── app/                     # Next.js App Router (Dashboard, Bookings, Analytics)
│       │   ├── components/              # Reusable UI (Sidebar, Header, StatCard, BayTable)
│       │   ├── lib/                     # API fetch client configured for Express backend
│       │   └── types/                   # TypeScript schemas for frontend state
│       ├── .env.example                 # Next.js environment configuration
│       ├── next.config.mjs              # Next.js configuration
│       ├── tailwind.config.ts           # Tailwind CSS design system setup
│       ├── postcss.config.mjs           # PostCSS configuration
│       ├── package.json                 # Next.js dependencies
│       └── README.md
│
└── frontend/
    └── flutter-app/                     # Cross-Platform Mobile Client (iOS & Android)
        ├── lib/
        │   ├── core/                    # App constants, theme (Material 3), network client
        │   │   ├── constants/           # ApiConstants, AppColors, AppStrings
        │   │   ├── network/             # ApiClient (HTTP), ApiEndpoints
        │   │   └── theme/               # Light/Dark modern automotive themes
        │   ├── features/
        │   │   ├── auth/                # Login and Register presentation screens
        │   │   ├── home/                # Active vehicle dashboard and quick actions
        │   │   ├── vehicles/            # Garage management (add/view vehicles)
        │   │   ├── booking/             # Service package selection and booking wizard
        │   │   └── tracking/            # Live multi-stage service progression pipeline
        │   ├── app.dart                 # MaterialApp root
        │   └── main.dart                # Application entrypoint
        ├── pubspec.yaml                 # Flutter dependencies (http, socket_io_client, etc.)
        ├── analysis_options.yaml        # Strict linter rules
        └── README.md
```

---

## 3. Database Schema Design (Entity-Relationship)

```mermaid
erDiagram
    USER ||--o{ VEHICLE : owns
    USER ||--o{ SERVICE_BOOKING : creates
    VEHICLE ||--o{ SERVICE_BOOKING : undergoes
    SERVICE_BOOKING ||--o{ SERVICE_STAGE_LOG : tracks
    SERVICE_BOOKING ||--o{ INVOICE : generates
    USER ||--o{ SERVICE_BOOKING : assigned_mechanic

    USER {
        uuid id PK
        string name
        string email UK
        string password_hash
        string phone
        string role "CUSTOMER | MECHANIC | ADMIN"
        timestamp created_at
    }

    VEHICLE {
        uuid id PK
        uuid user_id FK
        string make
        string model
        int year
        string license_plate UK
        string vin UK
        int mileage
        string fuel_type "PETROL | DIESEL | ELECTRIC | HYBRID"
    }

    SERVICE_BOOKING {
        uuid id PK
        uuid user_id FK
        uuid vehicle_id FK
        uuid mechanic_id FK
        string service_type "MAINTENANCE | OIL_CHANGE | BRAKES | DIAGNOSTIC"
        string status "PENDING | CONFIRMED | IN_PROGRESS | AWAITING_PARTS | COMPLETED"
        string current_stage
        decimal estimated_cost
        decimal final_cost
        timestamp scheduled_date
    }

    SERVICE_STAGE_LOG {
        uuid id PK
        uuid booking_id FK
        string stage_name
        string notes
        timestamp updated_at
    }

    INVOICE {
        uuid id PK
        uuid booking_id FK
        decimal parts_total
        decimal labor_total
        decimal tax
        decimal grand_total
        string payment_status "UNPAID | PAID | REFUNDED"
    }
```

---

## 4. Phased Implementation Roadmap

### Phase 1: Environment & Base Setup (Completed)
- [x] Scaffold monorepo directory layout with `backend/express-api`, `backend/nextjs-portal`, and `frontend/flutter-app`.
- [x] Configure TypeScript compiler settings and package manifests for backend services.
- [x] Create core Express server with routing, middleware, controllers, and Socket.io scaffolding.
- [x] Configure Next.js 14 App Router, Tailwind design system, and admin dashboard layout.
- [x] Structure Flutter application with Material 3 styling, HTTP client, and clean feature directories.
- [x] Create root `docker-compose.yml` for PostgreSQL and Redis.

### Phase 2: Database Persistence & Authentication
- [ ] Connect ORM (Prisma or TypeORM) to PostgreSQL in `backend/express-api`.
- [ ] Implement refresh token rotation and password recovery flows.
- [ ] Connect Next.js authentication cookies with Express JWT.
- [ ] Implement secure persistent token storage (`flutter_secure_storage`) in Flutter.

### Phase 3: Core Service Operations & Booking Engine
- [ ] Build vehicle garage CRUD (VIN decoding, license plate lookup).
- [ ] Implement booking conflict detection and bay capacity scheduling.
- [ ] Implement workshop Kanban board in Next.js portal for drag-and-drop bay assignment.

### Phase 4: Real-Time Sockets & Push Notifications
- [ ] Wire live Socket.io events between Flutter client and Express server.
- [ ] Integrate Firebase Cloud Messaging (FCM) for background vehicle ready alerts and emergency SOS dispatch.

### Phase 5: Billing, Reporting & Production Deployment
- [ ] Integrate Stripe / payment gateway for instant in-app invoice clearance.
- [ ] Build revenue and workshop efficiency reports in Next.js.
- [ ] Dockerize all components with multi-stage production Dockerfiles and CI/CD pipelines.
