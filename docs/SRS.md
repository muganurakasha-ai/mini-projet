# Software Requirements Specification (SRS)
## ParkWise — Campus Parking Slot Reservation Register (CPSRR)

**Academic theme:** Theme 1 — Rule-Checked Records Register  
**Release:** 4.4.0  
**Implementation:** React 19, Tailwind CSS, Radix/shadcn-style components, Express, Python standard library, MySQL 8.0+

## 1. Purpose and product objective

ParkWise is a campus parking register that applies configured rules before recording allocations. It manages institutional identities, administrator-approved vehicles, parking zones and bays, timed reservations, digital QR credentials, entry events, scheduled allocation release, notifications, violations and append-only audit history.

The core academic objective is not simply to display empty parking spaces. Each reservation decision must be explainable: the system records which rules were evaluated, their outcomes, the final decision, and the database events that follow.

## 2. Scope and design boundaries

### 2.1 Included
- Login-first application with separate customer and administrator workspaces.
- Customer roles: Student, Faculty, Principal and Visitor.
- Administrator role with server-enforced privileges.
- Student registration matched against an administrator-maintained multi-programme roster; exact active-roster matches create an active account and immediate session without per-student approval.
- Visitor registration followed by administrator review and approval.
- Faculty/principal account provisioning by an administrator, using an employee/institutional number, registered vehicle, dedicated bay and unique QR credential.
- Profile editing, password changes, administrator-assisted password recovery and contact-number change protected by the current password.
- Administrator-created parking zones and bays, role access, rate, vehicle compatibility, facilities and maintenance state.
- Ten non-short-circuiting Python eligibility checks.
- MySQL transactions and overlap checks for bay reservation.
- QR credentials for regular reservations and dedicated priority assignments.
- Gate lookup and entry record creation; there is no manual checkout control.
- Customer exit declaration and time-based reservation closure.
- Persistent notifications, violations, analytics and append-only audit events.
- Optional Razorpay payment only when an administrator configures a non-zero hourly rate.

### 2.2 Explicitly excluded
- CCTV, ANPR, IoT/IR sensors, RFID readers, barrier automation and any other physical-device integration.
- A claim that software can independently prove a vehicle physically departed.
- A demo/in-memory data mode, sample user accounts, seeded reservation history or preloaded campus bays.
- A separate gate-operator dashboard; the entry terminal is a restricted page inside the administrator portal.
- Customer-side ability to mark a bay available or force a checkout.

### 2.3 Software-only exit limitation
A digital system without a sensor, camera, operator observation or another physical signal cannot distinguish a vehicle that has left from one that remains parked. ParkWise therefore uses a logical, time-bounded allocation policy. A customer may record an exit declaration, but that declaration does not free the bay. The system closes the reservation after its recorded end time plus the configured exit grace and clearance buffer. This manages the reservation register; it is not physical proof of departure. If a vehicle remains beyond that period, this prototype cannot independently detect it.

## 2.4 Identity and account-recovery boundary

ParkWise 4.4 has no SMS, email, verification-code, MSG91, Twilio, DLT or sender-ID integration. Student registration checks submitted USN/roll number, name, recorded contact number and official email when present against the active roster. A match creates an active account and session automatically; visitors still await administrator approval. Roster matching validates data but cannot prove who is physically submitting it. Forgot-password requests are handled in the administrator portal using a one-time temporary password that must be handed to the identified account owner through the institution's normal procedure. Contact-number changes require the current password and are stored as contact data, not as a verified phone identity.

## 3. User classes and authorization

| Role | How the account is created | Main rights |
|---|---|---|
| Student | Self-register after an exact active-roster match; account is activated and signed in automatically | Own profile/vehicles, reserve permitted bays, view passes/history/notices, declare exit |
| Visitor | Self-register with host/purpose/date and wait for administrator approval | After approval, register vehicle and reserve eligible visitor bay |
| Faculty | Provisioned only by administrator | Dedicated assigned vehicle/bay/pass; standard customer portal access where allowed |
| Principal | Provisioned only by administrator | Dedicated assigned vehicle/bay/pass; priority category managed by administrator |
| Administrator | Created from protected server environment configuration on first API startup | Manage campus roster, visitor approvals, inventory, rates, special assignments, rules, permits, violations, reports and entry terminal |

