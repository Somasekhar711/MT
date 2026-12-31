# ADR-0002: Offline-First Sync Protocol

| Field | Value |
| --- | --- |
| **Status** | Accepted (Sprint 0 — [MT-13](https://somasekhar-dev.atlassian.net/browse/MT-13)) |
| **Date** | 2026-12-31 |
| **Deciders** | Somasekhar |
| **Related Docs** | [THREAT_MODEL.md](../THREAT_MODEL.md) · [PROJECT_GUIDE.md](../PROJECT_GUIDE.md) |

---

## Context

MediTrack must work reliably inside clinics, hospital basements, and low-signal environments—and stay consistent across devices when connectivity returns. Naive online-first REST CRUD fails offline, and naive sync shortcuts create subtle data-loss bugs:
- **Server-generated integer IDs** clash with locally created offline IDs.
- **Client-clock Last-Write-Wins (`updatedAt`)** drops valid edits when phone clocks drift or differ.
- **Timestamp pull cursors (`?since=`)** miss rows updated within the same millisecond or committed out of order across transactions.
- **Non-idempotent retries** duplicate records or double-decrement medicine stock when a mobile response drops after the server commits.
- **Monolithic encrypted blobs** silently overwrite medicine `stockCount` when logging a dose offline while editing metadata elsewhere.

## Decision

Implement an **outbox + server-assigned monotonic cursor sync protocol** backed by SQLite (Drizzle) on mobile and PostgreSQL (Prisma) on the server:

1. **Client-generated UUIDs** on every synced table (`Report`, `HealthReading`, `Medicine`, `DoseLog`, `Appointment`). A record keeps the exact same ID offline and on the server.
2. **Transactional local writes + `outbox`:** Every local mutation updates SQLite *and* inserts an `outbox` row containing a fresh UUID **`clientMutationId`** and the record's current **`baseVersion`** inside a single SQLite transaction.
3. **Idempotent `POST /sync/push`:** Inside a PostgreSQL transaction, the server checks `SyncMutation(clientMutationId)`:
   - If already applied → immediately returns the prior result (safe retries, zero duplicates).
   - Otherwise verifies `baseVersion` (optimistic concurrency):
     - On match → increments `version`, assigns server `updatedAt` and next monotonic `changeSeq` (`BIGSERIAL`), persists mutation + `SyncMutation` record, returns `{ version, changeSeq }`.
     - On mismatch → returns `409` conflict with the latest server row so the client can reconcile explicitly or preserve a conflict copy rather than silently overwriting.
4. **Paginated `GET /sync/pull?cursor=<lastChangeSeq>&limit=100`:** Returns all rows (including soft-deleted rows with `deletedAt`) strictly after `cursor`, ordered by `changeSeq ASC`. Client loops until empty and persists `lastChangeSeq`.
5. **Soft deletes (`deletedAt`) + cleanup job:** Deletions propagate reliably to offline devices; a scheduled server job purges aged tombstones, expired tokens, and orphan R2 objects later.
6. **Decoupled `stockCount` on `Medicine`:** Stock adjustments apply as separate delta mutations rather than rewriting the entire encrypted medicine metadata blob.
7. **Presigned R2 file flow:** In production, client uploads encrypted report bytes directly via presigned PUT URL (`/files/upload-url`), then pushes the `Report` row referencing `fileKey`.
8. **Serialized `401` refresh lock:** Concurrent API requests share one in-flight `/auth/refresh` promise to avoid invalidating rotated refresh tokens.

## Alternatives Considered

| Alternative | Why Rejected |
| --- | --- |
| **Online-only REST calls** | Breaks completely inside weak-signal clinics and makes loading thumbnails slow. |
| **Client-timestamp LWW (`updatedAt`)** | Phone clock skew silently drops valid edits; unsuited for medical records. |
| **`?since=<timestamp>` pull cursor** | Same-millisecond commits or concurrent transactions cause permanently skipped rows. |
| **Full CRDT framework (e.g., Automerge / Yjs)** | High complexity and bundle overhead relative to MediTrack's mostly single-user record model; optimistic concurrency + decoupled stock gives predictable behavior with far simpler code. |
| **Third-party sync BaaS (e.g., Firebase)** | Couples the app to proprietary cloud storage and complicates strict zero-knowledge E2EE + Postgres control. |

## Consequences

- **Positive:** Fully offline-capable; safe against flaky retries; immune to client clock drift; zero silently skipped rows; clean multi-device deletion sync; straightforward to verify with real-Postgres integration tests.
- **Trade-off:** Requires slightly more schema bookkeeping (`version`, `changeSeq`, `SyncMutation`, `outbox`) and an explicit conflict UI state (`synced` / `pending` / `conflict` / `error`).
- **Operational note:** An index on `(userId, changeSeq)` keeps pull queries fast as user histories grow. For rare concurrent transactions on PostgreSQL sequences, pulls should handle gaps gracefully (or use a bounded lookback/advisory lock on push per user if strict gapless ordering is ever needed).
