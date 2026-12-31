# ADR-0001: Zero-Knowledge E2EE Key Hierarchy

| Field | Value |
| --- | --- |
| **Status** | Accepted (Sprint 0 — [MT-13](https://somasekhar-dev.atlassian.net/browse/MT-13)) |
| **Date** | 2026-12-31 |
| **Deciders** | Somasekhar |
| **Related Docs** | [THREAT_MODEL.md](../THREAT_MODEL.md) · [PROJECT_GUIDE.md](../PROJECT_GUIDE.md) |

---

## Context

MediTrack stores sensitive personal health records (lab reports, prescriptions, vitals, medicine schedules) both locally on device and synced to PostgreSQL / Cloudflare R2. Users must be able to:
- Sync seamlessly across devices and recover data after losing a phone.
- **Change their password** without losing access to or re-encrypting every historical report and image.
- **Recover an account** without granting the backend the ability to decrypt records.
- Share selected reports temporarily with a doctor via web link without exposing the account key or letting the server read the files.

## Decision

Adopt a **two-tier key-wrapping hierarchy** using audited pure-JS primitives (`@noble/hashes`, `@noble/ciphers`, `expo-crypto`):

```text
password ──Argon2id/scrypt(kdfSalt, kdfParams)──► masterKey
                                                   ├─ HKDF("auth") ──► authKey (sent to server; server hashes it)
                                                   └─ HKDF("wrap") ──► wrapKey (stays on device)

recoveryCode (high-entropy random, shown once)
  ├─ HKDF("recovery-auth") ──► recoveryAuthKey (sent to server; server hashes it)
  └─ HKDF("recovery-wrap") ──► recoveryWrapKey (stays on device)

dataKey (random 32 bytes, generated once at signup)
  ├─ wrappedDataKey         = AES-256-GCM(wrapKey,         dataKey, nonce, AAD = userId|user|wrappedDataKey)
  └─ recoveryWrappedDataKey = AES-256-GCM(recoveryWrapKey, dataKey, nonce, AAD = userId|user|recoveryWrappedDataKey)

every record / file = AES-256-GCM(dataKey, plaintext, fresh 12-byte nonce, AAD = userId|table|recordId)
```

Key design rules:
1. **Separate authentication from encryption** via HKDF domain separation (`"auth"` vs `"wrap"`). The server verifies `authKey` (stored hashed with `argon2`/bcrypt) and never sees `password`, `masterKey`, `wrapKey`, or `dataKey`.
2. **Mandatory AES-256-GCM AAD** (`userId|table|recordId`) on every record, file, and wrapped key to detect cross-record or cross-user ciphertext swaps.
3. **Verifiable recovery protocol:** `/auth/recover` verifies `recoveryAuthKey` against `recoveryAuthKeyHash` (rate-limited) before permitting replacement of `authKey` and `wrappedDataKey`—preventing unauthorized resets without ever sending `recoveryKey`.
4. **Anti-enumeration on `/auth/prelogin`:** return a deterministic fake salt (`HMAC(serverSecret, email)`) and default `kdfParams` for unknown emails.
5. **Doctor Share Links:** encrypt selected reports with a fresh random `shareKey`, placing `#key=<base64url(shareKey)>` solely in the URL fragment so browsers never transmit it to the server.
6. **Per-user `kdfParams`:** stored alongside `kdfSalt` so KDF costs can be raised over time without breaking older accounts.

## Alternatives Considered

| Alternative | Why Rejected |
| --- | --- |
| **Server-side encryption (company-managed keys)** | Fails the zero-knowledge requirement; DB/key-management compromise or admin access exposes all health records. |
| **Encrypt directly with password-derived key** | Password changes or resets either break all prior data or force slow, error-prone re-encryption of every image in R2. |
| **Security questions for recovery** | Low entropy and easily guessed/brute-forced; cannot safely protect a high-value encryption key. |
| **AES-256-CBC without authentication** | Vulnerable to tampering/bit-flipping and padding-oracle classes of attacks; AES-GCM gives authenticated encryption natively. |

## Consequences

- **Positive:** Password changes only re-wrap 32 bytes; DB/R2 leaks yield unreadable ciphertext; ciphertext swaps fail GCM tag verification; `#key=` share links keep keys off server logs.
- **Trade-off (Accepted):** If a user forgets **both** password and recovery code, data is permanently unrecoverable. Onboarding copy and usability tests must make this crystal clear.
- **Trade-off (Measured in E1):** Pure-JS KDF must be benchmarked on real Android hardware (target ~0.5–1 s) with scrypt fallback if Argon2id memory proves too heavy on budget phones.
