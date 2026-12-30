# ParkWise parking reconstruction — change notes

## Included changes

- Admin Parking bay register now displays 25 bays per page in a 5-column desktop grid, with Previous/Next controls.
- Customer Reserve now uses the same 25-bay visual selector and shows bays blocked by the selected reservation time window.
- Reserved bays use a black visual state; occupied, priority, maintenance and unavailable bays have distinct states.
- Bay labels and status typography have been increased for readability.
- Admin Parking refreshes its bay register every 10 seconds; the customer bay selector refreshes its time-window status every 15 seconds.
- Admins can delete an unused bay from the Bay Operations panel.
- A bay linked to any reservation or priority-pass history cannot be deleted; set it to Unavailable instead to preserve referential and audit history.
- Deleting an unused bay updates the zone capacity and matching role/vehicle allocation counts and writes an audit entry.
- The customer slot API returns all compatible bays with a `windowStatus`; it no longer silently removes reserved bays from the visual selector.
- The shared `titleCase` helper is explicitly imported by CustomerReserve.

## Files changed

- `client/src/pages/admin/Parking.jsx`
- `client/src/pages/customer/CustomerReserve.jsx`
- `client/src/lib/api.js`
- `server/src/routes/customer.js`
- `server/src/routes/adminExtras.js`
- `server/src/services/mysqlRepository.js`

## Installation

Extract the patch ZIP into the existing `D:\ParkWise-CPSRR` folder and allow it to replace the six listed files. Keep your existing `server/.env` file and database as they are.

No schema migration is required for these source changes. Do not re-run `database/schema.sql` on an existing database.

After replacing the files, restart the three ParkWise services (or stop and rerun `start.bat`).
