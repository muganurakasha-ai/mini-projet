# ParkWise 4.4.0 — Verification Status

## Checks completed in the build environment
- Express automated tests: **17/17 passed** (`cd server && npm test`).
- Python rule-engine tests: **14/14 passed** (`cd engine && PYTHONPATH=. python -m pytest -q`).
- Server JavaScript syntax: all source, script and test files passed `node --check`.
- Frontend JSX/JavaScript syntax: **47 files parsed with zero syntax diagnostics**.
- Frontend relative imports: **zero missing local imports**.
- Runtime source scan: no active SMS, OTP, MSG91, Twilio or DLT provider code remains.
- Roster: exact active-roster student matches create an ACTIVE account/session; official student identities are not preloaded or fabricated.
- Dialog and admin Command Overview targeted fixes are included.
- `qrcode.react` is pinned to published version `4.2.0`.
- Archive: clean source package; `server/.env` is included with placeholders, no `.env.example`.

## Not verified in this environment
- The migration has not been executed against the user's local MySQL instance. Back up the database, then run the incremental migration specified below.
- A production Vite build and full browser workflow require npm dependencies installed on the target computer.
- Live MySQL, payment gateway and end-to-end flows must be verified on the target PC.

## Identity and recovery design
- No SMS, OTP, MSG91, Twilio, DLT, sender ID, external email delivery or provider credentials are required.
- Student self-registration checks the active campus roster. An exact match of USN, name, contact details and official email when present creates an `ACTIVE` account and returns a session immediately. Roster matching does not prove who is physically submitting the form.
- Visitor self-registration waits for administrator approval.
- Faculty/principal identities are provisioned by an administrator.
- Password reset requests are stored in `password_reset_requests`; an administrator verifies the person's identity and issues a one-time temporary password. The customer must change it after sign-in.
- Contact-number changes require current-password confirmation and are stored as contact data, not phone ownership verification.

## Database upgrade
- New clean installs use `database/schema.sql`, which is destructive if executed against an existing ParkWise database.
- Existing pre-4.3 installations must be backed up and upgraded with `2026-11-22-account-review-recovery.sql`, then `2026-11-22-academic-programmes-roster.sql` if the programme table/columns are not already present. Do not rerun the clean-install schema over existing records.
- The account-recovery migration creates the reset-request table, moves only legacy `PENDING_VERIFICATION` accounts to `PENDING_APPROVAL`, removes the obsolete phone-verification column and drops short-lived authentication challenges. The programme migration adds programme/batch metadata and seeds the codes supplied by the campus. Both preserve users, vehicles, zones, bays, reservations, payments, notifications and audit records.

## Known product boundary
- ParkWise is software-only. Scheduled reservation closure is an allocation rule, not physical vehicle-departure detection.
- Razorpay is optional and only needed for non-zero bay prices. Keep bay rates at zero if payment integration is not being used.
