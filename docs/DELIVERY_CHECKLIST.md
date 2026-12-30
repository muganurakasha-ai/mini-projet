# Delivery & Demonstration Checklist

## Before running
- [ ] Install Node.js 20+, Python 3.10+ and MySQL Server 8.0+.
- [ ] Run `setup.bat` once.
- [ ] For a new empty database, execute `database/schema.sql`. For an existing older ParkWise database, back it up and execute `database/migrations/2026-11-22-account-review-recovery.sql` instead. Do not run the destructive clean-install schema over existing records.
- [ ] Configure `server/.env` with MySQL credentials, one unique `JWT_SECRET` and administrator credentials.
- [ ] No SMS, verification-code, MSG91, Twilio, sender-ID or DLT setup is required. Configure Razorpay only when demonstrating non-zero bay pricing/payment.
- [ ] Run `start.bat` and verify all three services.
- [ ] Open `http://localhost:5173`; the application should start on the login page.

## Admin initialization sequence
1. Sign in as administrator and change the temporary password.
2. Create actual campus zones and individual parking bays.
3. Set each bay's hourly rate (₹0 for free campus parking).
4. Import the official student register CSV with USN/roll, name, programme, admission year, semester, section and available official contact details.
5. Provision one Faculty and one Principal account with vehicle, employee number, assigned bay and unique QR credential.
6. Set policy values for arrival grace, exit grace and handover clearance.
7. Confirm a valid roster-matched student can self-register immediately; separately review visitor requests and manage inactive/legacy accounts.

## Suggested reviewer walkthrough
1. **Login boundary:** show Customer vs Administrator login mode and role-protected redirect.
2. **Roster validation:** register using an unknown/mismatched USN and show rejection; register with an exact active-roster match and show immediate account activation and redirect.
3. **Faculty/Principal priority:** provision a role/vehicle/bay and display/download its unique QR pass.
4. **Inventory:** create a zone and two bays; set one free and one paid rate; change a bay to Maintenance.
5. **Eligibility:** create a valid customer/vehicle/bay/time request; show all ten results. Show one failed request, e.g. role-ineligible zone or overlapping time window.
6. **Concurrency/integrity:** explain transaction row-locking and the second overlap check.
7. **QR and entry:** display a customer QR pass, search it in Gate Terminal and record entry.
8. **Exit policy:** customer declares exit; show that the record becomes EXIT_DECLARED and bay does not immediately become available. Explain scheduled end + grace + clearance release.
9. **Notifications:** show a persistent booking or approval notice.
10. **Account recovery:** submit a reset request, review it in the admin portal and issue a temporary password.
11. **Audit:** open the audit register and show traceable changes.
12. **Database:** show MySQL tables, policy rows, relationships and immutable audit triggers.

## Verification commands

```powershell
# Express tests
cd server
npm test

# Python engine tests
cd ..\engine
python -m unittest discover -s tests

# Start all services from the project root
cd ..
.\start.bat
```

## Scope statements to preserve
- MySQL is mandatory; this project contains no demo mode or seeded customer/bay/reservation records.
- Student registration auto-activates only on exact match against an active campus roster row; visitor registration requires administrator approval; faculty/principal accounts are provisioned by admin.
- Forgot-password requests are handled by campus administration using a one-time temporary password.
- Razorpay requires real credentials and is optional for zero-rate bays.
- Gate terminal records entry only. There is no manual checkout operation.
- Exit is declared by the customer and released on the reservation schedule. Without hardware or an observed physical signal, the application cannot prove physical vehicle departure.
- The SQL migration/clean schema must be validated against the target MySQL installation; verify `/api/v1/health` on the target machine.
