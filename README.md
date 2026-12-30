# ParkWise — Campus Parking Slot Reservation Register

**Academic theme:** Theme 1 — Rule-Checked Records Register  
**Release:** 4.4.0  
**Stack:** React 19 · Tailwind CSS · Radix/shadcn-style UI · Express · Python standard-library rule engine · MySQL 8  
**Run mode:** MySQL only. No demo store, seeded user accounts, sample reservations or preloaded bays.

ParkWise is a campus parking register built around explainable eligibility decisions and traceable reservation records. It manages campus identities, vehicles, zones, parking bays, time-window reservations, QR passes, gate-entry events, scheduled allocation release, notifications, violations and an append-only audit trail.

> **Software-only exit boundary:** The application cannot independently prove that a physical vehicle has left without a physical sensor, camera or human observation. ParkWise therefore uses reservation time windows. An exit declaration is recorded but never releases a bay immediately; scheduled release happens after the reservation end, exit grace and clearance buffer. This is a logical allocation rule, not physical departure detection.

## 1. Main workspaces

### Customer workspace
- Student and visitor registration, customer login and account status.
- Student registration matched against an administrator-maintained multi-programme institutional roster; a valid active USN/roll record with matching details creates an active account and session automatically.
- Visitor registration with host, purpose and visit date, followed by administrator review.
- Faculty/principal accounts created only by administrators.
- Profile editing, password changes and contact-number updates protected by the current password.
- Vehicle registration and administrator-controlled permit approval.
- Role-permitted zone/bay browsing and time-window availability.
- Ten-rule reservation evaluation, QR pass wallet and downloadable QR credential.
- Reservation history, exit declaration and persistent in-app notifications.

### Administrator workspace
- Personalized overview with MySQL-backed campus statistics.
- Campus zones and bays created by the administrator; no hardcoded North Deck or preloaded inventory.
- Per-bay rate, vehicle compatibility, facilities, maintenance and unavailable controls.
- Institutional programme/USN roster, bulk CSV import and automatic student account creation on exact active-roster match.
- Visitor request review.
- Faculty/principal account provisioning with employee/institutional ID, vehicle, dedicated bay and unique QR credential.
- Reservation register (review/cancel only; admins do not create customer bookings).
- Gate terminal for pass/vehicle lookup and entry recording; no manual checkout control.
- Rule configuration, vehicle permits, violations, in-app notifications, analytics and audit register.
- Administrator-assisted password recovery: review a request, verify the person through the campus's normal process, issue a temporary password once, and require a password change at next login.

## 2. Identity and account recovery — no external messaging provider

ParkWise does not send SMS, email or verification codes. There is no MSG91/Twilio integration, DLT setup, sender ID, OTP field or OTP pepper in the application configuration.

- **Students:** the submitted USN/roll number, name, contact number and (when present) official email must match an active student roster row. A match creates an `ACTIVE` account and signs the student in immediately; individual admin activation is not required. Roster matching is a data check, not proof of who is physically submitting the form.
- **Visitors:** submit host, purpose and visit date. Their account remains pending until the administrator approves the visitor request.
- **Faculty/principal:** only the administrator can provision the account and assign its vehicle, dedicated bay and QR access pass. Knowing an employee number does not grant this role.
- **Forgot password:** the customer submits an account identifier. The administrator reviews the request, confirms the person's identity through normal campus procedure, and issues a randomly generated temporary password. The password is shown once to the administrator and must be handed to the person securely. The user must change it after signing in.
- **Contact number:** it is stored as contact information and may be matched against the campus roster. Changing it requires the current account password. ParkWise does not claim that a number is phone-verified.

## 3. Architecture

```text
React customer/admin workspaces
             |
             v
Express REST API (authentication, roles, validation, transactions)
          /       \
         v         v
Python rule       MySQL 8
engine            authoritative records
(10 rules,        (users, roster, vehicles, zones, bays,
 ranking)          reservations, passes, notifications, audit)
```

- **React/Vite:** presentation only; the browser cannot decide eligibility or release a bay.
- **Express:** authenticates users, applies role permissions, obtains authoritative MySQL context, calls Python and commits database changes in transactions.
- **Python:** standard-library HTTP service on port `5001`. It does not use FastAPI, Pydantic or compiled native extensions.
- **MySQL:** mandatory store. The API does not start if MySQL or the required schema is unavailable.

## 4. Requirements

- Windows 10/11 or current Linux/macOS.
- Node.js 20 LTS or newer and npm.
- Python 3.10 or newer.
- MySQL Server 8.0+; MySQL Workbench is recommended.
- Internet access during first setup for npm package installation.
- Razorpay account credentials only if an administrator configures a non-zero bay rate. Bays can remain free at ₹0.

No SMS gateway, DLT registration, sender ID, email gateway or external account-verification service is needed.

## 5. Windows setup

### A. Extract and install

1. Extract the project to a writable path, for example `D:\ParkWise-CPSRR`.
2. Open PowerShell in the project root.
3. Run `setup.bat` once. It creates `engine\.venv` and installs the Express and React npm dependencies.
4. This release includes `server/.env` directly. Edit that file; there is no `.env.example`.

### B. Database setup — clean install only

For a brand-new empty ParkWise database:

1. Open MySQL Workbench and connect to MySQL 8.
2. Open `database/schema.sql` and execute the complete script.
3. It creates `parkwise_campus`, its tables, indexes, foreign keys, audit triggers and initial rule policies.
4. **Destructive clean-install warning:** the script drops/recreates ParkWise tables. Never execute it over user/reservation data you need to preserve.