Role is stored in MySQL and checked by Express middleware. A customer cannot elevate their role through the registration payload or enter administrator routes. Faculty/principal numbers alone do not grant privileges; an administrator must provision the account.

## 4. Functional requirements

### 4.1 Authentication and profile
- **AUTH-01:** The application shall start at the login page.
- **AUTH-02:** Login shall distinguish Customer and Administrator modes.
- **AUTH-03:** Administrator sign-in shall use the configured administrator username/password and redirect to the admin dashboard.
- **AUTH-04:** Customer accounts shall be rejected from administrator sign-in and administrator routes.
- **AUTH-05:** Faculty and Principal roles shall not be self-selectable during public registration.
- **AUTH-06:** Student self-registration shall match institutional ID, official name and contact number against an active roster entry; when an official email exists, the submitted email shall match it.
- **AUTH-07:** When the submitted USN/roll number and required identity fields exactly match an active student roster entry, the system shall create an `ACTIVE` student account and issue a session immediately. No individual administrator approval is required. The system shall not claim that roster matching proves physical identity or contact ownership.
- **AUTH-08:** Visitor accounts shall remain pending approval until an administrator reviews the visit request.
- **AUTH-09:** Forgot-password shall create a pending recovery request. An administrator must confirm the person's identity through the institution's normal procedure and issue a one-time temporary password. The temporary password shall be displayed only once to the administrator, and the customer shall change it after sign-in.
- **AUTH-10:** A user may edit full name, email and department. Institutional ID and role remain administrator-controlled.
- **AUTH-11:** A contact-number change shall require confirmation of the user's current password and shall not be described as phone ownership verification.
- **AUTH-12:** First administrator sign-in shall require changing the configured initial password.
- **AUTH-13:** Passwords shall be stored using bcrypt. No external verification-code provider is required.

### 4.2 Institutional roster, vehicles and special access
- **ID-01:** Administrator shall maintain student/faculty/principal approved roster records.
- **ID-02:** A student cannot obtain faculty or principal permissions by entering an employee number.
- **ID-03:** Administrator shall provision faculty/principal user, employee number, phone, email, initial password, vehicle and compatible dedicated bay.
- **ID-04:** A priority assignment shall receive a unique QR token and access code.
- **ID-05:** An active priority assignment shall reserve its dedicated bay from ordinary customer booking until expiry or revocation.
- **ID-06:** Administrator shall be able to revoke a priority assignment with a reason; the user's account and historical records remain.
- **VEH-01:** A customer may submit a vehicle with registration plate, category, make/model and colour.
- **VEH-02:** Vehicle registrations shall be unique.
- **VEH-03:** Only administrator-approved, active and unexpired vehicle permits may be used for regular reservations.
- **VEH-04:** A vehicle must belong to the authenticated user.

### 4.3 Parking inventory and pricing
- **PARK-01:** Administrator shall create and manage parking zones without fixed/hardcoded campus-area names.
- **PARK-02:** A zone shall define its code, name, description, zone type, allowed customer roles and active state.
- **PARK-03:** Administrator shall create individual bays under a zone.
- **PARK-04:** A bay shall store vehicle compatibility, EV/accessibility/covered flags, walking distance, operational state and hourly rate.
- **PARK-05:** A bay shall have one of these admin-controlled operational states: Available, Maintenance or Unavailable.
- **PARK-06:** The system shall calculate Reserved, Occupied and Priority Reserved as derived allocation states; administrators shall not overwrite these derived states through the maintenance control.
- **PARK-07:** A bay cannot be placed out of service while an active/upcoming booking or priority assignment depends on it.
- **PARK-08:** An hourly rate of ₹0 shall support free campus parking. A non-zero rate shall be shown before confirmation and charged only when configured payment credentials exist.

