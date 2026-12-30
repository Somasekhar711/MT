# MediTrack — Product Requirements Document (PRD)

| Field | Value |
| --- | --- |
| **Status** | Draft (Sprint 0 — [MT-10](https://somasekhar-dev.atlassian.net/browse/MT-10)) |
| **Owner** | Somasekhar |
| **Target Releases** | v1.0 Core (~Mar 2027) · v1.1 Lab OCR (~Mar 2027) · v1.2 Wearables (Optional) |
| **Platforms** | Android & iOS (React Native / Expo) + Web viewer for shared links |
| **Related Docs** | [PROJECT_GUIDE.md](../PROJECT_GUIDE.md) · [PRODUCT_AND_ANALYTICS_GUIDE.md](../PRODUCT_AND_ANALYTICS_GUIDE.md) |

---

## 1. Problem Statement

Personal and family health records today are fragmented across **WhatsApp self-chats, phone photo galleries, email attachments, and physical folders**. As a result:
1. Patients and caregivers waste time digging through unorganized photos during short doctor consultations—often inside clinics with poor mobile signal.
2. Static lab PDFs hide longitudinal trends (e.g., whether HbA1c, blood pressure, or LDL is improving or worsening over 6–12 months).
3. Medication routines rely on generic phone alarms that do not track missed doses, adherence streaks, or remaining pill stock.
4. Most mainstream health apps store medical records **readable on company servers** and monetize through ads, pharmacy upsells, or doctor marketplaces—eroding trust for sensitive records.

**Product thesis:** Users need a single, **calm, offline-first, zero-knowledge encrypted** health workspace that keeps reports, vitals trends, medicines, and temporary doctor sharing private by default.

---

## 2. Target Users & Personas

### Primary Wedge — The Family Caregiver
- **Who:** An adult managing ongoing health care for aging parents (e.g., hypertension, Type 2 diabetes, thyroid) alongside their own records.
- **Pain:** Keeps 20+ lab photos and prescriptions across WhatsApp; struggles to remember which medicines were skipped and how BP/sugar changed since the last visit.
- **Needs:** Fast offline retrieval during clinic visits, clear trend charts, reliable reminders with low clutter, and a safe way to show reports to a doctor without leaving copies on WhatsApp.

### Secondary — The Routine Self-Tracker
- **Who:** A health-conscious user who gets periodic blood tests and tracks weight, blood sugar, or blood pressure occasionally.
- **Pain:** Forgets past lab numbers between annual checkups and wants one private place to log vitals without ads or noisy feeds.
- **Needs:** Quick manual logging, clean historical graphs with reference bands, and trustworthy privacy.

---

## 3. Jobs To Be Done (JTBD)

1. **Before/during a doctor visit:** *"When I'm sitting in a clinic (often with weak Wi-Fi), I want to pull up or temporarily share my last year of lab trends and prescriptions in under 15 seconds, without handing over my unlocked phone or leaving permanent copies on WhatsApp."*
2. **Managing daily meds:** *"When a dose is due, I want a clear reminder where I can tap Taken, Skipped, or Snooze in one step—and warn me before my pills run out."*
3. **Monitoring body changes:** *"When I log blood sugar, BP, or weight—or upload a new lab report—I want to see the trend over months clearly separated by context (e.g., fasting vs. post-meal) so I know what changed."*
4. **Switching or losing a phone:** *"When I replace my phone, I want my encrypted records restored securely with my password or recovery code, without trusting a third party to read them."*

---

## 4. Scope & Non-Goals

### In Scope (by release)
- **v1.0 (Core):** Zero-knowledge E2EE auth & recovery code, offline-first encrypted report vault (`lab_report`, `prescription`, `scan`, `other`), unified vitals & lab trend graphs (manual entry), reliable multi-device sync, medicine reminders/dose log/adherence/stock, appointments + calendar export, filtered PDF export, encrypted backup/restore, zero-knowledge expiring doctor share link (`#key=`), biometric app lock, opt-in zero-PHI telemetry, account deletion (`DELETE /account`).
- **v1.1:** On-device ML Kit OCR **strictly for printed `lab_report` images** (top 8–10 biomarkers + unit variants), always routed through a mandatory **Review & Edit** confirmation screen.
- **v1.2 (Optional):** Android **Health Connect** wearable sync (resting HR, SpO₂, steps, sleep, weight) aggregated daily and deduplicated via `externalId`.

### Explicit Non-Goals (Out of Scope & Why)
| Non-Goal | Reason |
| --- | --- |
| **Handwritten prescription / doctor-sheet OCR** | Low accuracy on handwriting creates dangerous errors and destroys user trust. Normal sheets stay fast camera/gallery uploads. |
| **Silent auto-saving of OCR numbers** | Health data requires human verification. Every extracted biomarker must pass a Review & Edit screen before saving. |
| **Medical diagnosis, triage, or dosage advice** | MediTrack is a personal tracking tool, not a medical device (avoids Software as a Medical Device / SaMD scope). Charts include a clear disclaimer. |
| **Raw every-minute smartwatch streaming** | Bloats local SQLite, sync queues, and battery. Consumer watches also cannot reliably measure clinical blood sugar. |
| **Social feed, ads, or pharmacy marketplace** | Conflicts directly with MediTrack's calm, privacy-first positioning. |
| **Direct hospital/lab network scraping (for v1.0)** | Heavy regulatory/integration overhead (e.g., ABDM HIP/HIU onboarding) deferred until core experience is proven. |

---

## 5. Prioritization Matrix (RICE)

Directional relative scoring using a baseline cohort of **1,000 quarterly active users**:
- **Reach:** Estimated users impacted per quarter (0–1,000).
- **Impact:** `3` Massive · `2` High · `1` Medium · `0.5` Low.
- **Confidence:** `1.0` High · `0.8` Medium · `0.6–0.7` Moderate.
- **Effort:** Estimated solo build time in weeks.
- **Formula:** `RICE = (Reach × Impact × Confidence) / Effort`.

| Feature | Reach | Impact | Confidence | Effort (wk) | RICE | Release |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| Biometric app lock | 750 | 1 | 1.0 | 0.5 | **1,500** | **v1.0** |
| Auth, recovery code & key wrap | 1,000 | 3 | 0.9 | 2.0 | **1,350** | **v1.0** |
| Encrypted backup export/import | 500 | 2 | 0.9 | 0.75 | **1,200** | **v1.0** |
| Encrypted report vault (offline + PDF) | 900 | 3 | 1.0 | 2.5 | **1,080** | **v1.0** |
| Zero-knowledge doctor share link (`#key=`) | 650 | 2 | 0.8 | 1.0 | **1,040** | **v1.0** |
| Offline-first sync engine | 850 | 3 | 0.8 | 2.5 | **816** | **v1.0** |
| Health metrics & trend graphs (manual) | 800 | 2 | 0.9 | 2.0 | **720** | **v1.0** |
| Medicine reminders, dose log & stock | 700 | 2 | 0.9 | 2.0 | **630** | **v1.0** |
| Lab-report-only OCR (on-device) | 550 | 2 | 0.7 | 2.5 | **308** | **v1.1** |
| Family profiles (multi-member) | 400 | 2 | 0.6 | 3.0 | **160** | Deferred |
| Multi-language (EN / HI / TE) | 450 | 1 | 0.7 | 3.0 | **105** | Deferred |
| Health Connect wearable sync | 350 | 1 | 0.6 | 2.5 | **84** | **v1.2** |

*Note: Scores are internal planning estimates used to force trade-offs—not market research figures. We will re-score post-v1.0 based on real usability testing.*

---

## 6. Success Metrics (High Level)

Detailed event schemas and SQL definitions live in `docs/analytics/TRACKING_PLAN.md` ([MT-12](https://somasekhar-dev.atlassian.net/browse/MT-12)).

- **North Star Metric:** **Weekly Active Health-Engaged Users (WAHEU)** — unique users completing **≥ 2 meaningful actions/week** (taken dose, logged vital/lab reading, saved report, viewed trend chart, or created share link).
- **Activation:** % of signups completing recovery code confirmation + ≥ 1 core action within 24 hours.
- **Retention:** D7 and D30 rolling retention.
- **Guardrails (must not degrade):** Sync failure rate `< 1%`, OS notification disable rate, snooze-to-skip rate, OCR manual-edit/discard rate (v1.1), and telemetry opt-out rate.

---

## 7. Key Risks, Compliance & Mitigations

| Risk | Severity | Mitigation |
| --- | --- | --- |
| **User loses both password & recovery code → permanent data loss** | High | Show recovery code once with plain-language warning; test checkbox vs. segment-quiz confirmation during usability tests; never claim "we can reset your vault." |
| **Notification fatigue → users disable alarms** | Medium | Offer easy Snooze (5/10/15 min), quiet/minimal copy, and monitor notification revocation rate as a guardrail. |
| **Misleading trend charts (mixing fasting & post-meal sugar, or mismatched units)** | High | Require explicit sugar `context` (`fasting`/`post_meal`/`random`), model BP as paired `systolic`/`diastolic`, store explicit units, display informational disclaimer. |
| **Incorrect OCR reading saved silently (v1.1)** | High | Restrict OCR strictly to printed `lab_report` images; require Review & Edit confirmation before saving `HealthReading` rows. |
| **India DPDP Act 2023 & App Store / Play Store health policies** | High | Zero-knowledge E2EE, explicit opt-in zero-PHI telemetry, clear privacy policy, non-medical-advice disclaimer, and mandatory in-app **`DELETE /account`** wiping DB rows + R2 blobs. |
| **Budget smartwatch Health Connect fragmentation (v1.2)** | Low | Keep wearables optional; fall back gracefully to manual entry and communicate supported metrics honestly. |
| **Scope creep stalling v1.0** | High | Enforce Non-Goals and rolling-wave sprint planning; ship v1.0 completely before starting v1.1 OCR. |

---

## 8. v1.0 Release Gate (Definition of Ready to Ship)

- [ ] All P0/P1 v1.0 Epics (`E1`–`E6`, `E8`) complete and verified against automated tests (including real Postgres in CI).
- [ ] KDF parameters benchmarked on a real mid-range Android phone (~0.5–1 s UX) and documented in `docs/THREAT_MODEL.md`.
- [ ] Offline-first flow, backup export/import round-trip, password change, and doctor share link revocation verified end-to-end.
- [ ] Moderated usability test (5–8 users) completed and top friction points resolved.
- [ ] Backend deployed over HTTPS (India region if available) with `/health/live`, `/health/ready`, Swagger UI, cleanup job, and `DELETE /account` tested.
