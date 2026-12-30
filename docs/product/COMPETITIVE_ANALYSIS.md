# MediTrack — Competitive Analysis

| Field | Value |
| --- | --- |
| **Status** | Draft (Sprint 0 — [MT-11](https://somasekhar-dev.atlassian.net/browse/MT-11)) |
| **Owner** | Somasekhar |
| **Related Docs** | [PRD.md](./PRD.md) · [PROJECT_GUIDE.md](../PROJECT_GUIDE.md) |

---

## 1. Purpose

Before building, we evaluate how people **actually** manage medical reports, vitals, and medicines today—including informal workarounds (WhatsApp, Google Drive) and dedicated apps. Good competitive analysis clarifies two things:
1. **Where genuine whitespace exists** (why MediTrack deserves to exist).
2. **Where competitors genuinely beat us** (so we don't chase features we can't win on in v1.0).

---

## 2. Direct & Indirect Alternatives

| Alternative | Category | Core Strengths | Key Weaknesses (User Pain) | Privacy / Storage Model |
| --- | --- | --- | --- | --- |
| **WhatsApp Self-Chat / Google Drive** | Informal workaround | Zero learning curve; already installed; instant sharing | Unstructured photo dump; no reminders, vitals charts, or lab trends; files stay permanently in chats after sharing; weak offline organization | Cloud-synced; Drive not health-structured; WhatsApp shares leave permanent copies |
| **Eka Care** | India PHR ecosystem | AI lab parsing, vitals tracking, family profiles, ABHA integration, polished UI | Promo/upsell clutter on free tier; cloud-readable records; ecosystem pushes connected consultations | Company-managed cloud storage (not zero-knowledge E2EE) |
| **DRiefcase** | India health locker | Clean digital filing cabinet, ABHA-integrated, low clutter | Minimal vitals trends, no rich medication adherence/stock tracking | Company-managed cloud storage |
| **Practo / Tata 1mg** | Healthcare marketplaces | Strong doctor discovery, clinic booking, lab tests, medicine delivery | Built around their own ecosystem; poor universal locker for offline/external lab reports; heavy ads & upsells | Cloud-stored, tied to marketplace account |
| **ABDM / ABHA App** | Govt health identity | Official, free, zero ads, pulls records directly from participating hospitals/labs | Functional/bureaucratic UI; minimal personal tracking, vitals trends, or pill reminders; uneven private clinic participation | Govt-regulated federated consent architecture |
| **Medisafe / MyTherapy** | Pill & adherence tracker | Best-in-class medication reminders, adherence stats, caregiver missed-dose alerts | Weak medical document vault; no structured lab report archive or `#key=` doctor share links | Account-based cloud storage |
| **Apple Health / Google Health Connect** | OS health hub | Strong central hub for smartwatches, steps, HR, SpO₂, sleep | Not a medical document vault; no prescription/lab locker or temporary doctor share links | Device/OS-encrypted hub (ecosystem-bound) |
| **KeepMD / MedKeep / Medfolio** | Privacy-focused PHR vaults | Strong privacy posture, no ad-driven business model; some offer local-only encryption or temporary share links | Local-only apps lack automatic multi-device sync; others rely on company-managed keys rather than client-side zero-knowledge E2EE | Local-only *or* server-managed encryption |

---

## 3. Feature Comparison Matrix

Legend: `●` Strong · `◐` Partial / Basic · `○` Missing or Not Core Focus

| Capability | WhatsApp / Drive | Eka Care | Practo / 1mg | ABHA App | Medisafe | Local Vaults | **MediTrack (v1.0/v1.1)** |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Zero-knowledge client-side E2EE** | ○ | ○ | ○ | ○ | ○ | ● | **●** |
| **Offline-first access (poor clinic signal)** | ◐ | ◐ | ○ | ○ | ● | ● | **●** |
| **Automatic multi-device encrypted sync** | ● | ● | ● | ◐ | ● | ○ | **●** |
| **Structured medical report vault + PDF export** | ○ | ● | ◐ | ◐ | ○ | ● | **●** |
| **Vitals & lab trend graphs (paired BP, context sugar)** | ○ | ● | ○ | ○ | ◐ | ○ | **●** |
| **Lab-report-only OCR w/ mandatory review** | ○ | ● | ○ | ○ | ○ | ○ | **● (v1.1)** |
| **Medicine reminders + dose log + stock tracking** | ○ | ◐ | ◐ | ○ | ● | ◐ | **●** |
| **Expiring `#key=` zero-knowledge doctor share** | ○ | ○ | ○ | ◐ | ○ | ○ | **●** |
| **Zero ads / zero pharmacy upsells** | ● | ○ | ○ | ● | ◐ | ● | **●** |
| **Direct hospital/lab auto-fetch (ABDM/HIP)** | ○ | ● | ◐ | ● | ○ | ○ | **○** |
| **Doctor booking & medicine delivery** | ○ | ● | ● | ○ | ○ | ○ | **○** |
| **Multi-member family profiles** | ○ | ● | ◐ | ◐ | ◐ | ◐ | **○ (Deferred)** |

---

## 4. MediTrack's Positioning & Whitespace

Most alternatives force users into an uncomfortable trade-off:
- **Convenience & features *or* privacy:** Ecosystems like Eka Care and Practo offer digitization and reminders, but keep records readable on their servers and layer in ads/upsells.
- **Privacy *or* multi-device sync & sharing:** Offline-only vaults protect data well, but make switching phones, backing up seamlessly, or sharing 2–3 lab reports with a doctor clunky.
- **Reminders *or* records:** Dedicated pill apps (Medisafe) excel at alarms, but disconnect medication history from lab reports and vitals trends.

**MediTrack's exact whitespace:**
> A calm, ad-free personal health workspace that combines **zero-knowledge E2EE + offline-first multi-device sync + structured vitals/lab trends + medicine adherence/stock + revocable `#key=` doctor share links**.

---

## 5. Honest Limitations (Where Competitors Beat Us)

Acknowledging real disadvantages keeps our roadmap disciplined:

1. **Manual cold start:** Unlike ABHA or Eka Care, MediTrack cannot automatically pull reports from hospital/lab APIs. Users must capture or import documents themselves.
2. **Recovery code friction & irreversible loss:** True zero-knowledge encryption means if a user forgets *both* their password and recovery code, support cannot reset their vault. Mainstream cloud apps avoid this UX risk because they hold the keys.
3. **No marketplace convenience:** Users who want one-tap doctor booking or medicine delivery will still use Practo, Tata 1mg, or Eka Care alongside MediTrack.
4. **No automated drug-interaction database:** Unlike Medisafe, MediTrack does not warn about clinical drug-to-drug interactions (consistent with our non-SaMD boundary).
5. **Wearable fragmentation (v1.2):** Direct watch integration relies on Android Health Connect / Apple HealthKit, which budget smartwatches support inconsistently.

---

## 6. Strategic Implications for Our Build

- **Win on trust & speed, not breadth:** Make offline clinic lookup, adding a report, and logging BP/sugar noticeably faster and calmer than WhatsApp + Drive or cluttered marketplace apps.
- **Treat the `#key=` Doctor Share Link as a flagship differentiator:** It solves the biggest real pain of WhatsApp sharing (permanent uncontrolled copies) while visibly proving our zero-knowledge design.
- **Avoid ABDM/HIP integration in v1.0:** Keep scope tight until core usability and retention are validated.
- **Make onboarding clarity non-negotiable:** Since recovery-code loss is our #1 UX disadvantage vs. mainstream cloud apps, test recovery-code comprehension rigorously during Sprint/Phase 3 usability testing.
