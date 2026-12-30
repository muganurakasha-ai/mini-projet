# ParkWise 4.4.0 — Consolidated Build Report

This consolidated release combines the no-SMS authentication model, multi-programme USN roster, shared dialog fix, admin Command Overview fix, CSV roster import and MySQL-only application architecture.

## Changed
- Student registration: exact active multi-programme roster match creates an active account and immediately signs the student in; visitor registration remains approval-based.
- Visitor registration: host/purpose/date request followed by administrator approval.
- Faculty/principal: administrator-provisioned accounts and dedicated vehicle/bay QR pass.
- Password recovery: MySQL-backed admin queue and one-time temporary password, with forced password change.
- Contact-number update: current-password protected.
- Removed all SMS/OTP/MSG91/Twilio/DLT setup, provider code, OTP screens, resend/verify routes, OTP pepper and provider template documents.
- Added multi-programme catalogue/roster metadata to the clean-install schema and an incremental migration for existing installations. The official student data is supplied by the campus CSV; no USNs are fabricated.
- The delivered project contains `server/.env` with safe placeholders; no `.env.example` is included.

## Automated verification
- Express: 17/17 tests passed.
- Python engine: 14/14 tests passed.
- Server JavaScript syntax: passed.
- Frontend: 47 JSX/JS files parsed; zero syntax diagnostics and zero missing relative imports.
- No live MySQL migration, real browser production build or external payment workflow was available in the build environment; those still require verification on the target PC.

## Existing database safety
For an older OTP-era database, back it up and run `2026-11-22-account-review-recovery.sql`, then `2026-11-22-academic-programmes-roster.sql` if the programme metadata is not present. Both scripts preserve operational records. Do not run the clean-install `database/schema.sql` over records you need to keep.

## Target-PC verification
Install npm dependencies, apply the required existing-database migrations in order (or use the clean-install schema for a brand-new database), configure `server/.env`, start all services and walk through student roster import, valid/invalid USN registration, visitor approval, reservations, QR pass creation, exit declaration, scheduled release and administrator-assisted password recovery.
