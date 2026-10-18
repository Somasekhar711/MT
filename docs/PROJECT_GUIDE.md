# MediTrack — Project Guide

MediTrack is a personal health app: it stores scanned medical reports, reminds you to take medicines, and tracks doctor appointments, with every record encrypted on the phone before it is saved or synced.

This guide documents the original Semester 4 version (Flutter + Node.js) and specifies a from-scratch rebuild in **React Native (Expo) + a new TypeScript backend**. Parts 1–3 describe what exists and what went wrong. Parts 4–8 are the spec and build plan for the new version.

| Part | Contents |
| --- | --- |
| 1 | [Original project: structure and architecture](#1-original-project-structure-and-architecture) |
| 2 | [Original features](#2-original-features) |
| 3 | [Original design and lessons learned](#3-original-design-and-lessons-learned) |
| 4 | [New version: stack](#4-new-version-stack) |
| 5 | [New version: features](#5-new-version-features) |
| 6 | [New version: design](#6-new-version-design) |
| 7 | [New version: project structure](#7-new-version-project-structure) |
| 8 | [Build roadmap](#8-build-roadmap) |
| 9 | [Learning resources and interview prep](#9-learning-resources-and-interview-prep) |

---

## 1. Original project: structure and architecture

### 1.1 Folder structure

```text
MAD/
├── backend/                         Node.js + Express + PostgreSQL server
│   ├── server.js                    Entry point: middleware, DB sync, routes, listen on :5000
│   ├── .env.example                 Required environment variables
│   └── src/
│       ├── config/database.js       Sequelize connection + pool (max 10)
│       ├── models/
│       │   ├── index.js             User 1—N Report association (cascade delete)
│       │   ├── user.js              User table
│       │   └── report.js            Report table + indexes
│       ├── controllers/
│       │   ├── authController.js    register, login, getSecurityQuestion, resetPassword
│       │   └── reportController.js  getReports, addReport, updateReport, deleteReport
│       ├── routes/
│       │   ├── authRoutes.js        /register /login /get-security-question /reset-password
│       │   └── reportRoutes.js      /reports/:userId /add-report /reports/:id
│       ├── middleware/
│       │   ├── auth.js              Verifies "Bearer <JWT>", sets req.user.id
│       │   ├── upload.js            Multer disk storage → uploads/, 5 MB limit
│       │   └── errorHandler.js      Central error responses
│       └── scripts/
│           ├── testPostgresConnection.js   npm run test:db
│           └── testE2EEPipeline.js         npm run test:e2ee
│
└── md_nt/                           Flutter app (Android only)
    ├── lib/
    │   ├── main.dart                Startup: restore session, pick Login or Dashboard
    │   ├── config.dart              Backend IP address (edited by hand)
    │   ├── forgot_password_page.dart
    │   ├── authentication/
    │   │   ├── login_page.dart
    │   │   └── register_page.dart
    │   ├── home/
    │   │   ├── dashboard.dart           Home screen + side drawer (theme, backup, logout)
    │   │   ├── add_report_page.dart     Camera capture + report details form
    │   │   ├── report_gallery_page.dart List, sort, filter, view, edit, delete, PDF export
    │   │   ├── medicine_reminder.dart   Medicines with multiple daily times
    │   │   ├── appointment_reminder.dart
    │   │   └── medical_home_page.dart
    │   ├── services/
    │   │   ├── crypto_service.dart          PBKDF2 key derivation, AES-256-CBC
    │   │   ├── secure_storage_service.dart  Session + key in Android Keystore
    │   │   ├── offline_data_service.dart    Local users + reports (SharedPreferences)
    │   │   ├── api_service.dart             HTTP calls to the backend
    │   │   ├── data_repository.dart         Chooses online vs offline
    │   │   ├── backup_service.dart          Encrypted backup export/import
    │   │   └── notification_service.dart    MethodChannel → native alarms
    │   └── theme/app_colors.dart
    ├── android/app/src/main/kotlin/com/example/md_nt/
    │   ├── MainActivity.kt          MethodChannel "md_nt/alarm" handler
    │   ├── AlarmScheduler.kt        AlarmManager.setAlarmClock (exact alarms)
    │   ├── AlarmReceiver.kt         Fires when an alarm is due
    │   ├── AlarmRingService.kt      Foreground service: ringtone, notification, snooze
    │   ├── AlarmAlertActivity.kt    Full-screen alert over the lock screen
    │   ├── AlarmBootReceiver.kt     Re-schedules alarms after reboot
    │   ├── AlarmTimeUtils.kt
    │   └── MedicineReminderStore.kt Native copy of reminders for rescheduling
    └── test/
        ├── crypto_service_test.dart 7 crypto round-trip tests
        └── widget_test.dart         App builds
```

### 1.2 How the parts connect

```text
┌──────────────────────── Phone ────────────────────────┐        ┌────────── PC ──────────┐
│                                                        │        │                        │
│  Flutter UI ──► DataRepository ──┬──► OfflineDataService│        │  Express :5000         │
│                                  │     (SharedPrefs +   │  HTTP  │   ├─ /api/auth/*       │
│                                  │      .enc files)     │ ─────► │   ├─ auth middleware   │
│                                  └──► ApiService ───────┼────────┤   ├─ multer uploads/   │
│                                                        │        │   └─ Sequelize ──► PostgreSQL
│  CryptoService (encrypts before anything is stored)     │        │                        │
│  SecureStorage (session + key, Android Keystore)        │        └────────────────────────┘
│                                                        │
│  NotificationService ──MethodChannel──► Kotlin alarms   │
│     AlarmManager → Receiver → RingService → AlertActivity
└────────────────────────────────────────────────────────┘
```

The phone and PC must be on the same Wi-Fi, and `config.dart` must hold the PC's current IP.

---

## 2. Original features

| Area | Feature | How it works | Stored in |
| --- | --- | --- | --- |
| Account | Register | Name, email, password, security question + answer. Server first, local account as fallback | Server + SharedPreferences |
| Account | Login | Online login, else offline login against the local account. Derives the encryption key from the password | Secure storage |
| Account | Forgot password | Fetch security question by email, answer it, set a new password | Server + SharedPreferences |
| Account | Stay logged in / logout | Opens on dashboard if session + key exist; logout clears secure storage | Secure storage |
| App | Light / dark mode | Toggle in the drawer; not remembered after restart | Memory |
| Reports | Add report | Camera photo (70% quality, max 1200 px) + doctor, hospital, condition, date | Encrypted `.enc` file + SharedPreferences |
| Reports | Gallery | List with thumbnails, decrypted on the fly | — |
| Reports | Sort | Recent, oldest, doctor A–Z, hospital A–Z | — |
| Reports | Filter | By doctor, condition or hospital | — |
| Reports | View / edit / delete | Full-size view, edit details, delete with confirmation | — |
| Reports | Export to PDF | Choose doctor/condition/hospital + value → A4 PDF, one report per page with image → share sheet | Temp file |
| Reports | Encrypted backup | Export all reports + images as one encrypted file; import on any device with the same account | User's chosen location |
| Medicines | Reminders | Medicine with several daily times; edit; delete with confirmation | SharedPreferences |
| Medicines | Native alarm | Exact alarm that rings, shows a full-screen alert on the lock screen, survives reboot | Android AlarmManager |
| Medicines | Snooze | 5 / 10 / 15 min from the alarm screen; 10 min from the app | AlarmManager |
| Appointments | List | Doctor/clinic + date + time; delete | SharedPreferences |
| Appointments | Add to calendar | Opens the phone calendar with the event pre-filled | Phone calendar |

Old commit messages mention a daily medicine checklist, stock tracking and a nutrition tracker. None of these exist in the code, so they are listed as new features in Part 5.

### 2.1 Original data model

**Server (PostgreSQL)**

| Table | Column | Type | Notes |
| --- | --- | --- | --- |
| Users | id | integer | Primary key |
| Users | name, email | string | email unique |
| Users | password | string | bcrypt of the client-derived auth key |
| Users | securityQuestion | string | Plaintext |
| Users | securityAnswer | string | bcrypt of a client-side hash |
| Reports | id | integer | Primary key |
| Reports | doctorName, hospitalName, disease | string | Ciphertext from the phone |
| Reports | reportDate | date | Plaintext so the server can sort |
| Reports | imageUrl | string | Path under `uploads/` |
| Reports | userId | integer | FK, indexed |

**Phone**

| Location | Holds |
| --- | --- |
| Secure storage `session_*` | user id, name, email, AES key |
| SharedPreferences `offline_users` | Local accounts (hashes) |
| SharedPreferences `offline_reports_<userId>` | Reports, fields encrypted |
| SharedPreferences `medicine_reminders_v3` | Medicines + times |
| SharedPreferences `appointments_v1` | Appointments |
| App files `*.enc` | Encrypted images |

### 2.2 Original API (`http://<PC-IP>:5000/api/auth`)

| Method | Path | Auth | Body | Returns |
| --- | --- | --- | --- | --- |
| POST | /register | — | name, email, password, securityQuestion, securityAnswer | 201 + user |
| POST | /login | — | email, password | JWT (1 h) + user |
| POST | /get-security-question | — | email | question |
| POST | /reset-password | — | email, answer, newPassword | 200 |
| GET | /reports/:userId | JWT | — | reports |
| POST | /add-report | JWT | multipart fields + `reportImage` | 201 + report |
| PUT | /reports/:id | JWT | fields | report |
| DELETE | /reports/:id | JWT | — | 200 |
| GET | /uploads/:file | none | — | encrypted file |

---

## 3. Original design and lessons learned

### 3.1 Encryption design (as built)

1. **Encryption key** = PBKDF2-SHA256(password, salt = email, 1,000 iterations) → 32 bytes. Never leaves the phone.
2. **Auth key** = the same PBKDF2 with salt `email:auth_only`. Sent to the server instead of the password; the server bcrypts it.
3. **Data** = AES-256-CBC with a random 16-byte IV, stored as Base64(IV + ciphertext). Applied to doctor, hospital, condition and image bytes.
4. **Session** = user info + encryption key in `flutter_secure_storage` (Android Keystore).

The idea is right: the server stores only ciphertext ("zero-knowledge"). The execution had the problems below.

### 3.2 What went wrong — do not repeat these

| # | Problem | Why it matters | Fix in the new version |
| --- | --- | --- | --- |
| 1 | `.env` (DB password, JWT secret) and `node_modules` committed to a public repo | Anyone could read the secrets | `.gitignore` from the first commit; `.env.example` only (fixed in commit `90c4e37`, secrets rotated) |
| 2 | App stored the string `'server-token'` instead of the real JWT | Every protected request got 401; sync never worked, silently | Store the real token; show sync errors in the UI; test the API from the app on day one |
| 3 | Key derived directly from the password | Password reset made all old data undecryptable | Random data key wrapped by a password key (Part 6.2) |
| 4 | 1,000 PBKDF2 iterations, email as salt | Fast to brute-force | Argon2id or PBKDF2 ≥ 600k / scrypt, random per-user salt |
| 5 | AES-CBC without a MAC | Tampered data isn't detected | AES-256-GCM (authenticated) |
| 6 | Original photo left unencrypted in the image cache; `.enc` stored in a cache dir | Encryption bypassed; OS may delete the cache | Write only to the app's document dir; delete the original after encrypting |
| 7 | Local IDs (timestamps) ≠ server IDs (integers) | Edit/delete hit the wrong record | Client-generated UUIDs everywhere |
| 8 | Offline-created reports never uploaded | Data diverges between phone and server | Outbox table + sync engine (Part 6.3) |
| 9 | Backup exported decrypted fields; import saved plaintext | Backup silently disabled encryption | Export raw ciphertext; test import/export round-trip |
| 10 | `isOnline()` pinged google.com | Says "online" when the backend is down | Ping your own `/health` endpoint |
| 11 | No rate limiting; security questions | Answers are guessable by brute force | Rate limit auth routes; replace questions with a recovery code |
| 12 | No input validation; multer accepts any file type | Bad data and junk uploads | zod schemas on every route; file size + type checks |
| 13 | `/uploads` publicly served | Anyone with a filename can download | Serve files through an authenticated route or signed URLs |
| 14 | JWT 1 h, no refresh; logout left the token | Users silently lose sync after an hour | Short access token + refresh token; clear everything on logout |
| 15 | Hardcoded PC IP in the app | Breaks whenever the network changes | `EXPO_PUBLIC_API_URL` env var; deploy the backend |
| 16 | Data in SharedPreferences as JSON strings | No queries, whole list rewritten on every change | SQLite |
| 17 | Almost no tests | Bugs like #2 and #9 went unnoticed | Unit tests for crypto/sync, API tests, CI |
| 18 | "Key Concepts for Interviews" comments in code | Looks like generated, show-off code to a reviewer | Normal comments; explanations live in docs |

---

## 4. New version: stack

### 4.1 Mobile app

| Concern | Choice | Why |
| --- | --- | --- |
| Framework | **Expo SDK 58** + React Native | Run on your phone via Expo Go with no Android Studio; cloud builds (EAS) when native code is needed |
| Language | TypeScript (strict) | Catches bugs at compile time; expected in most RN jobs |
| Navigation | expo-router | File-based routes, like Next.js |
| Server data | TanStack Query | Caching, retries, loading/error states |
| App state | Zustand | Small, simple global store (session, settings) |
| Local database | expo-sqlite + Drizzle ORM | Real queries, migrations, typed tables |
| Secrets | expo-secure-store | Android Keystore / iOS Keychain |
| Crypto | @noble/ciphers (AES-GCM), @noble/hashes (Argon2id / scrypt / PBKDF2, HKDF), expo-crypto (random bytes) | Audited, pure JS, works in Expo Go |
| Camera / images | expo-image-picker, expo-image-manipulator | Capture + resize before encrypting |
| Files | expo-file-system | Encrypted files in the app's document dir |
| Notifications | expo-notifications | Scheduled local reminders |
| PDF | expo-print + expo-sharing | HTML → PDF → share sheet |
| File import | expo-document-picker | Backup restore |
| Forms | react-hook-form + zod | Validation shared in style with the backend |
| Biometrics | expo-local-authentication | Fingerprint app lock |
| OCR (later) | ML Kit text recognition (needs a dev build) | On-device, private |
| Tests | Jest + React Native Testing Library | Unit + component tests |

**Expo Go limits:** exact alarm-clock behaviour (full-screen over the lock screen) and ML Kit need native code. They come in Phase 7 with a development build from EAS (cloud, free tier). Everything before that runs in Expo Go.

### 4.2 Backend

| Concern | Choice | Why |
| --- | --- | --- |
| Runtime | Node.js LTS + TypeScript | Same language as the app |
| Framework | Express 5 | You know it; huge ecosystem |
| Database | PostgreSQL | Relational, free hosting (Neon) |
| ORM | Prisma | Typed queries, migrations, Studio GUI |
| Validation | zod | One schema validates and types each request |
| Auth | JWT access (15 min) + refresh token (30 days, stored hashed, rotated) | Secure and doesn't log users out hourly |
| Password hashing | argon2 (or bcrypt) of the client auth key | Industry standard |
| Security | helmet, cors (allowlist), express-rate-limit | Headers, origin control, brute-force protection |
| Files | Local disk in dev → S3-compatible storage (Cloudflare R2) in prod, signed URLs | Files aren't public; scales |
| Logging | pino | Structured, fast |
| Tests | Vitest or Jest + Supertest, test database | Real HTTP tests |
| Local dev | Docker Compose for Postgres | One command to start the DB |
| Docs | OpenAPI (e.g. zod-to-openapi) + Swagger UI | Interviewers can try your API |
| Deploy | Render or Railway + Neon Postgres | Free tier, public URL |

---

## 5. New version: features

Priority: **P0** = needed for parity with the old app, **P1** = what makes it stand out, **P2** = extras if time allows.

### 5.1 Parity (rebuild of existing features, done right)

| # | Feature | Priority | Notes |
| --- | --- | --- | --- |
| F1 | Register / login / logout | P0 | Real JWT + refresh token; clear all local data on logout |
| F2 | Account recovery | P0 | Recovery code shown once at signup (replaces security questions) |
| F3 | Change password | P0 | Re-wraps the data key, so no data is lost |
| F4 | Add report (camera or gallery) | P0 | Gallery picking is new; multi-page reports optional |
| F5 | Report list, sort, filter, search | P0 | Search by text is new |
| F6 | View / edit / delete report | P0 | Pinch-to-zoom image viewer |
| F7 | Export reports to PDF | P0 | Same filter-based export |
| F8 | Encrypted backup export/import | P0 | Round-trip tested |
| F9 | Medicine reminders, multiple times/day | P0 | expo-notifications daily triggers |
| F10 | Snooze | P0 | Notification action buttons |
| F11 | Appointments + add to calendar | P0 | Plus an in-app reminder 1 day / 1 hour before |
| F12 | Light / dark theme | P0 | Follows system, remembered |
| F13 | Offline-first with sync | P0 | Works fully offline; syncs when the backend is reachable |

### 5.2 New features

| # | Feature | Priority | Why it matters for placements |
| --- | --- | --- | --- |
| N1 | **OCR on reports**: extract doctor, date and test values from the photo | P1 | The headline feature: turns a photo gallery into structured data, on-device for privacy |
| N2 | **Lab value trends**: chart HbA1c, glucose, cholesterol, etc. over time | P1 | Shows data modelling + charts; clear user value |
| N3 | **Medicine log**: tap "Taken" / "Skipped" on each dose; daily checklist | P1 | Implements the checklist the old commits mention |
| N4 | **Adherence stats**: % doses taken per week, streaks | P1 | Built on N3; nice dashboard |
| N5 | **Stock tracking + refill alert**: pills left, alert at N days remaining | P1 | Implements the old "stock tracking" idea |
| N6 | **Biometric app lock** | P1 | Small effort, strong privacy story |
| N7 | **Share with doctor**: time-limited link to selected reports, decrypted only with a key in the link | P2 | Advanced E2EE design question you can talk about |
| N8 | Family profiles (parent, child) under one account | P2 | Data modelling (one user, many profiles) |
| N9 | Tags on reports (blood test, X-ray, prescription) | P2 | Better filtering |
| N10 | Multi-language (English + Hindi/Telugu) | P2 | i18n experience |
| N11 | Exact alarm-clock reminders (full-screen, survives reboot) | P2 | Native module via Expo config plugin; ports your Kotlin work |
| N12 | Crash reporting (Sentry) | P2 | Production mindset |

### 5.3 Engineering features (also resume material)

- GitHub Actions CI: lint, type-check, tests for app and backend on every push.
- EAS Build: downloadable APK from every release tag.
- Backend deployed with a public URL and Swagger docs.
- README with architecture diagram, screenshots, demo GIF, and a "Security design" section.

---

## 6. New version: design

### 6.1 Data model

All IDs are **UUIDs generated on the phone**, so a record has the same ID locally and on the server. Every synced table has `updatedAt` and `deletedAt` (soft delete, so deletions sync).

**Server (Prisma)**

| Table | Columns | Notes |
| --- | --- | --- |
| User | id, email (unique), name, authKeyHash, kdfSalt, kdfParams, wrappedDataKey, recoveryWrappedDataKey, createdAt | Server never sees the password or data key |
| RefreshToken | id, userId, tokenHash, expiresAt, revokedAt | Rotated on every refresh |
| Report | id, userId, encMeta, reportDate, fileKey, updatedAt, deletedAt | `encMeta` = one encrypted JSON blob (doctor, hospital, condition, tags, OCR text) |
| LabValue | id, userId, reportId, encData, measuredOn, updatedAt, deletedAt | One test result (N2) |
| Medicine | id, userId, encData, updatedAt, deletedAt | name, dose, times, stock |
| DoseLog | id, userId, medicineId, scheduledFor, status (taken/skipped), updatedAt | N3/N4 |
| Appointment | id, userId, encData, at, updatedAt, deletedAt | |

Rule of thumb: encrypt everything except what the server must sort or filter on (dates, IDs, status).

**Phone (SQLite)** mirrors the server tables, plus:

| Table | Purpose |
| --- | --- |
| outbox | Pending changes: id, table, recordId, operation, createdAt, attempts |
| sync_state | lastPulledAt per table |
| settings | theme, biometric lock on/off |

### 6.2 Encryption design

```text
password ──Argon2id(salt)──► masterKey ──HKDF("auth")──► authKey ──► sent to server, server hashes it
                                    └────HKDF("wrap")──► wrapKey
dataKey (random 32 bytes, made once at signup)
   wrappedDataKey         = AES-GCM(wrapKey,     dataKey)  ──► stored on server + phone
   recoveryWrappedDataKey = AES-GCM(recoveryKey, dataKey)  ──► stored on server
every record / file       = AES-GCM(dataKey, data, random 12-byte nonce)
```

- **Login on a new phone:** fetch salt → derive keys → log in with authKey → download wrappedDataKey → unwrap with wrapKey.
- **Change password:** unwrap dataKey with the old password, wrap it with the new one, upload. No data is re-encrypted.
- **Forgot password:** the user enters the **recovery code** (shown once at signup) → unwraps recoveryWrappedDataKey → sets a new password. Without the code, the data cannot be recovered. That is the price of zero-knowledge; say so in the UI.
- **On the phone:** the dataKey is kept in expo-secure-store after login, so the app opens without the password (optionally behind biometrics).
- **KDF cost:** pure-JS Argon2id/scrypt is slow on phones. Measure on a real device and tune so derivation takes about 0.5–1 s; store the parameters (`kdfParams`) per user so you can raise them later.

### 6.3 Sync design

1. Every local write goes to SQLite **and** adds a row to `outbox`, in one transaction.
2. **Push:** when online, send outbox rows in order to `POST /sync/push`. Delete each row once the server accepts it. On failure, retry with backoff.
3. **Pull:** `GET /sync/pull?since=<lastPulledAt>` returns everything changed since then, deletions included. Apply it locally and save the new `lastPulledAt`.
4. **Conflicts:** last write wins, by `updatedAt`. Simple and explainable; mention it as a trade-off.
5. **Files:** upload encrypted files first, then push the record that references them.
6. **Online check:** `GET /health` on your own backend, plus NetInfo for connectivity changes.

### 6.4 New API (`/api/v1`)

| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| GET | /health | — | Liveness + DB check |
| POST | /auth/prelogin | — | email → kdfSalt, kdfParams |
| POST | /auth/register | — | email, name, authKey, kdfSalt, kdfParams, wrappedDataKey, recoveryWrappedDataKey |
| POST | /auth/login | — | email, authKey → access + refresh tokens, wrappedDataKey |
| POST | /auth/refresh | refresh | Rotate tokens |
| POST | /auth/logout | access | Revoke refresh token |
| POST | /auth/change-password | access | new authKey + new wrappedDataKey |
| POST | /auth/recover | — | email + proof from recovery key → reset authKey + wrappedDataKey |
| POST | /sync/push | access | Batch of changes |
| GET | /sync/pull?since= | access | Changes since a time |
| POST | /files | access | Upload encrypted file → fileKey |
| GET | /files/:fileKey | access | Download (or redirect to a signed URL) |
| DELETE | /account | access | Delete the account and all its data |

Auth routes are rate limited (for example 5 attempts per 15 min per IP + email). Every body is validated with zod.

---

## 7. New version: project structure

```text
meditrack/                         (new repo, or new folders in this repo)
├── .github/workflows/ci.yml       Lint + type-check + tests for both apps
├── README.md
├── docs/
│   └── architecture.md            Diagrams from Part 6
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
│   │   ├── app.ts                 Build the Express app (importable by tests)
│   │   ├── config/env.ts          Validate env vars with zod at startup
│   │   ├── lib/                   prisma client, logger, tokens
│   │   ├── middleware/            auth, validate(schema), rateLimit, errorHandler
│   │   └── modules/
│   │       ├── auth/              auth.routes.ts, auth.controller.ts, auth.service.ts, auth.schemas.ts
│   │       ├── sync/
│   │       ├── files/
│   │       └── account/
│   └── tests/                     Supertest API tests against a test DB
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
    │       ├── index.tsx          Dashboard
    │       ├── reports/           index.tsx, new.tsx, [id].tsx
    │       ├── medicines/         index.tsx, new.tsx, [id].tsx
    │       ├── appointments/      index.tsx, new.tsx
    │       └── settings.tsx       Theme, biometrics, backup, change password, logout
    ├── src/
    │   ├── crypto/                kdf.ts, aead.ts, keys.ts (+ tests)
    │   ├── db/                    schema.ts (Drizzle), client.ts, migrations/
    │   ├── sync/                  outbox.ts, push.ts, pull.ts, engine.ts (+ tests)
    │   ├── api/                   client.ts (fetch + token refresh), endpoints.ts
    │   ├── features/              reports/, medicines/, appointments/ — hooks + business logic
    │   ├── notifications/         schedule.ts, handlers.ts
    │   ├── store/                 session.ts, settings.ts (Zustand)
    │   ├── components/            Shared UI (Button, Input, Card, EmptyState)
    │   └── theme/                 colors.ts, spacing.ts
    └── __tests__/
```

Keep screens thin: a screen calls a hook in `features/`, which uses `db/`, `crypto/` and `sync/`. That separation is what makes the logic testable.

---

## 8. Build roadmap

Work one phase at a time. Don't start a phase until the previous one meets its **Done when** line. Commit at the end of every task.

### Phase 0 — Setup (1–2 days)
- [ ] New repo (or `server/` + `mobile/` folders) with `.gitignore` for Node, Expo and `.env` from the first commit
- [ ] `server/`: TypeScript + Express + `GET /health`; Postgres via Docker Compose; Prisma connected
- [ ] `mobile/`: `npx create-expo-app@latest mobile` (TypeScript template); runs in Expo Go on your phone
- [ ] `EXPO_PUBLIC_API_URL` set; the app calls `/health` and shows "Server OK"
- [ ] ESLint + Prettier in both

**Done when:** the phone shows "Server OK" from your backend.
**Learn:** TypeScript basics, React components/props/state, Expo Go, Express routing, Prisma schema + migrate.

### Phase 1 — Crypto core (2–3 days)
- [ ] `crypto/kdf.ts`: Argon2id (or scrypt) → masterKey; HKDF → authKey, wrapKey. Time it on your phone
- [ ] `crypto/aead.ts`: AES-256-GCM encrypt/decrypt for strings and bytes
- [ ] `crypto/keys.ts`: generate dataKey, wrap/unwrap, recovery code generation
- [ ] Jest tests: round-trips, wrong key fails, tampered ciphertext fails, change-password keeps data readable

**Done when:** all crypto tests pass and key derivation takes under ~1 s on your phone.
**Learn:** symmetric encryption, nonces, authenticated encryption, KDFs, why salts exist.

### Phase 2 — Auth (3–4 days)
- [ ] Server: User + RefreshToken models; prelogin, register, login, refresh, logout; zod validation; rate limiting; Supertest tests
- [ ] Mobile: register (shows recovery code once), login, logout screens with react-hook-form + zod
- [ ] Session store (Zustand) + tokens and dataKey in secure-store; auth gate in `app/_layout.tsx`
- [ ] API client that refreshes the access token automatically on 401

**Done when:** you can register, close the app, reopen it still logged in, and a request after 15 min still works.
**Learn:** JWT, refresh-token rotation, password hashing, protected routes in expo-router.

### Phase 3 — Reports, offline (4–5 days)
- [ ] SQLite + Drizzle schema for reports; migrations
- [ ] Add report: camera or gallery → resize → encrypt → save file in document dir → delete original
- [ ] List with thumbnails, sort, filter, search; detail view with zoom; edit; delete
- [ ] Component tests for the list and form

**Done when:** everything works in airplane mode and survives an app restart.
**Learn:** SQLite, file system, image handling, FlatList performance.

### Phase 4 — Sync (4–5 days)
- [ ] Server: Report model, `/sync/push`, `/sync/pull`, `/files` upload/download with auth
- [ ] Mobile: outbox, push, pull, sync engine on app start + reconnect + pull-to-refresh
- [ ] Sync status indicator in the UI (synced / pending / error)
- [ ] Tests: offline create → online sync; delete syncs; conflict resolution

**Done when:** a report added offline on phone A appears on phone B (or after reinstalling) once online.
**Learn:** offline-first architecture, idempotency, eventual consistency.

### Phase 5 — Medicines and appointments (4–5 days)
- [ ] Medicines: multiple daily times, local notifications, snooze action
- [ ] Dose log (N3): Taken / Skipped from the notification or the app; daily checklist on the dashboard
- [ ] Stock + refill alert (N5); adherence stats (N4)
- [ ] Appointments: list, add to calendar, reminder notifications
- [ ] Both synced through the same engine

**Done when:** a reminder fires with the app closed, and tapping "Taken" logs the dose.
**Learn:** notification scheduling, background behaviour, Android notification permissions.

### Phase 6 — Export, backup, settings (2–3 days)
- [ ] PDF export by doctor/condition/hospital with images (expo-print)
- [ ] Encrypted backup export/import with a round-trip test
- [ ] Settings: theme (remembered), biometric lock (N6), change password, delete account

**Done when:** export → reinstall → import restores everything, and change password keeps all data readable.

### Phase 7 — Stand-out features (1–2 weeks)
- [ ] EAS development build (needed for native modules)
- [ ] OCR (N1): extract text on-device; pre-fill doctor/date; parse lab values
- [ ] Lab trends (N2): chart per test over time
- [ ] Optional: exact alarm-clock reminders (N11) via a config plugin, porting your Kotlin code

**Done when:** scanning a real lab report fills the form and adds points to a trend chart.

### Phase 8 — Ship it (2–3 days)
- [ ] GitHub Actions CI for both apps
- [ ] Deploy backend (Render/Railway + Neon); Swagger docs live
- [ ] EAS Build APK attached to a GitHub Release
- [ ] README: architecture diagram, security design, screenshots, 60-second demo GIF
- [ ] Remove the old `md_nt/` and `backend/` (or archive them in a branch)

**Done when:** a stranger can install the APK from your README and use the app against your deployed server.

---

## 9. Learning resources and interview prep

### 9.1 Resources (official docs first)

| Topic | Resource |
| --- | --- |
| TypeScript | TypeScript Handbook — typescriptlang.org/docs/handbook |
| React | react.dev/learn (do the whole "Learn" section) |
| React Native | reactnative.dev/docs/getting-started |
| Expo | docs.expo.dev (Tutorial, then guides for router, sqlite, notifications, EAS) |
| TanStack Query | tanstack.com/query/latest/docs |
| Drizzle + Expo SQLite | orm.drizzle.team (Expo SQLite guide) |
| Express | expressjs.com |
| Prisma | prisma.io/docs (Getting started → Postgres) |
| zod | zod.dev |
| Password storage | OWASP Password Storage Cheat Sheet |
| JWT / sessions | OWASP JSON Web Token Cheat Sheet |
| Crypto library | github.com/paulmillr/noble-ciphers and noble-hashes READMEs |
| Offline-first | "Local-first software" essay by Ink & Switch |

### 9.2 Questions you should be able to answer

**Security**
1. Why derive an auth key instead of sending the password, and what does the server store?
2. Why wrap a random data key instead of encrypting with the password-derived key?
3. What does GCM give you that CBC doesn't? Why must a nonce never repeat with the same key?
4. Why Argon2id over SHA-256 for passwords? What do salt and cost parameters do?
5. What happens if a user forgets both password and recovery code? Why is that acceptable?
6. Access vs refresh tokens: why rotate refresh tokens and store only their hashes?

**Architecture**
7. Walk through what happens when a report is added offline and the phone comes online.
8. Why client-generated UUIDs? What problem did integer IDs cause in v1?
9. How are deletions synced? Why soft delete?
10. Last-write-wins: when does it lose data, and what would you do instead?
11. What can run in Expo Go and what needs a development build? Why?

**Backend**
12. How does rate limiting stop brute-forcing the login?
13. Why validate input with zod even though the app already validates it?
14. How do you keep uploaded files private?
15. What does a database index on `(userId, updatedAt)` speed up?

**Process**
16. Tell me about a bug you found in your own project. *(Answer: the fake `'server-token'` that silently broke sync — and how tests and visible sync status prevent it now.)*

### 9.3 Resume bullet (use once it's true)

> **MediTrack** — React Native (Expo, TypeScript) + Node.js/PostgreSQL health-records app. Zero-knowledge end-to-end encryption (Argon2id, AES-256-GCM, key wrapping with recovery codes); offline-first SQLite storage with an outbox-based sync engine; on-device OCR that digitizes lab reports into trend charts; medicine reminders with dose logging and adherence stats. CI on GitHub Actions, backend deployed on Render.
