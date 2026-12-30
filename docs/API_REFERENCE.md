# ParkWise REST API Reference

Base URL: `http://localhost:4000/api/v1`  
Transport: JSON over HTTP. Production deployment must use HTTPS.

## Authentication and access model

- `ADMIN` routes require an authenticated administrator token.
- Customer routes require an authenticated non-admin customer token (`STUDENT`, `FACULTY`, `PRINCIPAL`, or `VISITOR`) with an active account.
- Faculty and principal accounts are provisioned by an administrator; they cannot be self-selected during registration.
- A student whose details exactly match an active institutional roster entry is created as `ACTIVE` and receives a session immediately. Visitors can sign in only after administrator approval.
- Send the session token as `Authorization: Bearer <token>`.

## Health

| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | `/health` | Public | Confirms MySQL connectivity and Python rule-engine status |

## Authentication — `/auth`

| Method | Path | Access | Purpose |
|---|---|---|---|
| POST | `/login` | Public | Customer or administrator sign-in (`mode: CUSTOMER\|ADMIN`) |
| POST | `/register` | Public | Student registration auto-activates on exact active-roster match; visitor request remains pending for administrator review |
| POST | `/forgot-password/request` | Public | Submit a non-enumerating administrator-assisted recovery request |
| GET | `/me` | Signed in | Return current account profile |
| PUT | `/profile` | Signed in | Update name, email and department |
| PUT | `/profile/phone` | Signed in | Change contact number after confirming current password |
| POST | `/change-password` | Signed in | Change password; clears first-login change requirement |

Student registration matches the USN/roll number, name, contact number and any roster email against the administrator-maintained institutional register. An exact active-roster match creates an `ACTIVE` student account and returns a session immediately; there is no per-student admin approval step. This is a data match, not proof of physical identity or contact ownership. Visitor registration requires host, purpose and visit date and remains pending until the visitor queue is approved. Faculty and principal accounts are provisioned only by an administrator.

There is no SMS, OTP, email-delivery, MSG91, Twilio, DLT or sender-ID integration. Forgot-password requests create a row in `password_reset_requests`; an administrator checks the request and the person's identity through the institution's normal process, then issues a one-time temporary password. The plaintext password is returned only once to the administrator and must be handed over securely. The customer must change it after signing in.

## Customer portal — `/customer`

| Method | Path | Purpose |
|---|---|---|
| GET | `/dashboard` | Customer KPIs, current reservation and recent activity |
| GET | `/zones` | Active zones visible to the user's role |
| GET | `/slots` | Eligible bays; accept both `startTime` and `endTime` to filter interval conflicts and handover buffer |
| GET | `/priority-pass` | Current dedicated faculty/principal pass, if assigned |
| GET | `/vehicles` | Customer's own vehicles and permit states |
| POST | `/vehicles` | Register a vehicle for administrator permit review |
| GET | `/reservations` | Customer's own reservation history |
| POST | `/reservations/eligibility` | Evaluate the customer's own request against all ten rules without creating a booking |
| POST | `/reservations` | Evaluate rules, transactionally lock/recheck the bay and create a reservation/pass or payment-pending record |
| GET | `/reservations/:id/pass` | Retrieve the customer's valid QR pass |
| POST | `/reservations/:id/declare-exit` | Record a customer exit declaration; does not release the bay immediately |
| GET | `/notifications` | Customer's persistent notification list |
| PUT | `/notifications/:id/read` | Mark one notification read |
| PUT | `/notifications/read-all` | Mark all customer notifications read |

Reservation creation accepts `vehicleId`, `slotId`, `startTime` and `endTime`. The server—not the browser—loads the account, permit, rule, zone and reservation context. All ten rule outcomes are returned when a request is evaluated. A declined request is not committed. A successful booking is persisted with a unique reservation code and QR token.

A bay with a rate of `0` is free and can be confirmed without a payment gateway. A non-zero rate requires Razorpay credentials and successful server-side payment-signature verification before the pass is activated.

## Administrator portal — `/admin`

All routes below require the `ADMIN` role.

