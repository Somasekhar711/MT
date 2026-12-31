# MediTrack — Threat Model & Security Boundaries

| Field | Value |
| --- | --- |
| **Status** | Draft (Sprint 0 — [MT-13](https://somasekhar-dev.atlassian.net/browse/MT-13)) |
| **Owner** | Somasekhar |
| **Scope** | Mobile app, Express API, PostgreSQL (Neon), Cloudflare R2, Doctor Share Web Viewer, Telemetry |
| **Related ADRs** | [ADR-0001: E2EE Key Hierarchy](./adr/0001-e2ee-key-hierarchy.md) · [ADR-0002: Offline-First Sync](./adr/0002-offline-first-sync.md) |

---

## 1. Purpose & Honest Scope

A real threat model states **both** what a system defends against and where its defenses stop. MediTrack uses **client-side zero-knowledge encryption**—meaning confidentiality rests on keys held only by the user's device, not server access controls alone.

---

## 2. Assets to Protect

| Asset | Sensitivity | Where It Lives |
| --- | --- | --- |
| Report images / PDFs (`.enc`) | Critical | Phone Document Dir + Cloudflare R2 (local disk in dev) |
| Report metadata (`encMeta`), vitals/labs (`encData`), medicine names & appointments | Critical | Phone SQLite + PostgreSQL (`public`) |
| `dataKey` (random 32-byte symmetric key) | Critical | `expo-secure-store` (Keystore / Keychain); wrapped copies on server |
| User password & recovery code | Critical | Never leaves device in plaintext |
| `authKey` / `recoveryAuthKey` verifiers | High | Server stores `argon2`/bcrypt hashes only |
| JWT access & refresh tokens | High | Phone `expo-secure-store`; server stores hashed refresh tokens |
| Doctor share bundle & `#key=` | High | Encrypted bundle on server; `#key=` only in URL fragment |
| Usage telemetry (`analytics.events`) | Low (Zero-PHI) | Isolated Postgres schema, unlinked `install_id` |

---

## 3. Trust Boundaries

1. **Device ↔ Network ↔ Backend:** Untrusted network; protected by TLS (HTTPS) + client-side E2EE payloads.
2. **Client-side plaintext ↔ Server-side ciphertext:** Server, Neon Postgres, and Cloudflare R2 are **honest-but-curious / potentially compromised** for health content—they must never decrypt user records.
3. **`public` app schema ↔ `analytics` schema:** Strict logical barrier—no FKs, no shared IDs, no JWT, no IP persistence.
4. **Device ↔ Doctor browser (`#key=` share link):** URL fragment stays client-side in the browser; never transmitted over HTTP.

---

## 4. What E2EE Protects vs. What Still Leaks

| Protected by MediTrack E2EE | Still Leaks (Known Metadata / Out of Scope) |
| --- | --- |
| Database dump or compromised Neon credentials | Account `email`, `name`, signup timestamp, active device count |
| Compromised Cloudflare R2 / storage bucket | `reportDate`, `measuredOn`, `at` (appointment time), `scheduledFor`, `status` (`taken`/`skipped`) |
| Rogue admin / subpoena for medical content | Total record counts, encrypted file sizes, sync frequency/timestamps |
| Network eavesdropping (TLS + E2EE defense-in-depth) | Client IP addresses reaching API / hosting load balancer (not stored in `analytics.events`) |
| Ciphertext swapping between records or users (blocked by GCM **AAD**) | Compromised/rooted phone OS, keylogger, or malicious app binary/supply-chain update |
| Tampered ciphertext bytes (detected by GCM auth tag) | Screenshot/camera capture of screen while unlocked, or a shared `#key=` link forwarded before expiry |

*Plain rule:* If an attacker controls the unlocked device OS itself, client-side E2EE cannot protect what is rendered on screen.

---

## 5. Threat Matrix (STRIDE-Aligned)

| Threat | Category | Attack Scenario | Mitigation |
| --- | --- | --- | --- |
| **Brute-force login / recovery** | Spoofing | Attacker guesses weak passwords or recovery codes against `/auth/login` or `/auth/recover` | Memory-hard KDF (Argon2id/scrypt), high-entropy random recovery code, strict rate limiting (e.g., 5 req / 15 min per IP + email) |
| **Email enumeration** | Info Disclosure | Attacker probes `/auth/prelogin` to learn which emails have accounts | Return deterministic fake salt (`HMAC(serverSecret, email)`) + default `kdfParams` for unknown emails |
| **Ciphertext swap / replay** | Tampering | Compromised DB copies Record A's `encMeta` into Record B (or across users) | Mandatory AES-256-GCM **AAD** = `userId\|table\|recordId` (fails auth tag check on any mismatch) |
| **Nonce reuse** | Info Disclosure / Tampering | Reusing a 12-byte GCM nonce with the same `dataKey` breaks confidentiality & integrity | Fresh CSPRNG 12-byte nonce per encryption call (`expo-crypto`); verified by unit tests |
| **Password change breaks old data** | Denial of Service | Re-keying directly from password makes prior records unreadable | Random `dataKey` wrapped by `wrapKey`; password change only re-wraps `dataKey` |
| **Stolen refresh token** | Elevation / Spoofing | Leaked refresh token grants persistent access | Short 15-min access JWT, 30-day refresh tokens stored **hashed**, rotated on use, all revoked on password change/recovery |
| **Concurrent 401 refresh race** | Availability | Multiple parallel API calls trigger simultaneous token refreshes, revoking each other | Mobile API client serializes 401 refreshes behind one in-flight promise |
| **Unauthenticated file access** | Info Disclosure | Guessing a filename downloads encrypted report blobs | No public `/uploads` folder; authenticated `/files/:fileKey` or short-lived presigned R2 GET URLs |
| **Duplicate / clobbered sync writes** | Tampering / Integrity | Flaky network retries duplicate rows or overwrite offline dose logs | `clientMutationId` idempotency table (`SyncMutation`), `baseVersion` optimistic concurrency, decoupled `stockCount` |
| **Leaked share key in server logs** | Info Disclosure | Doctor share URL logs the decryption key in proxy/server access logs | Place `shareKey` strictly in URL fragment (`#key=...`), never sent in HTTP requests; short expiry + revoke |
| **Malicious / oversized upload** | Denial of Service | Attacker uploads arbitrary executables or huge blobs exhausting disk/memory | Client resize/compress + strict 5 MB cap, `zod` validation, presigned R2 upload bypassing Node memory |
| **Unencrypted temp photos** | Info Disclosure | Resized/original report images linger in OS cache directory | Store only `.enc` blobs in app Document Dir; delete plaintext temp originals right after encryption |
| **Accidental PHI in analytics** | Info Disclosure | Developer logs drug name or lab value in a telemetry event | Strict `zod .strict()` allow-list rejects unknown fields; opt-in toggle; isolated `analytics` schema |
| **Secrets committed to Git** | Info Disclosure | `.env`, DB credentials, or JWT secrets pushed publicly | `.gitignore` from commit 1, `.env.example` templates only, startup `zod` env validation |

---

## 6. KDF Parameters & Device Benchmark *(To be completed in E1 / Phase 1)*

Pure-JS KDF parameters will be tuned on real mid-range Android hardware to target **~0.5–1.0 s** derivation time (balancing brute-force cost vs. mobile UX and memory limits):

| Parameter | Candidate / Chosen Value | Measured Time (Android) | Status |
| --- | --- | --- | --- |
| Algorithm | Argon2id (fallback: scrypt if pure-JS Argon2id exceeds mobile RAM/latency) | *TBD in E1* | Pending |
| Salt | Random 16–32 bytes per user (`kdfSalt`) | — | Defined |
| Memory / Iterations / Parallelism | *TBD — stored per user in `kdfParams` so cost can increase later* | *TBD in E1* | Pending |

---

## 7. Security Verification Checklist

- [ ] Crypto unit tests: round-trip, wrong key fails, tampered ciphertext fails, **swapped AAD fails**, unique nonces across calls, password re-wrap keeps data readable, recovery code round-trip.
- [ ] Auth tests: fake-salt `/prelogin` indistinguishable format, rate limits triggered, refresh token rotation + reuse revoked, concurrent 401 refresh race triggers exactly 1 refresh call.
- [ ] Storage checks: zero plaintext report images remain on disk after save; `fileKey` inaccessible across users.
- [ ] Telemetry checks: `zod .strict()` rejects unknown fields; opting out purges local `analyticsInstallId` and emits zero subsequent requests.
- [ ] Dependency & secret hygiene: `.env` never tracked; `npm audit` reviewed prior to release.
