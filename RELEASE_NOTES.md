# ParkWise 4.4.0 — Release Notes

## Identity and account recovery
- Removed external SMS/OTP delivery, MSG91, Twilio, DLT, sender-ID and template configuration.
- Removed OTP screens, resend/verify routes, OTP service code, OTP pepper and OTP template documentation.
- Student registration checks the active multi-programme campus roster; exact matches create `ACTIVE` student accounts and issue a session immediately. Unknown or mismatched USNs are rejected.
- Visitor registration remains subject to administrator approval.
- Faculty/principal accounts remain administrator-provisioned.
- Forgot-password requests are stored in MySQL and reviewed by an administrator. The administrator issues a random temporary password once; the user must change it after sign-in.
- Contact-number changes require the current account password; the application does not claim phone ownership verification.

## Database
- Added `password_reset_requests` to the clean-install schema.
- Added account-recovery and multi-programme roster migrations for existing installations: `2026-11-22-account-review-recovery.sql` followed by `2026-11-22-academic-programmes-roster.sql` when each change is not already present.
- The migration preserves users, vehicles, zones, bays, reservations, payments, notifications and audit records while removing the temporary authentication challenge table and obsolete phone-verification column.
- The full `database/schema.sql` remains a destructive clean-install script and must not be rerun over an existing database.

## Core project
- Fixed the shared Radix dialog sizing/scrolling issue and the Admin Command Overview render failure.
- Added an official CSV roster template and bulk programme/USN import (up to 1,000 rows per file).
- React customer and administrator workspaces remain separate.
- Express remains the authoritative API and MySQL remains mandatory.
- Python engine continues to evaluate ten eligibility rules and rank compatible bays.
- Software-only time-window release remains explicitly distinct from physical vehicle-exit verification.