| Method | Path | Purpose |
|---|---|---|
| GET | `/overview` | Admin dashboard KPIs, zone summary, trends and recent events |
| GET | `/users` | User directory |
| POST | `/users/:id/activate` | Legacy/manual activation for existing pending records where campus review is required |
| GET | `/password-reset-requests` | List administrator-assisted recovery requests |
| POST | `/password-reset-requests/:id/issue` | Issue one-time temporary password after identity review |
| POST | `/password-reset-requests/:id/reject` | Reject an unverified/ineligible recovery request |
| GET | `/vehicles` | Campus vehicle/permit register |
| GET | `/zones` | All parking zones |
| POST | `/zones` | Create a parking zone and allowed-role policy |
| PUT | `/zones/:id/status` | Activate/deactivate a zone |
| GET | `/slots` | Parking bay register; optional zone/status/search filters |
| POST | `/slots` | Create an individual bay, vehicle compatibility and hourly rate |
| PUT | `/slots/:id/status` | Set `AVAILABLE`, `MAINTENANCE` or `UNAVAILABLE` |
| PUT | `/slots/:id/price` | Set a bay's hourly rate (₹0 is free) |
| GET | `/reservations` | Reservation register; optional status/search filters |
| DELETE | `/reservations/:id` | Cancel an upcoming `RESERVED` booking with a reason |
| GET | `/rules` | Read rule configuration |
| PUT | `/rules/:ruleKey` | Change a configurable policy value |
| GET | `/violations` | Violation register |
| POST | `/violations/:id/settle` | Mark a fine `PAID` or `WAIVED` |
| GET | `/notifications` | Campus-wide notification register |
| GET | `/analytics` | MySQL-derived analytics |
| GET | `/audit` | Append-only audit register |
| GET | `/recommendations` | Rule-aware bay ranking helper |
| POST | `/gate/lookup` | Look up a reservation/priority credential or vehicle plate |
| POST | `/gate/check-in` | Record entry for a valid standard reservation |
| POST | `/gate/priority-entry` | Record entry for an assigned faculty/principal pass |
| GET | `/priority-access` | Faculty/principal dedicated vehicle assignments |
| GET | `/priority-access/slots?role=FACULTY\|PRINCIPAL` | Find a compatible dedicated bay |
| POST | `/priority-access` | Provision a verified faculty/principal account, vehicle, bay and QR pass |
| PUT | `/priority-access/:id/revoke` | Revoke a priority pass |
| GET | `/priority-access/slots` | List eligible bays for the requested priority role |
| GET | `/visitor-requests` | Visitor approval queue |
| PUT | `/visitor-requests/:id/review` | Approve/reject a verified visitor request |
| GET | `/roster` | Institutional roster |
| POST | `/roster` | Add/update student/faculty/principal roster records |

The administrator may review and cancel reservations but does not create a reservation on behalf of a customer. The gate terminal is an administrator subpage; it supports lookup and entry recording only.

### Gate and scheduled departure policy

There is intentionally no checkout endpoint. `POST /gate/check-out` responds with HTTP `410 Gone` because a software-only system cannot verify physical vehicle departure. A customer may declare exit, but the bay stays unavailable until the booked end plus configured `EXIT_GRACE_MINUTES` and `CLEARANCE_BUFFER_MINUTES`. This is a time-window record closure, not proof that the vehicle physically left.

## Payments — `/payments`

| Method | Path | Purpose |
|---|---|---|
| GET | `/config` | Indicates whether Razorpay is configured |
| POST | `/orders` | Create a Razorpay order for the signed-in customer's own non-zero reservation |
| POST | `/verify` | Verify Razorpay signature and activate the reservation/pass |

Payment credentials remain server-side. The client does not decide that a payment succeeded.

## Python rule engine

Base URL: `http://127.0.0.1:5001`. The browser does not call it directly.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Engine status and rule count |
| POST | `/evaluate` | Return all ten eligibility rule outcomes |
| POST | `/rank` | Return explainable bay recommendations |

The Python service uses only the Python standard library. Express calls it server-to-server and fails closed when the engine is unavailable.

## Status conventions

- `200` success; `201` created; `400` invalid input; `401` missing/invalid session; `403` forbidden or inactive account; `404` missing record.
- `409` state/availability conflict; `410` intentionally removed manual checkout; `422` eligibility rejection with rule outcomes; `503` required database or payment service unavailable.
