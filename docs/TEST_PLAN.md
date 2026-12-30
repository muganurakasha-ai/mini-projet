# ParkWise 4.4 Verification & Test Plan

## 1. Test objective

Verify the rule-based parking register, the customer/admin separation, database-backed workflows and software-only time-window release policy. Tests below distinguish automated engine checks from integration checks that must be completed on a machine with MySQL, Node dependencies and optional third-party credentials.

## 2. Automated Python engine tests

Run from the `engine` folder:

```powershell
python -m pytest -q
```

| ID | Scenario | Expected result |
|---|---|---|
| ENG-01 | Valid student reservation context | All ten eligibility rules pass |
| ENG-02 | Suspended account, invalid permit and zone mismatch | All rule outcomes still returned; final decision rejected |
| ENG-03 | Existing interval overlaps same bay | Overlap rule fails |
| ENG-04 | New reservation starts after previous interval and configured handover buffer | Overlap rule passes |
| ENG-05 | Daily role quota has been consumed | Quota rule fails |
| ENG-06 | Principal/faculty role context | Role policy and priority rules are evaluated |
| RNK-01 | Bays differ by distance, cost and compatibility | Eligible candidates ranked with explainable reasons |
| API-01 | `GET /health` | Standard-library HTTP service reports healthy |
| API-02 | `POST /evaluate` | HTTP JSON response contains ten rule outcomes |
| API-03 | `POST /rank` | HTTP JSON response contains ranked candidates |

Current local engine result: **14 tests passed**.

## 3. Source-level checks

Run from the project root:

```powershell
Get-ChildItem .\server\src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }
```

Frontend syntax should be checked after `npm install` using the Vite build:

```powershell
cd client
npm run build
```

A JSX parser pass was used during project reconstruction. A production Vite build still needs to be run on the target PC after npm packages are installed.

## 4. Manual integration test cases

| ID | Test | Expected result |
|---|---|---|
| AUTH-01 | Customer submits Admin credentials in Customer sign-in mode | Login refused |
| AUTH-02 | Student attempts to open `/` admin route | Redirected to customer area or denied by server |
| AUTH-03 | Admin signs in using the configured bootstrap identity | Redirected to admin dashboard; forced password change |
| AUTH-04 | Student registration USN/name/contact/email matches an active roster row | Account is created as ACTIVE and a customer session is issued immediately |
| AUTH-05 | Unlisted or mismatched student attempts registration | Registration rejected |
| AUTH-06 | Admin deactivates a roster row and the former student attempts registration | Registration is rejected and no account/session is created |
| AUTH-07 | Visitor registers with host, purpose and visit date | Visitor request remains pending until administrator approval |
| AUTH-08 | Customer submits forgot-password request | A non-enumerating request is stored in the admin recovery queue |
| AUTH-09 | Administrator validates the person and issues temporary password | Password is shown once, stored as bcrypt hash, and must be changed at next login |
| AUTH-10 | Customer changes contact number with wrong current password | Change is rejected |
| AUTH-11 | Customer changes contact number with correct current password | Contact number is updated; no phone-ownership claim is made |
| PROFILE-01 | Customer changes name/email/department | Profile persists in MySQL and refreshed session reflects it |
| VEH-01 | Customer registers a new vehicle | Vehicle is pending approval and notification is stored |
| VEH-02 | Admin approves or suspends a vehicle permit | Permit status persists and user notification is created |
| ZONE-01 | Admin creates a zone and bays | Zone/bay rows persist in MySQL; no sample inventory is preloaded |
| SLOT-01 | Admin sets a bay to Maintenance/Unavailable | Bay is excluded from new booking choices |
| SLOT-02 | Admin edits hourly rate | Next reservation uses the configured rate |
| RES-01 | Customer attempts a valid booking | Ten rules evaluated and reservation created transactionally |
| RES-02 | Two customers attempt overlapping bookings for same bay | Only one can commit; other receives conflict |
| RES-03 | User chooses incompatible bay or role-restricted zone | Reservation blocked |
| RES-04 | Bay is free (₹0) | Booking confirmed without payment gateway |
| PAY-01 | Bay has non-zero rate and Razorpay configured | Booking remains pending until valid signature is verified |
| PASS-01 | Customer opens or downloads QR pass | Pass is tied to reservation and current status |
| PRIORITY-01 | Admin provisions Faculty/Principal and dedicated vehicle/bay | Unique account and direct-entry QR pass are issued |
| PRIORITY-02 | Student enters faculty employee number at self-registration | Cannot select faculty/principal role or inherit priority access |
| PRIORITY-03 | Gate terminal validates priority pass | Entry is recorded against the dedicated assignment |
| GATE-01 | Gate terminal looks up a standard QR/code/plate | Matching identity, vehicle, bay and reservation state displayed |
| GATE-02 | Entry is within permitted window | Reservation moves to Occupied and customer receives notification |
| EXIT-01 | Customer declares exit | Exit declaration is recorded; bay remains blocked |
| EXIT-02 | Customer attempts to release bay before reservation end | No customer release endpoint exists; status remains active |
| EXIT-03 | Reservation end + exit grace + clearance passes | Lifecycle marks logical reservation Completed and bay may be reallocated |
| NOTIFY-01 | Booking, gate entry, exit declaration or permit event occurs | Persistent notification appears in the recipient's notification centre |
| AUDIT-01 | Reservation, rule, gate or priority action occurs | Append-only audit event is recorded |
| AUDIT-02 | Attempt to update/delete audit row | MySQL trigger rejects mutation |

