# FlowForge Ops — Multi-Tenant Workflow Automation & Webhook Hub

[![CI](https://github.com/AtharvShinde2004/flowforge-ops/actions/workflows/ci.yml/badge.svg)](https://github.com/AtharvShinde2004/flowforge-ops/actions/workflows/ci.yml)
[![CodeQL](https://github.com/AtharvShinde2004/flowforge-ops/actions/workflows/codeql.yml/badge.svg)](https://github.com/AtharvShinde2004/flowforge-ops/actions/workflows/codeql.yml)
[![Live Demo](https://img.shields.io/badge/Live_Demo-Vercel-10B981?logo=vercel)](https://flowforge-ops-six.vercel.app)

- **Live App:** [https://flowforge-ops-six.vercel.app](https://flowforge-ops-six.vercel.app)
- **Health Endpoint:** [https://flowforge-ops-six.vercel.app/api/health](https://flowforge-ops-six.vercel.app/api/health)

**FlowForge Ops** is a full-stack **Next.js 15 (App Router) + TypeScript** workflow automation platform inspired by production n8n / webhook operations pipelines. It includes **constant-time HMAC-SHA256 webhook verification**, **replay-safe idempotency deduplication**, an **interactive DAG node builder**, **execution trace waterfalls with DLQ retry**, a **built-in CRM/Sheet/Email sink**, and **server-enforced RBAC with SHA-256 hashed API keys**.

## Architecture

```mermaid
flowchart LR
  SRC["Webhook Producers\n(Forms · Billing · CI/CD)"] -->|POST + X-FlowForge-Signature| WH["/api/webhooks/:slug\n(HMAC + Timestamp + Idempotency)"]
  UI["Next.js 15 Command Center\n(React 19 + TypeScript + Tailwind)"] -->|HttpOnly Session Cookie| API["App Router API Routes\n(/api/workflows · /runs · /crm · /keys)"]
  WH --> ENG["DAG Execution Engine\n(Condition · Transform · Actions)"]
  API --> ENG
  ENG --> CRM["CRM Leads · Sheet Rows · Email Outbox"]
  ENG --> DLQ["Runs & Dead Letter Queue\n(Timing Waterfall + Retry)"]
```

## Key Features

- **Real HMAC-SHA256 Webhook Receiver (`/api/webhooks/:slug`)** — Verifies raw request bodies with `crypto.timingSafeEqual`, validates `X-FlowForge-Timestamp` (±5 min skew protection), and deduplicates duplicate `Idempotency-Key` deliveries cleanly.
- **Interactive Webhook Simulator** — Edit JSON payloads, sign events live, toggle **tampered signature** to prove `401 Unauthorized` security enforcement, send duplicate keys to verify `deduplicated` replay handling, or simulate downstream `504` failures to test DLQ recovery.
- **Visual DAG Workflow Builder** — Inspect, toggle Active/Paused, append/remove nodes (`condition.branch`, `transform.map`, `lead.upsert`, `sheet.append`, `email.notify`, `http.webhook` with SSRF guard), edit node configs, and save straight to the backend.
- **Execution Traces & Retry Queue (DLQ)** — Filter runs by status (`succeeded`, `failed`, `deduplicated`), inspect per-step timing waterfalls and payloads, and replay failed runs with one click.
- **Built-in CRM, Sheet Log, Email Outbox & Audit Trail** — Watch real records appear the moment a webhook executes, plus append-only security auditing.
- **RBAC & Scoped API Keys** — Salted `scrypt` password hashing, HMAC-signed HttpOnly sessions (`owner`, `operator`, `viewer`), and API keys stored solely as SHA-256 digests.

## Local Quickstart

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Zero external API keys or database setup are required in demo mode.

### Run with Docker Compose + PostgreSQL

```bash
cp .env.example .env
docker compose up --build
```

The normalized multi-tenant PostgreSQL schema lives at [`db/schema.sql`](./db/schema.sql) with composite indexes and a unique partial index for webhook idempotency.

### Run Tests, Typecheck & Build

```bash
npm test
npm run typecheck
npm run build
```

## Demo RBAC Roles

Switch roles directly from the **RBAC & Keys** tab:

| Role | Email | Permissions |
| --- | --- | --- |
| `owner` | `owner@flowforge.dev` | Full access: workflows, DLQ retries, API keys, demo reset |
| `operator` | `operator@flowforge.dev` | Edit/toggle workflows & retry failed runs (`403` on API keys) |
| `viewer` | `viewer@flowforge.dev` | Read-only dashboards, traces, CRM (`403` on mutations) |

## Author

Built by **Atharv Shinde** — Full Stack Web Developer | AI & Agent Engineering
- GitHub: [@AtharvShinde2004](https://github.com/AtharvShinde2004)
- Email: shindeatharv576@gmail.com
