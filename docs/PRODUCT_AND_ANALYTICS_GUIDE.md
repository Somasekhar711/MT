# MediTrack — Product & Analytics Guide

This companion guide to [PROJECT_GUIDE.md](./PROJECT_GUIDE.md) documents MediTrack's product strategy, user research plan, privacy-preserving telemetry, SQL analytics, and experimentation framework.

> **Data integrity rule:** Clearly separate synthetic simulation data (*"N = 5,000 synthetic users, 90-day cohort simulation"*) from real usability testing (*"n = 6 moderated usability tests"*). Never mix simulated metrics with real user data.

| Part | Contents |
| --- | --- |
| 1 | [Privacy vs. analytics](#1-privacy-vs-analytics) |
| 2 | [Product deliverables](#2-product-deliverables) |
| 3 | [Analytics deliverables](#3-analytics-deliverables) |
| 4 | [Metrics framework & North Star](#4-metrics-framework--north-star) |
| 5 | [Experimentation (A/B test specs)](#5-experimentation-ab-test-specs) |
| 6 | [Integrated phase-by-phase plan](#6-integrated-phase-by-phase-plan) |
| 7 | [Key product & analytics review questions](#7-key-product--analytics-review-questions) |

---

## 1. Privacy vs. analytics

MediTrack balances two competing requirements:
- **Zero-knowledge privacy:** the backend never sees medical reports, lab values, diagnoses, medicine names, or doctor names.
- **Product visibility:** we still need to measure activation, retention, reminder fatigue, OCR usability, and sync reliability to improve the app.

**Approach — Privacy-Preserving Telemetry:**
- **Opt-in toggle** in Settings (`Share anonymous usage stats`, explicitly surfaced during onboarding).
- **Zero-PHI event schema:** log *structure and flow*, never *content* (e.g., `dose_action` with `{ action: "taken", delay_bucket: "<15m" }`—never the medicine name or dosage).
- **Isolated `analytics` schema:** separate random `analyticsInstallId` (unlinked from `user.id` and `email`) so usage events cannot be joined back to encrypted health records.

---

## 2. Product deliverables

Keep every document short, crisp, and visual (1–2 pages each) inside `docs/product/`.

### 2.1 One-page PRD — `docs/product/PRD.md`
Must include:
- **Problem statement:** Personal health records are scattered across WhatsApp chats, photo galleries, and paper folders; chronic-care patients and caregivers miss doses and arrive at doctor visits without historical trends.
- **Target personas:**
  1. *The Family Caregiver* — tracks parents' BP, sugar, medicines, and lab reports across clinic visits.
  2. *The Routine Self-Tracker* — logs periodic blood tests and tracks weight/metabolic metrics over time.
- **Jobs To Be Done (JTBD):** e.g., *"When I visit a doctor every 3 months, I want to pull up my last year of lab trends and prescriptions in under 15 seconds, even with poor hospital Wi-Fi."*
- **Non-Goals (explicitly out of scope & why):**
  - No handwritten prescription OCR (low accuracy erodes user trust).
  - No silent auto-saving of OCR numbers (health safety risk → mandatory review UI).
  - No medical diagnosis / dosage recommendations (personal tracking only; avoids Software as a Medical Device scope).
  - No raw every-minute smartwatch streaming (DB bloat + battery drain).
  - No social feed or ad-driven monetization (conflicts with privacy positioning).
- **Prioritization matrix (RICE scoring):**
  Score each feature with `RICE = (Reach × Impact × Confidence) / Effort` to justify why **v1.0** includes the E2EE vault + vitals + sync + reminders + doctor share link, **v1.1** adds lab-report-only OCR, and **v1.2** defers Health Connect.
- **Key risks & mitigations:** recovery code loss (onboarding friction + clear confirmation), notification fatigue (snooze + opt-out guardrails), Android budget-watch fragmentation, India **DPDP Act 2023** consent/deletion awareness.

### 2.2 Competitive analysis — `docs/product/COMPETITIVE_ANALYSIS.md`
Compare MediTrack honestly against real alternatives:
- **WhatsApp self-chat / Google Drive** (zero friction, no structure/trends/reminders)
- **Practo / Tata 1mg** (convenient booking/lab orders, cloud-stored, ad/upsell-heavy)
- **ABDM / ABHA ecosystem apps** (interoperability strength, varied UX/offline/privacy perception)
- **Medisafe / MyTherapy** (strong reminders, weak encrypted report vault & lab trends)
- **Apple Health / Google Health Connect** (great wearable hub, weak document vault & doctor sharing)

Include **honest MediTrack limitations** (manual cold start, no direct lab-chain API integration, recovery code loss risk).

### 2.3 Moderated usability testing — `docs/product/USER_RESEARCH.md`
Test with **5–8 real people** (parents, relatives, peers—mix of tech-savvy and non-tech-savvy). Give zero hints and time these 5 tasks:
1. Sign up and explain in their own words what the **recovery code** does.
2. Add a photo of a lab report and find it again.
3. Log a **Blood Pressure** and **Fasting Blood Sugar** reading, then interpret the chart.
4. Respond to a medicine reminder (`Taken` vs `Snooze`).
5. Create a **doctor share link** and explain who can read it.

Log results in a structured table:
| Task | Completion Rate | Median Time | Confusion / Pain Point | Exact UX Change Made |
| --- | --- | --- | --- | --- |

Re-test 3 users after fixing the top 2 friction points to capture before/after task completion and timing.

### 2.4 Strategy, pricing & GTM one-pager — `docs/product/GTM_AND_PRICING.md`
- **Growth loop:** Patient creates a zero-knowledge **doctor share link** → doctor/family member opens a clean read-only web view → subtle *"Encrypted with MediTrack"* footer drives organic word-of-mouth.
- **Pricing hypothesis (Freemium):** Free forever offline vault + local reminders + manual vitals; optional paid tier for expanded encrypted cloud sync storage (e.g., 5 GB+), family profiles (M3), extended share-link history, and automated backups.
- **Unit economics sketch:** estimated monthly cost per active user on Neon Postgres + Cloudflare R2.
- **Launch wedge:** start with *one* focused niche (families managing Type 2 diabetes / hypertension care) rather than a generic audience.

---

## 3. Analytics deliverables

Store scripts, SQL queries, and dashboard screenshots inside `analytics/`.

### 3.1 Event taxonomy / tracking plan — `docs/analytics/TRACKING_PLAN.md`

| Event Name | Trigger | Allowed Properties (Zero-PHI) | DO NOT TRACK (Forbidden) | Metric Fed |
| --- | --- | --- | --- | --- |
| `app_opened` | Foreground launch | `is_offline`, `days_since_signup_bucket` | IP, email, name | DAU/WAU/MAU, Retention |
| `onboarding_step_viewed` | Each auth/setup screen | `step` (`signup`/`recovery_show`/`recovery_confirm`/`biometric`) | email, password | Onboarding funnel |
| `recovery_confirmed` | Recovery code step completed | `confirm_method` (`checkbox`/`quiz`), `duration_sec_bucket` | recovery code | Activation, drop-off |
| `report_saved` | Encrypted report persisted | `report_type` (`lab`/`rx`/`scan`/`other`), `source` (`camera`/`gallery`), `is_offline` | doctor, hospital, disease, image | Feature adoption |
| `vital_logged` | `HealthReading` saved manually | `metric_category` (`bp`/`sugar`/`weight`/`spo2`/`lab`), `has_context` | actual value, unit, notes | Engagement, NSM |
| `trend_chart_viewed` | Chart screen opened | `metric_category`, `range` (`1M`/`3M`/`6M`/`1Y`/`ALL`) | actual values | Core value discovery |
| `dose_action` | Notification or checklist tap | `action` (`taken`/`skipped`/`snoozed`), `slot` (`morning`/`afternoon`/`evening`), `delay_bucket` | medicine name, dosage | Adherence, Guardrail |
| `reminder_notification_disabled` | OS permission revoked | `days_since_first_reminder_bucket` | medicine details | Fatigue guardrail |
| `share_link_created` | Doctor share bundle generated | `report_count_bucket`, `expiry_hours` | file keys, share key, report info | Growth/share loop |
| `share_link_opened` | Recipient opens share page | `is_first_open` | IP, report content | Share loop conversion |
| `sync_completed` / `sync_failed` | Outbox cycle ends | `batch_size_bucket`, `duration_ms`, `conflict_count`, `error_code` | record IDs, payloads | Reliability guardrail |
| `ocr_scan_finished` (v1.1) | On-device OCR completes | `duration_ms`, `detected_count`, `edited_count`, `discarded_count` | raw text, extracted values | OCR quality & UX |

### 3.2 Synthetic cohort generator & SQL analyses — `analytics/`
Before live production traffic exists, build a **synthetic event generator** (`analytics/seed_synthetic.ts` or `.py`) creating **5,000 anonymous users over 90 days** with realistic behavioral patterns:
- Onboarding drop-off at the recovery-code step.
- Higher D30 retention among users who set a reminder or log ≥ 2 vitals in Week 1.
- Weekend dip in evening medicine adherence.
- Reminder fatigue causing snooze-to-skip spikes and notification opt-outs for users with > 4 daily alarms.
- Simulated A/B test cohort assignments (`control` vs `variant`) for statistical testing.

Write **8 clean, commented SQL files** (`analytics/sql/`):
1. `01_activation_funnel.sql` — Signup → Recovery confirmed → First core action (24h) → Second action (7d) with step-by-step conversion & drop-off.
2. `02_cohort_retention.sql` — Weekly & D1/D7/D14/D30 retention matrix using CTEs + window functions.
3. `03_feature_retention_lift.sql` — Comparing D30 retention across early adopters of reports vs. vitals vs. reminders (*note: correlation ≠ causation*).
4. `04_adherence_patterns.sql` — Dose completion rates by time-of-day slot, weekday vs. weekend, and alarm count bucket (fatigue curve).
5. `05_vital_logging_depth.sql` — Repeat logging distribution, time-to-log, and chart revisit rate.
6. `06_share_viral_loop.sql` — `share_link_created` → `share_link_opened` conversion and average opens per link.
7. `07_sync_reliability_guardrails.sql` — p50/p95 sync latency, conflict rate, and offline-queue recovery rate.
8. `08_ocr_accuracy_funnel.sql` (v1.1) — `ocr_started` → `ocr_finished` → `edited` vs `accepted_as_is` rate per biomarker.

### 3.3 Interactive BI dashboard
Connect **Metabase** (via Docker Compose alongside Postgres), **Apache Superset**, or **Streamlit** to the `analytics` schema with 3 tabs:
1. **Overview:** NSM trend, WAU/MAU stickiness, Activation rate, D7/D30 retention curve.
2. **Engagement & Adherence:** Vital/report mix, adherence heatmap (day × slot), alarm fatigue curve, share loop funnel.
3. **Reliability & OCR Quality:** Sync latency p50/p95, conflict/error rates, OCR edit/discard rates.

---

## 4. Metrics framework & North Star

### North Star Metric (NSM)
**Weekly Active Health-Engaged Users (WAHEU):** unique users completing **≥ 2 meaningful health actions** in a rolling 7-day window (logging a dose as `Taken`, recording a vital/lab reading, uploading a report, reviewing a trend chart, or creating a share link).

*Why this beats vanity metrics:* Downloads and raw app opens don't prove value. Opening the app to log a BP reading and confirm a morning dose reflects real, recurring utility.

### KPI tree
- **Acquisition:** Organic installs, share-link landing visits → install conversion.
- **Activation (Aha! moment):** % of signups completing **recovery code + 1 core action** (first report, vital, or medicine) within 24 hours.
- **Engagement:** WAHEU, `WAU / MAU` stickiness, median core actions per WAHEU, % of users viewing ≥ 1 vital trend chart/month.
- **Retention:** D1 / D7 / D30 retention, Week-4 cohort survival.
- **Growth / Referral:** % of MAU creating ≥ 1 doctor share link, link open rate.
- **Guardrail metrics (must NOT degrade):**
  - Sync failure rate (`< 1%`) & p95 sync latency
  - OS notification permission disable rate (reminder fatigue)
  - Snooze-to-skip rate (alarm annoyance)
  - OCR manual-edit / discard rate (v1.1 — parser trust)
  - Telemetry opt-out rate (privacy trust)
  - Account deletion rate

---

## 5. Experimentation (A/B test specs)

Document 3 experiments in `docs/analytics/EXPERIMENTS.md` (with **Hypothesis, Variants, Primary Metric, Secondary, Guardrails, MDE, Sample Size via power calculation, Duration, and Ship/No-Ship criteria**):

1. **Onboarding Recovery Code Comprehension:**
   - *Control:* Checkbox ("I saved my recovery code").
   - *Variant:* 1-step confirmation quiz (enter 1 random segment of the code).
   - *Primary:* Recovery comprehension / verification success rate.
   - *Guardrail:* Signup completion rate & time-to-signup.
   - *Decision rule:* Define upfront how much signup drop is acceptable to prevent permanent data loss.

2. **Medicine Reminder Follow-Up Nudge:**
   - *Control:* Single notification at scheduled time.
   - *Variant:* Gentle follow-up nudge 15 min later if unacted.
   - *Primary:* Dose completion rate (`taken` within 60 min).
   - *Guardrails:* Notification permission revocation rate, `skipped` rate, uninstall rate.

3. **Blood Sugar Context UX:**
   - *Control:* Unselected required `fasting` / `post_meal` / `random` chips.
   - *Variant:* Time-of-day smart default (e.g., 6–9 AM pre-selects `fasting`), visibly editable.
   - *Primary:* Vital-log completion rate & median time-to-log.
   - *Guardrail:* Post-save context edit rate (detects wrong defaults silently corrupting charts).

Include a short Python notebook (`analytics/ab_test_analysis.ipynb`) covering **sample size** (`α = 0.05`, power = `80%`), **two-proportion z-test / chi-square test**, **SRM (Sample Ratio Mismatch)** check, and an explicit **Ship / Iterate / Rollback** memo on the synthetic dataset.

---

## 6. Integrated phase-by-phase plan

| Build Phase | Engineering (`PROJECT_GUIDE.md`) | Product Deliverable | Analytics Deliverable |
| --- | --- | --- | --- |
| **Phase 0** | Repo setup, Express `/health`, Expo Go | Draft `PRD.md` (personas, JTBD, Non-Goals, RICE) + `COMPETITIVE_ANALYSIS.md` | Draft `TRACKING_PLAN.md` (zero-PHI events) + NSM KPI tree |
| **Phase 1–2** | Crypto core + Auth + Recovery | Review recovery-code warning copy | Implement isolated `analytics` schema + opt-in toggle contract |
| **Phase 3–4** | Reports, Vitals/Charts, Sync engine | **Usability test round 1** (n = 5–8) on offline vault + vitals | Synthetic cohort generator (`N = 5,000`, 90d) + SQL `01–03`, `07` |
| **Phase 5–6** | Medicines, Stock, Share link, Backups | UX refinements; `GTM_AND_PRICING.md` + DPDP note | SQL `04–06` + Metabase dashboard screenshots |
| **Phase 7** | Lab-report-only OCR (v1.1) | OCR acceptance threshold & mandatory review flow | Parser benchmark (precision/recall) + `08_ocr_accuracy_funnel.sql` |
| **Phase 8** | CI/CD, Deploy, APK, Threat Model | Usability re-test (before/after) & summary write-up | `EXPERIMENTS.md` + `ab_test_analysis.ipynb` (SRM + z-test + Ship memo) |

---

## 7. Key product & analytics review questions

**Product strategy & trade-offs**
1. Who is the launch wedge—chronic-care family caregivers or routine self-trackers? Why?
2. Why exclude handwritten prescription OCR and diagnostic alerts?
3. How should permanent-data-loss risk (zero-knowledge recovery code) be balanced against onboarding conversion?
4. How can MediTrack sustain revenue without selling user data or displaying ads?

**Metrics & root-cause analysis**
5. Why pick `WAHEU` as the North Star over DAU, downloads, or total reports uploaded?
6. *Scenario:* After launching v1.1 OCR, D7 retention drops 12%. How do you diagnose it? (Check telemetry instrumentation → segment by app version/OS/device RAM/report type → inspect `ocr_discarded_count` & crash rate → check cohort mix shift → check sync latency guardrail.)
7. Why can't we conclude that "users who set a reminder have higher D30 retention" proves reminders *caused* retention? (Selection bias.)

**Analytics & experimentation**
8. How do you measure medicine adherence without ever logging the drug name?
9. In the smart-nudge reminder experiment, `taken` rate rises `+4%` (`p = 0.01`), while notification opt-outs rise `+2.5%`. Do you ship it?
10. What is Sample Ratio Mismatch (SRM), and how do you handle a `52% / 48%` split on `N = 5,000`?
11. How do you compute `D7` retention and a 3-step activation funnel in SQL without double-counting duplicate offline-synced events?
