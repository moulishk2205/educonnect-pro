# EduConnect Pro 🎓

A production-grade, full-stack K-12 School Management Platform built as a Turborepo monorepo.

[![CI](https://github.com/your-org/educonnect-pro/workflows/CI/badge.svg)](https://github.com/your-org/educonnect-pro/actions)

---

## Tech Stack

| Layer | Technology |
|---|---|
| Mobile (Student/Parent/Teacher) | React Native (Expo) |
| Driver App | Flutter |
| Web Admin Panel | Next.js 14 (App Router) |
| Backend API | Fastify + TypeScript |
| Real-Time | Socket.IO + Redis Pub/Sub |
| Database | PostgreSQL 16 + Prisma ORM |
| Cache | Redis 7 (ioredis) |
| Storage | AWS S3 + CloudFront CDN |
| GPS Streaming | MQTT (Eclipse Mosquitto) → Redis |
| Push Notifications | Firebase Cloud Messaging (FCM) |
| SMS | MSG91 |
| Maps | Google Maps SDK |
| Auth | JWT (15min access + 7d refresh HttpOnly cookie) |
| Payments | Razorpay |
| Background Jobs | BullMQ + Redis |
| CI/CD | GitHub Actions + Docker + AWS ECS |

---

## Quick Start

### Prerequisites
- Node.js 20+
- Docker + Docker Compose
- npm 10+

### 1. Clone and install

```bash
git clone https://github.com/your-org/educonnect-pro
cd educonnect-pro
npm install
```

### 2. Configure environment

```bash
cp .env.example .env
# Edit .env with your credentials
```

**Minimum required for local development:**
- `DATABASE_URL` — Postgres connection string (provided by docker-compose)
- `REDIS_URL` — Redis connection string (provided by docker-compose)
- `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` — at least 32 chars each
- `AWS_*`, `RAZORPAY_*`, `FCM_*` — for full feature testing

### 3. Start infrastructure

```bash
docker compose up -d
```

This starts:
- **PostgreSQL 16** on `localhost:5432`
- **Redis 7** on `localhost:6379`
- **Eclipse Mosquitto MQTT** on `localhost:1883` (TCP) and `localhost:9001` (WebSocket)

### 4. Initialize database

```bash
# Generate Prisma client
make prisma-generate

# Run database migrations
make db-migrate

# Seed demo data
make db-seed
```

### 5. Start development servers

```bash
# All apps in watch mode
make dev
```

| Service | URL |
|---|---|
| API (Fastify) | http://localhost:4000 |
| Web Admin (Next.js) | http://localhost:3000 |
| API Health | http://localhost:4000/health |

---

## Demo Credentials

After seeding, log in with:

| Role | Email | Password | School Code |
|---|---|---|---|
| Admin | admin@dpsdemo.edu.in | Admin@12345 | DEMO_SCH_001 |
| Teacher | priya.sharma@dpsdemo.edu.in | Teacher@12345 | DEMO_SCH_001 |
| Finance Officer | finance@dpsdemo.edu.in | Finance@12345 | DEMO_SCH_001 |
| Transport Manager | transport@dpsdemo.edu.in | Transport@12345 | DEMO_SCH_001 |

---

## Monorepo Structure

```
educonnect-pro/
├── apps/
│   ├── api/                  # Fastify backend (Node.js + TypeScript)
│   ├── web-admin/            # Next.js 14 admin panel
│   ├── mobile-parent/        # React Native Expo (Student + Parent)
│   ├── mobile-teacher/       # React Native Expo (Teacher)
│   └── mobile-driver/        # Flutter (Bus Driver)
├── packages/
│   ├── db/                   # Prisma schema + migrations + seed
│   ├── types/                # Shared TypeScript types & Zod schemas
│   ├── config/               # Env validation + strings
│   └── utils/                # Shared utilities
├── docker-compose.yml
├── .github/workflows/        # CI + Deploy pipelines
├── .env.example
├── Makefile
└── README.md
```

---

## API Routes

All routes prefixed with `/api/v1/`:

| Service | Routes |
|---|---|
| `/auth` | register, login, login/otp, refresh, logout, me |
| `/academic` | attendance, homework, marks, timetable, calendar, leave |
| `/communication` | announcements, messages, notifications/token |
| `/transport` | routes, stops, buses, assignments, trips, GPS tracking |
| `/finance` | fee-structure, fees, payments, Razorpay webhook |
| `/admin` | students, teachers, classes, subjects, school |
| `/analytics` | dashboard, engagement |
| `/reporting` | report jobs (async via BullMQ) |

---

## Testing

```bash
# All tests
make test

# API only (requires Postgres + Redis)
npm run test --workspace=apps/api

# Lint + typecheck
make lint
```

---

## Docker

```bash
# Build all images
make docker-build

# Or build individually
docker build -f apps/api/Dockerfile -t educonnect-api:latest .
docker build -f apps/web-admin/Dockerfile -t educonnect-web:latest .
```

---

## GPS Simulation

Test the live bus tracking pipeline:

```bash
# Publish a GPS packet via Mosquitto CLI
mosquitto_pub -h localhost -t "transport/gps/<BUS_ID>" \
  -m '{"busId":"<BUS_ID>","lat":28.6139,"lng":77.2090,"speed":25,"timestamp":"2026-03-13T10:00:00Z","tripId":"<TRIP_ID>"}'

# Verify bus location stored in Redis
redis-cli -a redis_secret GET "bus:location:<BUS_ID>"
```

---

## Environment Variables

See [`.env.example`](.env.example) for the complete list. Never commit your `.env` file.

---

## License

MIT © EduConnect Pro Team
