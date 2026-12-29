# MediTrack — Project Guide

MediTrack is an offline-first, zero-knowledge encrypted personal health app built from scratch with **React Native (Expo, TypeScript)** and **Node.js / Express 5 / PostgreSQL (TypeScript, Prisma)**.

It stores medical reports, tracks vitals and lab trends, manages medicine reminders and appointments, and encrypts every sensitive record on the phone before saving or syncing.

For the companion product strategy, research, and privacy-preserving analytics plan (PRD, RICE matrix, usability tests, zero-PHI tracking plan, SQL cohort analyses, and A/B test specs), see [PRODUCT_AND_ANALYTICS_GUIDE.md](./PRODUCT_AND_ANALYTICS_GUIDE.md).

| Part | Contents |
| --- | --- |
| 1 | [Overview and product scope](#1-overview-and-product-scope) |
| 2 | [Tech stack](#2-tech-stack) |
| 3 | [Features and milestones](#3-features-and-milestones) |
| 4 | [Architecture and design](#4-architecture-and-design) |
| 5 | [Project structure](#5-project-structure) |
| 6 | [Build roadmap](#6-build-roadmap) |
| 7 | [Learning resources and key design questions](#7-learning-resources-and-key-design-questions) |

---

## 1. Overview and product scope

### What MediTrack does
- **Medical reports vault:** Capture/pick medical documents (lab reports, prescriptions, scans, other sheets), encrypt locally, search/filter/sort offline, export filtered PDFs, and share selected reports via zero-knowledge expiring links.
- **Health metrics & trend graphs:** Track daily/weekly vitals (blood sugar, blood pressure, weight + auto BMI, SpO₂) and lab biomarkers (HbA1c, lipid panel, TSH, hemoglobin, creatinine, vitamin D) with clean trend charts and reference bands.
- **Medicines & appointments:** Multiple daily reminders, snooze, dose logging (`Taken` / `Skipped`), adherence stats, stock tracking with refill alerts, and appointment tracking with calendar export.
- **Privacy by design:** Every sensitive field and file is encrypted on-device with AES-256-GCM before touching local disk or the backend. The server never sees the password, recovery code, or data key.

### Release philosophy
- **v1.0 (Core MVP — Phases 0–6 + 8):** Complete, tested, deployed app that works end-to-end with manual entry, E2EE, offline-first sync, trend charts, doctor share links, reminders, backups, and CI/CD.
- **v1.1 (Phase 7):** On-device OCR **strictly for printed lab reports** (never handwritten doctor sheets/prescriptions), with mandatory user review before saving.
- **v1.2 (Optional stretch):** Android **Health Connect** integration to sync wearable metrics (resting HR, SpO₂, steps, sleep, weight) with local aggregation and deduplication.

---

## 2. Tech stack

### 2.1 Mobile app

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | **Expo (latest stable SDK — verify at init)** + React Native | Develop on-device with Expo Go; cloud builds (EAS) when native modules are needed |
| Language | TypeScript (strict) | Catches bugs at compile time |
| Navigation | expo-router | File-based routing |
| Server data | TanStack Query | Caching, retries, loading/error states |
| App state | Zustand | Small, simple global store (session, settings) |
| Local database | expo-sqlite + Drizzle ORM | Typed queries, transactions, migrations |
| Secrets | expo-secure-store | Android Keystore / iOS Keychain |
| Crypto | `@noble/ciphers` (AES-256-GCM), `@noble/hashes` (Argon2id / scrypt, HKDF), `expo-crypto` (CSPRNG) | Audited, pure JS, works in Expo Go |
| Camera / images | expo-image-picker, expo-image-manipulator | Capture/pick + resize before encrypting |
| Files | expo-file-system | Encrypted blobs in the app's document directory |
| Charts / trends | react-native-gifted-charts (or victory-native) | Vitals & lab trend graphs with reference bands |
| Notifications | expo-notifications | Scheduled local reminders + action buttons |
| PDF | expo-print + expo-sharing | HTML → PDF → share sheet |
| File import | expo-document-picker | Encrypted backup restore |
| Forms | react-hook-form + zod | Client-side validation matching backend schemas |
| Biometrics | expo-local-authentication | Fingerprint / biometric app lock |
| OCR (v1.1, lab reports only) | ML Kit text recognition (dev build) | On-device, private; printed lab reports only |
| Wearables (v1.2, optional) | `react-native-health-connect` (dev build) | Read synced smartwatch data via Android Health Connect |
| Tests | Jest + React Native Testing Library | Unit, crypto, parser, sync, and component tests |

**Expo Go boundary:** Core v1.0 runs entirely in Expo Go. Native integrations (ML Kit OCR in v1.1, Health Connect in v1.2, and optional native exact alarms) use an EAS development build.

### 2.2 Backend

| Concern | Choice | Why |
| --- | --- | --- |
| Runtime | Node.js LTS + TypeScript | Shared language with the mobile app |
| Framework | Express 5 | Mature, minimal, native async error handling |
| Database | PostgreSQL | Relational, free hosting (Neon) |
| ORM | Prisma | Typed queries, migrations, Studio |
| Validation | zod | Single schema validates and types each request |
| Auth | JWT access (15 min) + rotated hashed refresh tokens (30 days) | Secure sessions without frequent re-logins |
| Key hashing | argon2 (or bcrypt) of client-derived `authKey` and `recoveryAuthKey` | Industry-standard server-side verifier |
| Security | helmet, cors (allowlist), express-rate-limit | Security headers, origin control, brute-force defense |
| Files | Local disk in dev → S3-compatible storage (Cloudflare R2) in prod, presigned PUT/GET URLs | Client uploads/downloads ciphertext directly; Node doesn't buffer 5 MB blobs |
| Logging & ops | pino + request correlation IDs + scheduled cleanup job | Structured logs, request tracing, purge expired tokens / orphan files / old tombstones |
| Tests | Vitest or Jest + Supertest + real Postgres | Real HTTP, DB, concurrency, and sync integration tests |
| Local dev | Docker Compose for Postgres | One command to start the database |
| Docs | OpenAPI (`zod-to-openapi`) + Swagger UI | Interactive API exploration |
| Deploy | Render or Railway + Neon Postgres + Cloudflare R2 | Free-tier friendly, public URL |

---

## 3. Features and milestones

Priority: **P0** = core v1.0 must-have, **P1** = high-impact differentiator, **P2** = deferred post-v1.0.

### 3.1 Core product features (v1.0)

| # | Feature | Priority | Notes |
| --- | --- | --- | --- |
| F1 | Register / login / logout | P0 | Real JWT + rotated refresh tokens; logout clears local secrets & DB |
| F2 | Account recovery | P0 | High-entropy recovery code shown once at signup (verifiable via `recoveryAuthKey`) |
| F3 | Change password | P0 | Re-wraps `dataKey` and revokes old refresh tokens; zero data re-encryption |
| F4 | Add report (camera or gallery) | P0 | `reportType` stored inside `encMeta` (`lab_report`, `prescription`, `scan`, `other`); resize → encrypt → save to document dir → delete temp original |
| F5 | Report list, sort, filter, search | P0 | Offline thumbnails decrypted on the fly; filter by `reportType`, doctor, hospital, condition |
| F6 | View / edit / delete report | P0 | Pinch-to-zoom viewer, soft delete synced across devices |
| F7 | Export reports to PDF | P0 | Filter by doctor/condition/hospital → A4 PDF with images → share sheet |
| F8 | Encrypted backup export/import | P0 | Raw ciphertext bundle; round-trip tested |
| F9 | Medicine reminders (multiple times/day) | P0 | Scheduled local notifications |
| F10 | Snooze | P0 | Notification action buttons |
| F11 | Appointments + add to calendar | P0 | Pre-filled phone calendar event + in-app reminder notifications |
| F12 | Light / dark theme | P0 | Follows system, remembered in settings |
| F13 | Offline-first sync | P0 | Full offline functionality; outbox + monotonic cursor sync |
| F14 | Health metrics, vitals & trend graphs | P1 | Manual quick log for Sugar (`fasting`/`post_meal`/`random`), BP (paired sys/dia + pulse), Weight (+ auto BMI), SpO₂, and lab markers (HbA1c, lipid panel, TSH, Hemoglobin, Creatinine, Vitamin D). `1M/3M/6M/1Y/All` charts, shaded reference bands, deltas, tap-to-open linked report, non-medical-advice disclaimer |
| F15 | Medicine dose log & daily checklist | P1 | Tap `Taken` / `Skipped` from notification or dashboard |
| F16 | Adherence stats | P1 | Weekly % taken and streaks built on F15 |
| F17 | Stock tracking + refill alerts | P1 | `stockCount` decoupled from metadata edits so offline dose logs never overwrite edits |
| F18 | Biometric app lock | P1 | Gates app open via fingerprint/face unlock |
| F19 | Share with doctor (zero-knowledge link) | P1 | Time-limited, revocable link to selected reports encrypted with a random key kept only in the URL fragment (`#key=...`) |

### 3.2 Post-v1.0 milestones

| # | Feature | Milestone | Notes |
| --- | --- | --- | --- |
| M1 | **Lab-report-only OCR** | v1.1 (P1) | On-device ML Kit **strictly for printed `lab_report` items** (never handwritten doctor sheets/prescriptions). Parses top 8–10 common biomarkers + unit variants into a mandatory **Review & Edit** screen. Benchmarked against 10–15 anonymized text fixtures in Jest |
| M2 | **Smartwatch sync (Health Connect)** | v1.2 (P2) | Read resting HR, SpO₂, steps, sleep, weight (plus BP/glucose if present) on app open; **aggregate locally** (avoid per-minute DB/sync floods) and deduplicate via external `recordId` (`source: 'health_connect'`). Note: budget watches vary in Health Connect support, and consumer watches don't measure clinical blood sugar |
| M3 | Family profiles (parent, child) | Deferred | Multi-profile under one account |
| M4 | Multi-language (EN + HI/TE) | Deferred | i18n |
| M5 | Custom native exact alarm-clock module | Optional | Android full-screen alarm over lock screen via Expo config plugin |
| M6 | Crash reporting (Sentry) | Deferred | Production observability |

### 3.3 Engineering deliverables
- GitHub Actions CI: lint, type-check, unit + Supertest integration tests against a **real Postgres** service container on every push.
- Failure-mode & chaos tests: wrong key, tampered ciphertext, **swapped GCM AAD**, concurrent 401 token-refresh race, duplicate `clientMutationId` push, stale `baseVersion` conflict, same-millisecond cursor pagination, offline delete sync.
- EAS Build: downloadable APK attached to a GitHub Release.
- Deployed backend with public URL, Swagger UI, `/health/live` + `/health/ready`, presigned R2 storage, and cleanup cron job.
- Docs: `docs/THREAT_MODEL.md`, short ADRs in `docs/adr/`, architecture diagram, screenshots, 60-second demo GIF, and measured benchmarks.

---

## 4. Architecture and design

### 4.1 High-level architecture

```text
┌──────────────────────────── Phone (Offline-first) ────────────────────────────┐
│                                                                               │
│  expo-router UI ──► features/ (reports, metrics, ocr, medicines, appts)       │
│                         │                                                     │
│       ┌─────────────────┼──────────────────┐                                  │
│       ▼                 ▼                  ▼                                  │
│  SQLite + Drizzle   crypto/ (noble)   notifications/                          │
│  (tables + outbox)  (AES-256-GCM+AAD) (local alarms)                          │
│       │                                                                       │
│       ▼                                                                       │
│  sync/ engine ──► api/client (JWT + serialized refresh lock)                  │
│  expo-secure-store (tokens + dataKey)                                         │
│  expo-file-system (encrypted blobs in DocumentDir)                            │
└──────────────────────────┬────────────────────────────────────────────────────┘
                           │ HTTPS (/api/v1)          Direct presigned PUT/GET
                           ▼                                     ▼
               ┌───────────────────────┐              ┌────────────────────┐
               │ Express 5 + Prisma    │              │ Cloudflare R2 / S3 │
               │  ├─ /auth/*           │              │ (encrypted blobs)  │
               │  ├─ /sync/{push,pull} │              └────────────────────┘
               │  ├─ /files/*          │
               │  ├─ /shares/*         │
               │  └─ jobs/ (cleanup)   │
               └───────────┬───────────┘
                           ▼
                    ┌─────────────┐
                    │ PostgreSQL  │
                    └─────────────┘
```

### 4.2 Data model

All IDs are **UUIDs generated on the client**, so every record has the same ID locally and on the server. Every synced table carries `version` (optimistic concurrency), `changeSeq` (server-assigned monotonic `BIGSERIAL` cursor for pulls), `updatedAt` (server-assigned on commit), and `deletedAt` (soft delete so deletions sync).

**Server (Prisma / PostgreSQL)**

| Table | Columns | Notes |
| --- | --- | --- |
| User | id, email (unique), name, authKeyHash, recoveryAuthKeyHash, kdfSalt, kdfParams, wrappedDataKey, recoveryWrappedDataKey, createdAt | Server never sees password, recovery code, or `dataKey` |
| RefreshToken | id, userId, tokenHash, expiresAt, revokedAt | Rotated on refresh; all revoked on password change/recovery |
| SyncMutation | clientMutationId (PK), userId, tableName, recordId, responseVersion, createdAt | Idempotency log so retried pushes never duplicate rows or double-decrement stock |
| Report | id, userId, encMeta, reportDate, fileKey, version, changeSeq, updatedAt, deletedAt | `encMeta` = encrypted JSON (`reportType`: `lab_report` \| `prescription` \| `scan` \| `other`, doctor, hospital, condition, notes) |
| HealthReading | id, userId, reportId (nullable), encData, measuredOn, version, changeSeq, updatedAt, deletedAt | Unified table for **vitals** (`reportId = null`: sugar, BP, weight, SpO₂), **lab markers** (manual or OCR from `lab_report`), and future **wearable aggregates** (`source: 'health_connect'`). `encData` = `{ metricKey, category: 'vital' \| 'lab', source: 'manual' \| 'ocr' \| 'health_connect', externalId?, value, unit, context?, notes? }` |
| Medicine | id, userId, encData, stockCount, version, changeSeq, updatedAt, deletedAt | `stockCount` kept separate from `encData` (delta mutations) so offline dose logs don't overwrite unrelated metadata edits |
| DoseLog | id, userId, medicineId, scheduledFor, status (`taken`/`skipped`), version, changeSeq, updatedAt | F15/F16 |
| Appointment | id, userId, encData, at, version, changeSeq, updatedAt, deletedAt | F11 |
| ShareLink | id, userId, encPayload, expiresAt, revokedAt, createdAt | F19 zero-knowledge share link; decryption key lives ONLY in URL fragment `#key=...` |

**Modeling rules for `HealthReading`:**
- **Blood pressure** is a paired object (`{ systolic, diastolic, pulse? }`), plotted as a dual-line / band chart—never a single scalar.
- **Blood sugar** requires a `context` (`fasting` \| `post_meal` \| `random`) so charts never mix incompatible readings on one line.
- **Units** are stored explicitly (`mg/dL`, `mmol/L`, `kg`, `lbs`, `mmHg`, `%`) and normalized before plotting or aggregating.
- **BMI** is computed client-side from stored height (encrypted in settings) + `weight` readings—never stored redundantly.
- **Wearable data (v1.2):** always aggregate locally (e.g., daily resting HR, min/max/avg, total steps, sleep duration) and deduplicate with `externalId`. Never stream raw per-minute readings into the sync outbox.

Rule of thumb: encrypt everything except what the server must sort, filter, or cursor on (IDs, timestamps, `version`, `changeSeq`, `status`).

**Phone (SQLite)** mirrors the synced tables, plus:

| Table | Purpose |
| --- | --- |
| `outbox` | Pending mutations: `clientMutationId`, table, recordId, operation, `baseVersion`, payload, createdAt, attempts |
| `sync_state` | `lastChangeSeq` (monotonic server cursor) |
| `settings` | theme, biometric lock on/off, encrypted height/unit prefs |

### 4.3 Encryption design

```text
password ──Argon2id/scrypt(kdfSalt, kdfParams)──► masterKey ──HKDF("auth")──► authKey ──► server stores hash
                                                            └─HKDF("wrap")──► wrapKey

recoveryCode (high-entropy random, shown once) ──HKDF("recovery-auth")──► recoveryAuthKey ──► server stores hash
                                               └─HKDF("recovery-wrap")──► recoveryWrapKey

dataKey (random 32 bytes, made once at signup)
   wrappedDataKey         = AES-GCM(wrapKey,         dataKey, nonce, AAD = userId|user|wrappedDataKey)
   recoveryWrappedDataKey = AES-GCM(recoveryWrapKey, dataKey, nonce, AAD = userId|user|recoveryWrappedDataKey)

every record / file = AES-GCM(dataKey, plaintext, random 12-byte nonce, AAD = userId|table|recordId)
```

- **Why AAD matters:** binding `userId|table|recordId` into AES-GCM's Associated Authenticated Data stops a malicious/compromised server from swapping ciphertext blobs between two records or two users without failing authentication.
- **Login on a new phone:** `/auth/prelogin` returns salt + params → derive keys → log in with `authKey` → download `wrappedDataKey` → unwrap with `wrapKey`.
- **Preventing email enumeration on `/auth/prelogin`:** for unknown emails, return a deterministic fake salt (HMAC of the email with a server secret) and default `kdfParams` so callers can't probe registered addresses.
- **Change password:** unwrap `dataKey` with the old password, re-wrap with the new `wrapKey`, upload `newAuthKey` + `newWrappedDataKey`, and revoke all existing refresh tokens. Zero records need re-encryption.
- **Verifiable recovery protocol:** user enters the recovery code → phone derives `recoveryAuthKey` (sent to server to verify against `recoveryAuthKeyHash`, rate-limited) and `recoveryWrapKey` (unwraps `recoveryWrappedDataKey` locally) → phone sets new `authKey` + `wrappedDataKey` and server revokes all refresh tokens. Without the recovery code, data is unrecoverable—make this unmistakable in the UI.
- **On the phone:** `dataKey` stays in `expo-secure-store` after login (optionally behind biometrics).
- **KDF cost & memory:** benchmark pure-JS Argon2id vs scrypt on a real mid-range Android phone (target ~0.5–1 s UX) and document exact parameters and timings in `docs/THREAT_MODEL.md`. Store `kdfParams` per user so costs can be raised over time.
- **Image memory limits:** resize/compress before encrypting and enforce a strict max file size (e.g., 5 MB) to prevent out-of-memory crashes on budget devices.
- **Doctor share link (F19):** encrypt selected report bundle/files with a fresh random `shareKey`, upload ciphertext + expiry, and place `#key=<base64url(shareKey)>` in the URL fragment. Browsers never transmit the fragment to the server, keeping the link zero-knowledge and revocable.
- **Threat model:** `docs/THREAT_MODEL.md` explicitly distinguishes what E2EE protects (DB leak, malicious storage admin) from what it does *not* hide (metadata: `reportDate`, `measuredOn`, record counts, access timestamps, IPs; compromised app binary or rooted device).

### 4.4 Sync design

1. Every local write updates SQLite **and** inserts an `outbox` row (fresh UUID `clientMutationId` + current `baseVersion`) in one transaction.
2. **Push:** send outbox rows in order to `POST /sync/push`. Inside a DB transaction, the server checks `SyncMutation` for `clientMutationId` (idempotent replay returns the prior result), verifies `baseVersion` (optimistic concurrency), assigns a new `version`, server `updatedAt`, and monotonic `changeSeq`, and returns the result (or a `409` conflict payload with the server row so the client can reconcile or fork a conflict copy instead of silently overwriting).
3. **Pull:** `GET /sync/pull?cursor=<lastChangeSeq>&limit=100` returns all changed/deleted rows strictly after `cursor`, ordered by `changeSeq ASC`. Paginate until empty, then persist the new `lastChangeSeq`. Avoids dropped rows from clock drift or same-millisecond commits.
4. **Files:** in dev upload ciphertext to `/files`; in prod request a presigned PUT URL (`/files/upload-url`), upload encrypted bytes straight to R2/S3, then push the `Report` referencing `fileKey`.
5. **Auth refresh lock:** the mobile API client serializes concurrent `401` responses behind a single in-flight `/auth/refresh` promise so parallel requests never invalidate each other's rotated refresh tokens.
6. **Online check:** `GET /health/ready` on our own backend + NetInfo connectivity listener.

### 4.5 API (`/api/v1`)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | /health/live | — | Process liveness |
| GET | /health/ready | — | DB connectivity readiness |
| POST | /auth/prelogin | — | email → `kdfSalt`, `kdfParams` (deterministic fake salt for unknown emails) |
| POST | /auth/register | — | email, name, `authKey`, `recoveryAuthKey`, `kdfSalt`, `kdfParams`, `wrappedDataKey`, `recoveryWrappedDataKey` |
| POST | /auth/login | — | email, `authKey` → access + refresh tokens, `wrappedDataKey` |
| POST | /auth/refresh | refresh | Rotate refresh token |
| POST | /auth/logout | access | Revoke refresh token |
| POST | /auth/change-password | access | new `authKey` + new `wrappedDataKey`; revokes old refresh tokens |
| POST | /auth/recover | — | email + `recoveryAuthKey` + new `authKey` + new `wrappedDataKey`; revokes old refresh tokens |
| POST | /sync/push | access | Idempotent batch (`clientMutationId`, `baseVersion`) → `version` / `changeSeq` or conflict |
| GET | /sync/pull?cursor=&limit= | access | Paginated changes strictly after `changeSeq` |
| POST | /files/upload-url | access | Request presigned PUT URL (prod R2) or dev upload token → `fileKey` |
| POST | /files | access | Upload encrypted file in dev (strict size/type check) → `fileKey` |
| GET | /files/:fileKey | access | Authenticated download or redirect to short-lived presigned GET URL |
| POST | /shares | access | Create zero-knowledge doctor share link (ciphertext + expiry) → `shareId` |
| GET | /shares/:shareId | — | Fetch encrypted share bundle if valid (key stays in `#key=` fragment) |
| DELETE | /shares/:shareId | access | Revoke share link |
| DELETE | /account | access | Delete account, files, and all associated data |

Auth routes (including `/prelogin` and `/recover`) are rate limited (e.g., 5 attempts per 15 min per IP + email). Every body is validated with zod.

---

## 5. Project structure

```text
MT/
├── .github/workflows/ci.yml       Lint + type-check + tests (real Postgres service)
├── .gitignore
├── README.md
├── docs/
│   ├── PROJECT_GUIDE.md
│   ├── THREAT_MODEL.md            E2EE guarantees, leaked metadata, KDF params/timings
│   └── adr/                       Short Architecture Decision Records
│
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   ├── docker-compose.yml         Postgres for local dev
│   ├── .env.example
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   ├── src/
│   │   ├── index.ts               Start server
│   │   ├── app.ts                 Build Express app (importable by tests)
│   │   ├── config/env.ts          Validate env vars with zod at startup
│   │   ├── lib/                   prisma client, logger, tokens, storage (disk / R2)
│   │   ├── jobs/                  Cleanup expired tokens, orphan files, aged tombstones
│   │   ├── middleware/            auth, requestId, validate(schema), rateLimit, errorHandler
│   │   └── modules/
│   │       ├── auth/              routes, controller, service, schemas
│   │       ├── sync/
│   │       ├── files/
│   │       ├── shares/            Zero-knowledge doctor share links
│   │       └── account/
│   └── tests/                     Supertest API + sync conflict/idempotency tests
│
└── mobile/
    ├── package.json
    ├── app.json                   Expo config
    ├── tsconfig.json
    ├── .env.example               EXPO_PUBLIC_API_URL=
    ├── app/                       expo-router screens
    │   ├── _layout.tsx            Providers, auth gate
    │   ├── (auth)/                login.tsx, register.tsx, recover.tsx
    │   └── (app)/
    │       ├── _layout.tsx        Tab bar
    │       ├── index.tsx          Dashboard (today's doses, key trend cards, quick actions)
    │       ├── reports/           index.tsx, new.tsx, [id].tsx, share.tsx
    │       ├── metrics/           index.tsx (trend charts), new.tsx (quick log), [metricKey].tsx
    │       ├── medicines/         index.tsx, new.tsx, [id].tsx
    │       ├── appointments/      index.tsx, new.tsx
    │       └── settings.tsx       Theme, biometrics, height/units, backup, change password, logout
    ├── src/
    │   ├── crypto/                kdf.ts, aead.ts (with AAD), keys.ts, share.ts (+ tests)
    │   ├── db/                    schema.ts (Drizzle), client.ts, migrations/
    │   ├── sync/                  outbox.ts, push.ts, pull.ts, engine.ts (+ tests)
    │   ├── api/                   client.ts (fetch + serialized refresh lock), endpoints.ts
    │   ├── features/              reports/, metrics/, ocr/ (lab parser + fixtures), wearables/ (v1.2), medicines/, appointments/
    │   ├── notifications/         schedule.ts, handlers.ts
    │   ├── store/                 session.ts, settings.ts (Zustand)
    │   ├── components/            Shared UI (Button, Input, Card, EmptyState, ChartCard)
    │   └── theme/                 colors.ts, spacing.ts
    └── __tests__/
```

Keep screens thin: screens call hooks in `src/features/`, which coordinate `db/`, `crypto/`, and `sync/`.

---

## 6. Build roadmap

Complete each phase's **Done when** check before starting the next. Commit at the end of every task.

### Phase 0 — Setup (1–2 days)
- [ ] Scaffold `server/` and `mobile/` inside this repo (`.gitignore` already covers Node, Expo, and `.env`)
- [ ] `server/`: TypeScript + Express 5 + `GET /health/live` & `/health/ready`; Postgres via Docker Compose; Prisma connected
- [ ] `mobile/`: `npx create-expo-app@latest mobile` (latest stable Expo SDK, TypeScript template); runs in Expo Go
- [ ] `EXPO_PUBLIC_API_URL` configured; app displays status from `/health/ready`
- [ ] ESLint + Prettier in both packages

**Done when:** your phone displays "Server OK" from the live local backend.

### Phase 1 — Crypto core (2–3 days)
- [ ] `crypto/kdf.ts`: Argon2id (or scrypt fallback) → `masterKey`; HKDF → `authKey`, `wrapKey`; benchmark on a real phone
- [ ] `crypto/aead.ts`: AES-256-GCM encrypt/decrypt for strings and bytes **with mandatory AAD** (`userId|table|recordId`)
- [ ] `crypto/keys.ts`: random `dataKey`, wrap/unwrap with AAD, recovery code + `recoveryAuthKey` + `recoveryWrapKey`
- [ ] Jest tests: round-trips, wrong key fails, tampered ciphertext fails, **swapped AAD fails**, password re-wrap keeps data readable, recovery works

**Done when:** all crypto tests pass and key derivation takes ~0.5–1 s on a real phone.

### Phase 2 — Auth (3–4 days)
- [ ] Server: `User` + `RefreshToken` models; `prelogin` (fake-salt fallback), `register`, `login`, `refresh`, `logout`, `change-password`, `recover`; zod validation; rate limiting; Supertest tests
- [ ] Mobile: register (shows recovery code once), login, recover, logout screens with `react-hook-form` + `zod`
- [ ] Zustand session store + tokens/`dataKey` in `expo-secure-store`; auth gate in `app/_layout.tsx`
- [ ] API client with **serialized refresh lock** for concurrent `401` responses

**Done when:** registration, persistence across restarts, recovery code reset, and concurrent token refreshes after expiry all pass.

### Phase 3 — Reports & health metrics, offline (5–6 days)
- [ ] SQLite + Drizzle schema for `Report` (`reportType` inside `encMeta`) and unified `HealthReading` (with `source` field); migrations
- [ ] Add report: camera/gallery → pick type (`lab_report`, `prescription`, `scan`, `other`) → resize → encrypt (size cap) → save to document dir → delete temp original
- [ ] Gallery with thumbnails, sort, filter by type/doctor/hospital/condition, search, zoom viewer, edit, soft delete
- [ ] **Health metrics & trend graphs (manual entry):** Sugar (`fasting`/`post_meal`/`random`), BP (paired `systolic`/`diastolic` + pulse), Weight (+ client-computed BMI), SpO₂, and lab markers; `1M/3M/6M/1Y/All` charts, shaded reference bands, deltas, non-medical-advice disclaimer
- [ ] Component & validation tests

**Done when:** reports, vitals, and trend graphs work cleanly in airplane mode and survive restarts.

### Phase 4 — Sync (5–6 days)
- [ ] Server: `Report`, `HealthReading`, `SyncMutation` models; `POST /sync/push` (`clientMutationId` + `baseVersion` + `changeSeq`), `GET /sync/pull?cursor=`, `/files` (+ presigned PUT/GET R2 abstraction)
- [ ] Mobile: `outbox`, push, paginated pull by `lastChangeSeq`, sync engine on app start + reconnect + pull-to-refresh
- [ ] Visible sync status indicator (`synced` / `pending` / `conflict` / `error`)
- [ ] Tests: offline create → sync, duplicate push retry, stale `baseVersion` conflict, same-ms cursor pull, offline delete sync

**Done when:** offline edits/reports on device A sync cleanly to device B (or after reinstall), and retries never duplicate rows.

### Phase 5 — Medicines and appointments (4–5 days)
- [ ] Medicines: multiple daily times, local notifications, snooze action
- [ ] Dose log (F15): `Taken` / `Skipped` from notification or dashboard checklist
- [ ] Stock + refill alert (F17, decoupled `stockCount`) and adherence stats (F16)
- [ ] Appointments: list, add to phone calendar, reminder notifications
- [ ] Synced through the same outbox/cursor engine

**Done when:** reminders fire while the app is closed, and tapping `Taken` logs the dose and decrements stock without clobbering concurrent medicine edits.

### Phase 6 — Export, backup, share link & settings (v1.0 milestone, 3–4 days)
- [ ] Filtered PDF export with images (`expo-print`)
- [ ] Encrypted backup export/import (raw ciphertext) with round-trip test
- [ ] **Doctor share link (F19):** encrypt selected reports with random `shareKey` stored only in `#key=...`; time-limited & revocable
- [ ] Settings: theme (remembered), height/unit prefs (BMI), biometric lock (F18), change password, delete account

**Done when (v1.0 shippable):** export → reinstall → import restores everything, password change preserves readability, and doctor share links decrypt in-browser without exposing the key to the server.

### Phase 7 — Lab-report-only OCR (v1.1, 1–2 weeks)
- [ ] EAS development build
- [ ] **OCR strictly for printed `lab_report` items** (never handwritten doctor sheets/prescriptions): on-device ML Kit → parser targeting top 8–10 biomarkers + unit variants → mandatory **Review & Edit** screen saving `HealthReading` rows linked via `reportId` (`source: 'ocr'`)
- [ ] Benchmark parser on 10–15 anonymized sample report fixtures in Jest (record exact precision/recall)

**Done when:** scanning a printed lab report pre-fills biomarker rows for confirmation and adds clickable points to the trend charts.

### Phase 7b (Optional) — Smartwatch sync via Health Connect (v1.2)
- [ ] Android Health Connect read permissions for resting HR, SpO₂, steps, sleep, weight (plus BP/glucose if available)
- [ ] Local daily aggregation + `externalId` deduplication into `HealthReading` (`source: 'health_connect'`) on app open / pull-to-refresh
- [ ] Verify using Android Health Connect Toolbox

### Phase 8 — Ship it (2–3 days)
- [ ] GitHub Actions CI (lint, type-check, unit tests, Supertest against real Postgres service container)
- [ ] Cleanup cron job (expired refresh tokens, orphan R2 files, aged tombstones) + request IDs + structured `pino` logs
- [ ] Deploy backend (Render/Railway + Neon + Cloudflare R2); Swagger docs live
- [ ] EAS Build APK attached to a GitHub Release
- [ ] Finish `docs/THREAT_MODEL.md`, `docs/adr/`, and README (architecture diagram, security design, screenshots, 60-second demo GIF, measured metrics)

**Done when:** anyone can install the APK from the README and verify every feature against the deployed API.

---

## 7. Learning resources and key design questions

### 7.1 Official docs & references

| Topic | Resource |
| --- | --- |
| TypeScript | typescriptlang.org/docs/handbook |
| React | react.dev/learn |
| React Native | reactnative.dev/docs/getting-started |
| Expo | docs.expo.dev (router, sqlite, notifications, EAS) |
| TanStack Query | tanstack.com/query/latest/docs |
| Drizzle + Expo SQLite | orm.drizzle.team (Expo SQLite guide) |
| Express 5 | expressjs.com |
| Prisma | prisma.io/docs |
| zod | zod.dev |
| Password storage | OWASP Password Storage Cheat Sheet |
| JWT / sessions | OWASP JSON Web Token Cheat Sheet |
| Crypto primitives | `github.com/paulmillr/noble-ciphers` and `noble-hashes` |
| Offline-first | "Local-first software" essay (Ink & Switch) |
| Android Health Connect | developer.android.com/health-and-fitness/guides/health-connect |

### 7.2 Questions you should be able to answer

**Security**
1. Why derive an `authKey` instead of sending the password, and what does the server store?
2. Why wrap a random `dataKey` instead of encrypting records directly with the password-derived key?
3. What does AES-GCM provide over CBC, why must nonces never repeat, and what attack does binding AAD (`userId|table|recordId`) prevent?
4. Why Argon2id/scrypt over SHA-256? How did you choose and benchmark KDF cost parameters on real Android hardware?
5. How does `/auth/recover` verify possession of the recovery code without exposing `recoveryKey`?
6. How does `/auth/prelogin` prevent email enumeration?
7. Why rotate refresh tokens, store only hashes, and serialize concurrent `401` refresh calls?
8. How do zero-knowledge doctor share links keep decryption keys out of server logs?
9. What metadata does this E2EE design *still* leak?

**Architecture & Data**
10. Trace what happens when a record is created offline, retried on a flaky connection, and synced to a second device.
11. Why a server-assigned monotonic `changeSeq` cursor instead of `?since=<updatedAt>`? Why `clientMutationId` and `baseVersion` instead of client-clock LWW?
12. Why client-generated UUIDs and soft deletes (`deletedAt`) with a cleanup cron?
13. Why model vitals, lab markers, and wearable aggregates in one unified `HealthReading` table? Why must BP be paired and sugar carry a `context`?
14. Why restrict OCR strictly to printed lab reports with a review screen instead of running it on handwritten prescriptions?
15. How do you prevent smartwatch data from flooding SQLite/Postgres or duplicating records?
16. Which features run in Expo Go vs. requiring an EAS development build?

**Backend**
17. How does rate limiting protect `/auth/login`, `/auth/prelogin`, and `/auth/recover`?
18. Why validate with `zod` on the server when the client already validates?
19. How do presigned R2/S3 URLs keep files private and keep large blobs out of Node memory?
20. Which indexes speed up `GET /sync/pull?cursor=` and cleanup jobs?
