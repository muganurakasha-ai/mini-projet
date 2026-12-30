# ParkWise Technical Architecture

## 1. Service boundaries

```mermaid
flowchart TD
  U[Customer browser] --> FE[React customer portal]
  A[Administrator browser] --> FE2[React admin portal]
  FE --> API[Express REST API]
  FE2 --> API
  API --> AUTH[JWT, role middleware and account review]
  API --> PY[Python rule and ranking service]
  API --> DB[(MySQL 8)]
  AUTH --> DB
  PY --> API
  API --> LIFE[Reservation lifecycle worker]
  LIFE --> DB
  DB --> MSG[Persistent notifications and audit]
```

## 2. Frontend

React 19 and Vite provide two workspaces with a shared authenticated session. Radix primitives are wrapped in local shadcn-style components for dialog, dropdown, select, switch, button, input and table controls. Tailwind utility classes implement a monochrome layout. Authentication routes are public; all customer and admin routes are guarded by role and first-login password state.

## 3. Express API

Express is the system boundary for authentication, authorization, transaction orchestration and persistence. It never accepts a client-supplied role as authority. It builds rule context from MySQL, calls the Python service, and commits only after a second conflict check under a locked bay row. MySQL is mandatory and server startup fails when the database or required secrets are unavailable.

## 4. Python rule engine

The engine runs at port 5001 using only `http.server`, JSON and Python standard-library modules. `/evaluate` evaluates ten non-short-circuiting rules; `/rank` returns ranked bay candidates with explanation tags. Unit tests run with `python -m pytest -q` from the `engine` directory. It deliberately avoids FastAPI/Pydantic/Uvicorn compiled extensions due to the Windows Application Control restriction encountered in the target environment.

## 5. MySQL persistence

MySQL 8 stores institutional users, campus roster, visitor requests, vehicle permits, zones, bays, rules, reservations, eligibility evaluations, priority assignments, gate events, notifications, violations, payments, administrator-reviewed password reset requests and audit logs. InnoDB foreign keys/indexes/transactions protect consistency. Audit triggers reject regular updates and deletes.

The clean-install SQL creates only the schema and policy rows. Campus admins create real roster, zones, bays, vehicles, passes and reservations through the UI. No sample campus data is preloaded.

## 6. Reservation write path

1. Customer posts vehicle, slot and time window.
2. API authenticates customer and loads the current database context.
3. Python evaluates all ten rules.
4. If eligible, API starts a MySQL transaction and locks the bay row.
5. API rechecks operational state, priority assignment, vehicle ownership and interval conflicts with exit/clearance buffer.
6. Reservation and rule-evaluation records are inserted together.
7. Zero-rate reservation becomes RESERVED; non-zero rate remains PENDING_PAYMENT until provider verification.
8. Notification and audit records are created.

## 7. Exit lifecycle

The customer can only record EXIT_DECLARED. No route or UI action directly changes the bay to Available. A lifecycle worker runs once per minute and changes an OCCUPIED/EXIT_DECLARED record to COMPLETED after end time + EXIT_GRACE_MINUTES + CLEARANCE_BUFFER_MINUTES. The release is intentionally described as a schedule-based reservation boundary. No physical departure verification is claimed.


## 8. Account review and password recovery

Self-registered students are checked against the active institutional roster. An exact USN/name/contact/official-email match creates an active account and session immediately; no individual administrator approval is required. Visitors remain pending until the host/purpose request is approved. No SMS, email or one-time code provider is called. Forgot-password requests are stored in MySQL; an administrator verifies the requester through the campus's normal process, generates a one-time temporary password and hands it to the customer securely. The user must change it immediately after sign-in.