### 4.4 Rule-checked reservation register
- **RES-01:** Only authenticated customers may create their own reservations.
- **RES-02:** Each request shall identify an approved vehicle, permitted bay, start and end time.
- **RES-03:** The Express API shall fetch authoritative context from MySQL and send it to the Python rule service.
- **RES-04:** Python shall evaluate all ten rules and return every pass/fail result; it shall not short-circuit at the first failure.
- **RES-05:** If any required rule fails or the Python service is unavailable, the reservation shall not be committed.
- **RES-06:** If all rules pass, Express shall lock the selected bay row and re-check time overlap inside a MySQL transaction before inserting the reservation.
- **RES-07:** Active bay conflicts shall include the configured exit grace plus clearance buffer.
- **RES-08:** The system shall issue a unique reservation code and QR token after successful zero-rate booking or verified payment.
- **RES-09:** A pending payment reservation shall expire after its configured payment window if payment is not completed.
- **RES-10:** Customers may cancel an eligible upcoming reservation; the action shall be recorded.
- **RES-11:** Administrator reservation page shall be a register/review surface, not a customer booking form. Administrator-created reservations are not provided.

### 4.5 Ten eligibility rules

| Rule | Requirement |
|---|---|
| R01 — Account active | The user account must be active. |
| R02 — Permit standing | Selected vehicle must belong to the user, be approved, active and unexpired. |
| R03 — Operational resource | Zone must be active and bay must not be maintenance, unavailable or priority-reserved. |
| R04 — Role-to-zone access | The customer's role must be allowed in the zone. |
| R05 — Vehicle/bay fit | Vehicle category must fit the bay and EV/accessibility requirements. |
| R06 — Financial standing | Outstanding fine must not exceed the configured threshold. |
| R07 — Time boundaries | Interval must be valid and fit advance/past booking policy. |
| R08 — Duration ceiling | Requested duration must not exceed the category's limit. |
| R09 — Daily quota | Daily reservation count must fit the category's quota when enabled. |
| R10 — Temporal exclusion | No active reservation on the same bay may overlap the requested interval including handover buffer. |

### 4.6 Gate entry and logical reservation closure
- **GATE-01:** Administrator gate terminal shall search a reservation QR, priority QR, access/reservation code or vehicle registration.
- **GATE-02:** Gate lookup shall display the person, role, vehicle, bay and validity window for visual identity/vehicle check.
- **GATE-03:** A regular reservation may be checked in only within configured early-arrival and arrival-grace limits.
- **GATE-04:** Repeated scans shall not create duplicate entry for an already checked-in reservation.
- **GATE-05:** A valid priority assignment QR shall record priority entry to its dedicated bay.
- **GATE-06:** The application shall not expose a manual checkout or customer-controlled bay-release operation.
- **GATE-07:** Customer exit declaration shall change the reservation to EXIT_DECLARED and create a gate/audit event but shall not release the bay.
- **GATE-08:** A lifecycle worker shall close OCCUPIED/EXIT_DECLARED reservation records after end time plus exit grace and clearance buffer.
- **GATE-09:** The lifecycle closure shall be described as scheduled/logical closure, not physical departure verification.
- **GATE-10:** Unchecked reservations shall be marked no-show after their arrival grace expires and may receive the configured fine.

### 4.7 Notifications, violations and audit
- **MSG-01:** Booking, visitor approval, vehicle permit, entry, exit declaration, scheduled closure, account/profile security and violation events shall create persistent notification records where implemented.
- **MSG-02:** Customers shall view notifications and mark one/all as read.
- **MSG-03:** Administrator shall review the notification register across users.
- **VIO-01:** System shall store no-show/overstay/other supported violation type, amount, status and description.
- **VIO-02:** Administrator shall settle or waive a recorded fine and receive an audit entry/receipt reference.
- **AUD-01:** Important administrator and reservation actions shall create append-only audit events.
- **AUD-02:** Audit event hash shall include the previous event hash.
- **AUD-03:** MySQL triggers shall reject ordinary UPDATE and DELETE operations on audit rows.

### 4.8 Reporting and ranking
- **REP-01:** Administrator overview shall greet the signed-in administrator by name.
- **REP-02:** Overview shall show real MySQL counts for bays, allocations, reservations, violations and users.
- **REP-03:** Analytics shall show real database-backed role/zone/reservation summaries.
- **REP-04:** Python ranking shall order eligible candidate bays using cost, distance and facility fit and return explanation tags.

## 5. Reservation lifecycle states