### C. Upgrade an existing ParkWise database

If you already executed an older ParkWise schema, do **not** run `database/schema.sql` again. Back up the database first. For the earlier OTP-era schema used in the first project releases, apply these migrations in order in MySQL Workbench:

1. `database/migrations/2026-11-22-account-review-recovery.sql` — creates `password_reset_requests`, moves legacy `PENDING_VERIFICATION` accounts to `PENDING_APPROVAL`, removes the obsolete `phone_verified_at` field and drops the retired `auth_otp_challenges` table. Its update uses the primary key so MySQL Workbench Safe Update Mode can remain enabled.
2. `database/migrations/2026-11-22-academic-programmes-roster.sql` — creates the multi-programme catalogue and adds programme, admission-year, semester and section fields to `institutional_roster`. It checks for existing columns/indexes/constraints before adding them, so it can be safely re-run if an earlier execution stopped partway through.

Both migrations preserve users, vehicles, zones, bays, reservations, payments, notifications and audit records. Existing legacy accounts moved to `PENDING_APPROVAL` may be reviewed by an administrator. New students who exactly match an active roster entry register as `ACTIVE` automatically. If you have already applied either migration, the corresponding script can be run again; back up first regardless.

Both scripts target `parkwise_campus`. If your `MYSQL_DATABASE` setting uses a different name, update the `USE` statement at the top of each migration before executing it. If your database is already at the 4.4 schema level (the `academic_programmes` table and `password_reset_requests` table exist with the required columns), no migration is needed.

### D. Configure the included `server/.env`

Set your actual MySQL details and first administrator values. Generate a unique JWT secret in Windows PowerShell 5.1:

```powershell
function New-ParkWiseSecret {
  $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 48
  $rng.GetBytes($bytes)
  $value = [Convert]::ToBase64String($bytes)
  $rng.Dispose()
  return $value
}
New-ParkWiseSecret
```

Copy the generated value to `JWT_SECRET`. Keep the secret private.

Edit these lines in `server/.env`:

```dotenv
MYSQL_HOST=127.0.0.1
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=YOUR_REAL_MYSQL_PASSWORD
MYSQL_DATABASE=parkwise_campus
JWT_SECRET=PASTE_A_UNIQUE_RANDOM_VALUE_HERE
ADMIN_USERNAME=campusadmin
ADMIN_PASSWORD=CHOOSE_A_PRIVATE_PASSWORD_OF_AT_LEAST_12_CHARACTERS
ADMIN_EMAIL=admin@your-campus.example
ADMIN_NAME=Campus Parking Administrator
```

The API creates the configured first administrator only when no administrator exists. It does not overwrite an existing administrator password from `.env` at every restart. Existing admin credentials can be checked/reset with the documented `npm run admin:status` and `npm run admin:reset` scripts.

No SMS/OTP/MSG91/DLT variables are used. Keep Razorpay values blank unless paid bays are actually enabled.

### E. Start the application

Run from the project root:

```powershell
.\start.bat
```

It opens three terminals:

| Service | Address |
|---|---|
| Python rule engine | `http://127.0.0.1:5001/health` |
| Express API | `http://localhost:4000/api/v1/health` |
| React frontend | `http://localhost:5173` |

Keep the three windows open while using ParkWise. `start.sh` and `setup.sh` provide the equivalent workflow on Linux/macOS.

## 6. First campus configuration

1. Sign in to the administrator portal using the configured admin credentials and change the initial password.
2. In **Campus Directory**, add student roster entries with roll number, official name, registered contact number and official email where available.
3. Students register using the same details. A valid active USN/roll, matching name and matching contact data (plus official email where recorded) creates an active account and signs the student in automatically. No individual admin approval is required.
4. Visitors submit a host, purpose and visit date. Review these in the visitor queue.
5. In **Faculty & Principal Vehicles**, provision each employee identity and vehicle, assign a dedicated bay and issue the QR access pass.
6. Create campus parking zones and individual bays in **Parking Management**. Set each hourly rate; `0` means free.
7. Review vehicle permits and configure eligibility policies before enabling customer reservations.

## 7. Account recovery procedure

1. Customer opens **Forgot password** and submits username, email, roll number or contact number.
2. ParkWise records a pending recovery request and displays a non-enumerating confirmation.
3. The customer contacts the campus office through the usual process.
4. Administrator finds the request in **Campus Directory → Password reset requests**, checks the person's identity and selects **Issue temporary password**.
5. ParkWise returns a random temporary password once. Hand it to the verified account owner securely; do not send it in a public group.
6. The customer signs in and is required to set a new password.

## 8. Verification and limitations

- Automated Express tests: run `cd server && npm test`.
- Python engine tests: run `cd engine` then `python -m unittest discover -s tests`.
- JavaScript syntax: run `Get-ChildItem .\server\src -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }`.
- Frontend production build: run `cd client && npm run build` after setup.
- A successful source-level test does not prove connection to your own MySQL installation. Execute the schema migration/clean-install path appropriate to your database and verify `/api/v1/health`.
- The project is software-only. Scheduled reservation closure is not physical vehicle-departure verification.
- Real payments require Razorpay credentials and end-to-end sandbox testing; otherwise keep all bays at ₹0.

See `docs/SRS.md`, `docs/API_REFERENCE.md`, `docs/TEST_PLAN.md`, `docs/USER_MANUAL.md` and `VERIFICATION_STATUS.md` for further details.
