# ParkWise — Viva & Reviewer Guide

## 1. Thirty-second explanation

ParkWise is a Campus Parking Slot Reservation Register built around a rule-checked record lifecycle. A customer submits a campus identity and vehicle, selects a role-permitted bay and time window, and submits the request. Express obtains authoritative MySQL context and sends it to a separate Python engine. The engine runs ten non-short-circuiting checks and returns every pass/fail reason. Only an eligible request is committed to MySQL in a transaction after the bay is locked and conflicts are checked again. The system issues a QR pass, records gate entry, stores notifications and audit events, and closes the allocation according to the scheduled time-window policy.

## 2. Key questions

**Q: Why is this a Rule-Checked Records Register instead of only a booking site?**  
Every booking request produces a persistent eligibility-evaluation record with ten rule outcomes, a final decision and timestamp. Reservation creation is blocked when a rule fails. The same system records gate events, status changes, notifications and audit history.

**Q: Why are React, Express, Python and MySQL separated?**  
React displays the user/admin workspaces. Express authenticates and authorizes requests and owns the database transaction. Python evaluates eligibility and ranking. MySQL is the authoritative data store. This separates presentation, orchestration, policy and persistence.

**Q: What are the ten rules?**  
Account active, permit/ownership, zone/bay operational, role-to-zone access, vehicle/bay fit, financial standing, time boundaries, maximum duration, daily quota and temporal exclusion with handover buffer.

**Q: How do you stop a student from entering a faculty employee number and claiming faculty priority?**  
Public registration permits only Student and Visitor. Faculty and Principal accounts can only be provisioned by an administrator, who binds the official employee number, identity, vehicle and dedicated bay. An employee number entered in a customer form cannot grant a privileged role.

**Q: How does registration work without SMS or external verification?**  
Student details are checked against the administrator-maintained multi-programme roster. If USN, name, contact and official email (when present in the roster) match an active record, the student account is activated and signed in immediately. Visitors wait for host/purpose approval. The system does not claim that a typed phone number proves phone ownership.

**Q: How does forgot-password work?**  
The customer submits a reset request. The administrator checks the person's identity through the campus's normal process and issues a random temporary password. It is displayed once in the admin portal, handed to the user securely, and must be changed after sign-in. No external messaging provider is required.

**Q: How do you prevent two customers from reserving the same bay at the same time?**  
Python performs an initial interval check. The Express API then starts a MySQL transaction, locks the selected bay row, rechecks overlap including the configured handover buffer and inserts only if no conflict remains.

**Q: Why is there no demo mode?**  
The project scope requires actual database-backed records. MySQL is mandatory and the API refuses to start when it is unavailable. The schema creates tables and initial policies only—no fake users, bays or reservations.

**Q: How do you know a customer physically left the bay after clicking exit?**  
We do not claim to know that. With a software-only system and no sensor, camera or person confirming movement, actual physical departure cannot be inferred. Customer exit is a declaration only. The allocation remains blocked until the booked end plus exit grace and clearance buffer. This protects the register from immediate false checkout, but it cannot detect a vehicle that stays beyond the schedule.

**Q: What does the QR pass prove?**  
The QR carries a unique stateful credential that matches a reservation or a dedicated priority assignment. It proves that the pass record is valid and supports the entry workflow. It is not proof of vehicle exit.

**Q: What does the audit hash chain provide?**  
Each event includes the previous event hash and its own SHA-256 hash. Normal SQL UPDATE/DELETE attempts are rejected by database triggers. This is tamper-evident for application-level operations; it is not absolute protection against a privileged database administrator who can alter the schema and recompute records.

**Q: How are accounts secured without phone verification?**  
Customer passwords are bcrypt-hashed. Roster-matched students become active automatically; visitor accounts remain pending until administrator review. Faculty and principal accounts are provisioned by the administrator. Contact-number changes require the current password. Recovery is administrator-assisted with a one-time temporary password and forced password change.

## 3. Demonstration sequence
1. Login first; sign in as admin and show initial password change.
2. Create a real zone/bay and configure its price.
3. Import an official multi-programme student roster, register with a matching USN and show immediate student activation.
4. Try an unknown or mismatched USN and show the registration rejection.
5. Provision Faculty/Principal and issue a unique QR pass.
6. Register/approve a vehicle and create a time-bound reservation.
7. Show all ten rule outcomes and one deliberate rejection.
8. Display and download the QR pass; record entry in Gate Terminal.
9. Declare exit from customer reservations and show the bay remains blocked until scheduled release.
10. Submit a forgotten-password request, review it in Campus Directory, issue a temporary password and show the forced password change.
11. Review notifications, audit records and the MySQL tables.

## 4. Honest implementation boundaries
- No real campus ERP or SSO connection is included; the approved roster is maintained by admin in ParkWise.
- No SMS, email, verification-code or telecom-provider integration is included. Manual campus review is used for account activation/recovery.
- No CCTV, ANPR, RFID, IoT sensor or barrier integration is included.
- Physical departure cannot be independently verified in this software-only design.
- Razorpay payment requires actual provider credentials and is only used for non-zero rates.
- Browser end-to-end tests and live MySQL execution are not claimed in the build environment.