## 5. Database verification

After applying `database/schema.sql` to MySQL 8.0+:

```sql
USE parkwise_campus;
SHOW TABLES;
SELECT COUNT(*) AS users FROM users;
SELECT COUNT(*) AS vehicles FROM vehicles;
SELECT COUNT(*) AS zones FROM parking_zones;
SELECT COUNT(*) AS bays FROM parking_slots;
SELECT rule_key, rule_value FROM rule_configs ORDER BY rule_id;
```

Expected on a clean database before the first API startup: no users, vehicles, zones or bays; policy rows are present. On API startup, the configured first administrator is created if the database has no administrator.

Audit immutability can be checked only against a disposable test database. Updating/deleting audit records should fail with `AUDIT_IMMUTABLE`.

## 6. Third-party and environment dependencies

- MySQL Server 8.0+ is required; this project has no SQLite, sample-data or in-memory fallback.
- No external identity or message-delivery credentials are required for account registration or recovery; the administrator review flow is tested locally.
- Razorpay credentials are required only when the administrator sets a non-zero bay rate.
- A live MySQL server and third-party credentials were not available in the build environment. These integration cases therefore require execution on the submission PC.
- Browser E2E, concurrency stress, penetration and production security testing are not claimed as completed.

## 7. Important exit limitation

ParkWise is entirely software-based. It has no sensor, camera or permanent gate operator that can establish physical vehicle departure. A customer can declare exit, but the declaration does not release a bay. The logical reservation window is closed by the lifecycle service after end time plus configured exit grace and clearance buffer. The application does not claim that this is proof of physical departure or a way to detect a vehicle that remains after that time.


## 8. Identity and recovery user-interface checks

- Student registration explains that submitted details are matched against the active multi-programme campus roster and a valid match activates the account immediately.
- Visitor registration displays the pending host/visit approval state.
- A valid roster-matched student receives a session immediately; an unknown/inactive or mismatched USN is rejected.
- Forgot-password displays a generic request confirmation to avoid account enumeration.
- Password reset requests appear in the administrator Campus Directory.
- Issuing a temporary password returns it only in the single administrator action response; the user must change it at next sign-in.
- Contact-number changes require the current account password. The interface does not label a contact number as phone-verified.
- No external SMS, email, code-delivery or telecom-provider credentials are part of the test setup.
