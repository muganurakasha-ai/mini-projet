# Four-Module Design & Project Ownership

The system is separated into four demonstrable engineering components. Each component has one clear purpose and a visible artifact for the evaluator.

| Module | Component | Primary purpose | Main files | Demonstration |
|---|---|---|---|---|
| 1 | Identity, permits & data integrity | Maintain trustworthy campus identity and normalized records | `database/schema.sql`, `server/src/services/mysqlRepository.js`, `server/src/data/store.js` | Show user roles, vehicle-owner mapping, permit expiry, foreign keys, unique plate number and append-only audit triggers |
| 2 | Eligibility & ranking engine | Decide whether a requested bay and time are valid | `engine/parkwise_engine/rules.py`, `ranking.py`, `main.py` | Show all ten checks passing and then show several checks failing together |
| 3 | Reservation & gate lifecycle | Allocate bays safely and control physical entry/exit | `server/src/routes/api.js`, `mysqlRepository.js`, `client/src/pages/Reservations.jsx`, `Gate.jsx` | Create QR reservation, check in, check out, compute overstay fine |
| 4 | Web console, intelligence & quality | Provide the operator experience, visibility and verification | `client/src/pages/*`, `engine/tests/*`, `docs/*` | Live parking map, analytics, violations, audit trail and automated test run |

## Component contracts

### Module 1 — Data contract
The database is the authoritative system of record in MySQL mode. User IDs, permit IDs, zone IDs, bay IDs and reservation IDs are connected through foreign keys. Operational data is mutable only through application transactions; the audit ledger is deliberately append-only.

### Module 2 — Eligibility contract
`POST /evaluate` accepts the user, vehicle, zone, slot, booking interval, active reservations, policy values, daily count and unpaid-fine balance. It always returns ten rule outcomes, a pass/fail summary and failure codes. The engine does not write reservations itself.

### Module 3 — Transaction contract
Express calls the Python engine before creating a booking. If the engine approves, the repository opens a MySQL transaction, locks the slot row, rechecks active interval overlap and inserts the reservation. Gate events update the reservation lifecycle and may produce violation records.

### Module 4 — Presentation and evidence contract
React consumes JSON endpoints; it is not trusted as a policy enforcement boundary. The dashboards and charts are operational views over the API. The Python tests provide evidence that policy checks and ranking math behave as specified.
