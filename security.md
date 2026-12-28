# Security, Privacy & LISS Integration Architecture - Synchron for Schools

## 1. Overview & Provenance
**Synchron** (`synchron.work`) is a student-built timetable, bell countdown, and daily variation dashboard originally created for Sydney Boys High School (SBHS), where its backend was audited by SBHS IT and featured on the official SBHS Student Portal. The SBHS edition boasts over 400 total users in the first few weeks of release.

This edition adapts the audited Synchron architecture for other **NSW Department of Education schools** via an **outbound push integration from school timetabling software** (such as Atlantis or Edval) using the open **Lightweight Interoperability Standard for Schools (LISS)** JSON-RPC 2.0 protocol.

* **Zero SIS Master API Keys Required:** Synchron never requests or holds an administrative Student Information System (SIS) API key (such as a Sentral `X-API-KEY`).
* **Zero Third-Party AI/LLM Processing:** No student or school data is sent to external AI services.
* **Non-Disruptive Coexistence:** Timetabling platforms support multiple simultaneous LISS integrations, leaving a school's existing Sentral or SIS sync completely untouched.

---

## 2. Inbound LISS Push Model & Timetabling Setup
Because LISS operates as a push standard from timetabling software rather than an open pull API, **the school's timetabling software acts as the RPC client** and pushes only scheduling data to Synchron's HTTPS JSON-RPC endpoint (`POST /api/liss`) when a timetabler or Daily Organiser publishes changes.

### How It Connects in Atlantis / Edval (`File > Integrations`)
* **Uses Standard LISS Formatting (Generic or Sentral Profile):** When adding a new integration in timetabling clients like Atlantis or Edval, IT selects either a **Generic LISS** option or the standard **Sentral** profile template (which uses uncustomized LISS JSON-RPC 2.0 formatting) and enters Synchron's HTTPS URL and Synchron-issued credentials.
* **Independent Second Destination:** Synchron acts purely as an additional LISS receiver endpoint alongside the school's existing Sentral integration—it never intercepts, modifies, or impersonates the school's real Sentral server.
* **Sandbox Testing Support:** School IT teams can verify the connection safely using a cloned timetable file (`File > Save As`) and the built-in `[Test]` handshake button before connecting live schedules.

### Supported Inbound LISS Methods

| LISS JSON-RPC Method | Data Received | Purpose |
| :--- | :--- | :--- |
| `liss.hello` | Protocol handshake | Verifies connection when IT clicks `[Test]` in the timetabling client |
| `liss.publishBellTimes` | Period names, start/end times, day-specific bell grids | Powers live bell countdowns and altered assembly/event schedules |
| `liss.publishStudents` | `StudentCode`, `@education.nsw.gov.au` email, year group | Used transiently in memory to map verified emails to enrolled classes |
| `liss.publishClasses` | `ClassCode`, subject name | Resolves subject titles for period display |
| `liss.publishClassMemberships` | `StudentCode` ↔ `ClassCode` links | Associates each hashed student identifier with their specific classes |
| `liss.publishTimetable` | Cyclical period grid (`DayNumber`), rooms, teacher codes | Populates base student timetables across any school cycle length |
| `liss.publishDailyData` | Date-specific room swaps, teacher covers, cancellations | Displays live daily timetable variations |

* **Excluded Sensitive Records:** Synchron receives **no** medical records, wellbeing notes, academic grades, attendance write access, financial data, or parent/emergency contact details.

---

## 3. Privacy-Preserving Identity & Ephemeral Student ID Bridging
To comply strictly with NSW Department of Education data-minimization standards, Synchron avoids persisting plain-text student names or emails:

1. **Transient `StudentCode` Linking:** During an inbound sync (`publishStudents` followed by `publishClassMemberships`), Synchron links a student's `StudentCode` to their enrolled `ClassCode` list in memory.
2. **Cryptographic Hashing (HMAC-SHA256):** Before writing to the database, the student's `@education.nsw.gov.au` email (or `StudentCode`) is converted into a salted cryptographic hash (`user_hash`). Raw names and plain-text emails are discarded immediately after sync, and `StudentCode` retention is configured strictly according to each school's IT policy.
3. **DoE Email Verification (OTP):** To sign in, students verify ownership of their `@education.nsw.gov.au` email via a short-lived, single-use, rate-limited verification code. The server hashes the verified email to match their `user_hash` and enrolled classes.
4. **Optional WebAuthn Passkeys:** After initial email verification, students may register a device-bound passkey (Face ID, Touch ID, Windows Hello, or Android Biometrics) tied exclusively to their `user_hash`.
5. **Zero Client-Supplied IDs (IDOR Prevention):** Frontend endpoints (`/api/timetable`) **never** accept a `studentCode` or email parameter from the client. The server resolves `session.userHash` strictly from an encrypted, `HttpOnly`, `Secure` session cookie and queries only classes belonging to that single user.

---

## 4. Encryption & Infrastructure Security
* **Tenant Isolation:** Each partner school operates on an isolated deployment with separate environment variables and database storage.
* **Encryption in Transit:** All communication between school timetabling servers, Synchron's backend, and student browsers is enforced over **HTTPS (TLS 1.3)** with HSTS.
* **Encryption at Rest:**
  * LISS credentials, HMAC salts, session signing keys, and database URLs live strictly in encrypted server environment variables (never committed to Git or exposed to client bundles).
  * Database storage is encrypted at rest using **AES-256**.
  * Session cookies use `HttpOnly`, `Secure`, and `SameSite=Lax` attributes to prevent XSS token theft.

---

## 5. Contact & Audit Access
We welcome direct inspection of this repository, database schema, and staging deployment by school IT staff at any time.
