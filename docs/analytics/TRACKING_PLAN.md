# MediTrack — Zero-PHI Tracking Plan & Metrics Spec

| Field | Value |
| --- | --- |
| **Status** | Draft (Sprint 0 — [MT-12](https://somasekhar-dev.atlassian.net/browse/MT-12)) |
| **Owner** | Somasekhar |
| **Privacy Mode** | Opt-in · Zero-PHI · Unlinked anonymous identifier |
| **Related Docs** | [PRD.md](../product/PRD.md) · [PROJECT_GUIDE.md](../PROJECT_GUIDE.md) |

---

## 1. Core Principle: Privacy-Preserving Telemetry

MediTrack is a **zero-knowledge** health app. Logging medical values, drug names, or doctor names into analytics would break the core product promise.

Our telemetry tracks **product flow and reliability—never health content**:
1. **Event names describe actions** (`dose_action`, `report_saved`), never diagnoses or drugs.
2. **Coarse buckets over exact sensitive values** (e.g., `delay_bucket: "<15m"` instead of exact timestamps tied to a medication schedule; `batch_size_bucket` instead of record IDs).
3. **Strict allow-list enforcement** on the backend: `/api/v1/telemetry` (future endpoint) validates every payload with `zod` and **rejects unknown properties** (`.strict()`), so accidental PHI leaks fail validation immediately instead of entering the database.

---

## 2. Isolated `analytics` Schema & Identifier Design

Usage events live in a **separate PostgreSQL schema (`analytics`)** completely decoupled from app user tables (`public`):

```text
public.User (id, email, wrappedDataKey, ...)     analytics.events
           ✕ NO FOREIGN KEY!                        ├─ event_id (UUID, PK — deduplicates retries!)
           ✕ NO SHARED ID!                          ├─ install_id (random UUID, unlinked from user.id)
           ✕ NO EMAIL / NAME / IP!                  ├─ event_name (strict enum)
                                                    ├─ app_version (e.g., "1.0.0")
                                                    ├─ platform ("android" | "ios" | "web")
                                                    ├─ occurred_at_date (DATE or truncated hour UTC)
                                                    └─ props (JSONB, allow-listed zero-PHI keys)
```

- **`analyticsInstallId`:** Generated locally on device as a random UUIDv4 **only after** the user opts in. Never stored in `public.User`, never sent with `Authorization: Bearer <JWT>`.
- **Offline retry deduplication:** Each event gets a client-generated **`event_id` (UUID)**. Inserts use `ON CONFLICT (event_id) DO NOTHING`, so flaky mobile retries never inflate funnels or retention counts.
- **No IP logging:** The telemetry ingest route strips/ignores raw client IP addresses before persisting (rate limiting uses a short-lived hashed key in memory only).
- **Coarse timestamps:** Truncating `occurred_at` to the hour/day prevents timing correlation against `public` sync activity.

---

## 3. Opt-In Telemetry Toggle Behavior

The user is always in explicit control (`Settings → Privacy → Share anonymous usage stats`):

| State / Action | Exact App Behavior |
| --- | --- |
| **During Onboarding** | Clear, single-screen prompt with plain explanation (what is *never* sent). Default **off** (strict opt-in). |
| **When Opted In** | Generates local `analyticsInstallId`; queues allow-listed events locally; flushes in batches when online. |
| **When Toggled Off** | Immediately stops emitting events, **deletes** any unsent local telemetry queue, and **rotates/deletes** local `analyticsInstallId` so future opt-in cannot link back to prior activity. |
| **Account Deletion (`DELETE /account`)** | Also clears local `analyticsInstallId` and local telemetry queue on device. (Server `analytics.events` already holds no link to `user.id`.) |

---

## 4. Event Taxonomy (Zero-PHI Allow-List)

| Event Name | Trigger | Allowed Properties | DO NOT TRACK (Forbidden) | Metric Fed |
| --- | --- | --- | --- | --- |
| `app_opened` | Foreground app launch | `is_offline`, `days_since_signup_bucket` (`0`/`1-7`/`8-30`/`30+`) | Email, name, IP, exact device ID | DAU/WAU/MAU, Retention |
| `onboarding_step_viewed` | Auth/onboarding screen shown | `step` (`signup`/`recovery_show`/`recovery_confirm`/`biometric`) | Email, password, auth keys | Onboarding funnel |
| `recovery_confirmed` | Recovery code step completed | `confirm_method` (`checkbox`/`quiz`), `duration_sec_bucket` | Recovery code, attempts text | Activation, friction |
| `report_saved` | Encrypted report persisted | `report_type` (`lab`/`rx`/`scan`/`other`), `source` (`camera`/`gallery`), `is_offline` | Doctor, hospital, disease, notes, image | Feature adoption, NSM |
| `vital_logged` | `HealthReading` saved manually | `metric_category` (`bp`/`sugar`/`weight`/`spo2`/`lab`), `has_context` | Actual value, unit, notes, report ID | Engagement, NSM |
| `trend_chart_viewed` | User opens a metric chart | `metric_category`, `range` (`1M`/`3M`/`6M`/`1Y`/`ALL`) | Actual readings, reference bands | Core value discovery |
| `dose_action` | Notification or checklist tap | `action` (`taken`/`skipped`/`snoozed`), `slot` (`morning`/`afternoon`/`evening`), `delay_bucket` | Medicine name, dosage, stock count | Adherence, Guardrail |
| `reminder_notification_disabled` | OS permission revoked detected | `days_since_first_reminder_bucket`, `active_alarm_bucket` | Medicine details | Fatigue guardrail |
| `share_link_created` | Doctor share bundle generated | `report_count_bucket` (`1`/`2-3`/`4+`), `expiry_hours` | `shareId`, `fileKey`, `#key=`, report info | Share loop |
| `share_link_opened` | Recipient opens web share page | `is_first_open` (bool) | IP, user-agent fingerprint, content | Share loop conversion |
| `sync_completed` | Outbox sync cycle succeeds | `batch_size_bucket`, `duration_ms_bucket`, `conflict_count` | Record UUIDs, table payloads | Reliability guardrail |
| `sync_failed` | Outbox sync cycle fails | `error_code` (coarse enum: `network`/`timeout`/`auth`/`5xx`) | Stack payload, URL tokens, record IDs | Reliability guardrail |
| `ocr_scan_finished` *(v1.1)* | On-device OCR review completed | `duration_ms_bucket`, `detected_count`, `edited_count`, `discarded_count` | Raw OCR text, biomarker values | OCR quality & UX |
| `telemetry_toggled` | User changes opt-in setting | `new_state` (`off` only logged prior to purge? *No—never send after opting off; count opt-in only or omit*) | Any personal metadata | Privacy trust |

*Note on `telemetry_toggled`: respecting opt-out strictly means once a user disables telemetry, **zero** events are sent afterward (not even an opt-out event containing their `install_id`).*

---

## 5. North Star Metric & KPI Tree

### North Star Metric (NSM)
**Weekly Active Health-Engaged Users (WAHEU):** unique `install_id`s completing **≥ 2 meaningful health actions** in a rolling 7-day window (`report_saved`, `vital_logged`, `trend_chart_viewed`, `dose_action` with `action = 'taken'`, or `share_link_created`).

*Why not downloads or raw opens?* Opens don't measure value. Completing ≥ 2 health actions in a week captures genuine, recurring utility (e.g., logging BP + confirming morning meds).

### KPI Tree
| Pillar | Metric | Exact Definition |
| --- | --- | --- |
| **Activation** | 24h Activation Rate | % of new `install_id`s completing `recovery_confirmed` **AND** ≥ 1 core action (`report_saved` / `vital_logged` / medicine setup) within 24 hours |
| **Engagement** | Stickiness (`WAU / MAU`) | Ratio of 7-day active installs to 30-day active installs |
| **Engagement** | Actions per WAHEU | Median meaningful health actions per WAHEU per week |
| **Retention** | D1 / D7 / D30 Retention | % of cohort active (`app_opened` or core action) on Day 1, 7, 30 post-signup |
| **Retention** | Week-4 Cohort Survival | % of weekly signup cohort achieving WAHEU in Week 4 |
| **Share Loop** | Share Conversion | `share_link_opened (is_first_open=true) / share_link_created` |

### Guardrail Metrics (Must Not Degrade)
| Guardrail | Target / Watch Threshold | What It Catches |
| --- | --- | --- |
| **Sync failure rate** | `< 1%` of sync attempts | Broken auth refresh, server bugs, schema mismatches |
| **p95 sync latency** | `< 2,000 ms` (normal batches) | Slow DB queries or missing indexes |
| **Notification disable rate** | Watch spike after reminder changes | Reminder fatigue / annoying alarm copy |
| **Snooze-to-skip ratio** | Watch upward trend | Unhelpful alarm timing or excessive daily alarms |
| **OCR edit / discard rate** *(v1.1)* | Target `< 25%` edits, `< 15%` discards | Poor parser accuracy hurting trust |
| **Recovery drop-off rate** | Monitor onboarding step funnel | Friction/confusion on recovery code warning |

---

## 6. Synthetic Data vs. Real Telemetry

Before real store launch traffic exists, we validate our SQL queries, funnels, and dashboard against a **clearly labeled synthetic dataset** (`N = 5,000` fake `install_id`s over 90 days) loaded into a local/dev `analytics` schema. Simulated outputs are **always** marked synthetic and never mixed with real opted-in telemetry.