| State | Meaning | How it changes |
|---|---|---|
| PENDING_PAYMENT | Bay is tentatively held while payment is due | Verified payment → RESERVED; payment timeout → CANCELLED |
| RESERVED | Confirmed future/time-window allocation | Gate check-in → OCCUPIED; arrival grace expiry without entry → CANCELLED_NO_SHOW |
| OCCUPIED | Gate entry recorded | Customer exit declaration → EXIT_DECLARED; scheduled end+buffers → COMPLETED |
| EXIT_DECLARED | Customer has declared an exit; bay remains blocked | Scheduled end+buffers → COMPLETED |
| COMPLETED | Time-window allocation closed | Terminal state |
| CANCELLED | Reservation cancelled or payment timeout | Terminal state |
| CANCELLED_NO_SHOW | Arrival window passed without entry record | Terminal state |
| EXPIRED | Reserved state expired by policy where used | Terminal state |

The lifecycle worker runs periodically and records notifications when it changes state. No client-side button can set a reservation directly to COMPLETED.

## 6. Non-functional requirements

- **NFR-01 Security:** Secrets live in server environment variables; admin/customer endpoints are role protected.
- **NFR-02 Password safety:** Passwords are bcrypt hashed; initial admin password must be changed on first login.
- **NFR-03 Account recovery:** Recovery requests are rate-limited, reviewed by an administrator and fulfilled with a one-time temporary password displayed only to the administrator.
- **NFR-04 Data integrity:** MySQL InnoDB, foreign keys, uniqueness and check constraints are used where appropriate.
- **NFR-05 Concurrency:** Reservation insertion locks the bay and repeats conflict checks in a transaction.
- **NFR-06 Fail-closed:** No reservation is created if eligibility service or MySQL is unavailable.
- **NFR-07 Auditability:** Important mutations create immutable/hash-linked audit records.
- **NFR-08 Usability:** Responsive monochrome UI with Radix-based dialog/dropdown/select/switch primitives and consistent in-app notifications rather than browser alert dialogs.
- **NFR-09 Maintainability:** Role quotas, time buffers and policy thresholds are stored in `rule_configs`.
- **NFR-10 Observability:** Python, Express and MySQL-backed health endpoints are available.

## 7. Starting policy values

The schema inserts policy rows only; these are defaults, not immutable constants:

- Advance booking: 48 hours.
- Past-start tolerance: 15 minutes.
- Student session: 240 minutes.
- Faculty session: 600 minutes.
- Principal session: 720 minutes.
- Visitor session: 360 minutes.
- Daily quota: Student 1, Faculty 3, Principal 3, Visitor 2.
- Arrival grace: 15 minutes.
- Early arrival window: 30 minutes.
- Exit declaration grace: 15 minutes.
- Bay handover clearance: 15 minutes.
- Pending payment hold: 10 minutes.
- Outstanding-fine threshold: ₹0 by default.

## 8. Data model

The MySQL schema stores users, institutional roster, visitor requests, vehicles, parking zones, parking slots, rule configurations, reservations, rule evaluations, violations, notifications, gate events, priority vehicle assignments, priority access events, payment records, administrator-reviewed password reset requests, notification delivery records and audit logs. The full logical relationships are documented in `database/ER_DIAGRAM.md`.

## 9. Acceptance criteria

1. A visitor/student/customer cannot access administrator endpoints.
2. A student with no matching approved roster record cannot register.
3. A student cannot choose Faculty or Principal as a self-registration role.
4. A customer cannot reserve without an active, approved vehicle and a valid time window.
5. A failed Python rule prevents reservation creation and returns all rule outcomes.
6. Two concurrent requests cannot reserve the same bay/time window.
7. A priority assignment holds its selected bay and only the assigned vehicle's active pass is accepted.
8. Customer exit declaration does not release a bay.
9. Reservation closure is scheduled, policy-based and explicitly not physical-exit proof.
10. The application refuses to start its API when MySQL is unavailable or required security secrets remain placeholders.
11. QR pass can be displayed and downloaded; notification/history data survives API restart because it is stored in MySQL.
12. A new clean database contains policy configuration only; campus zones, bays, users, vehicles and reservations are created from real administrative/customer actions.
