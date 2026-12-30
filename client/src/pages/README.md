# ParkWise frontend pages

The frontend pages are grouped by role and purpose:

- `admin/` — administrator dashboard and operational pages.
- `customer/` — customer-facing booking, pass, vehicle and notification pages.
- `auth/` — login, registration and password recovery.
- `shared/` — pages used by both roles, such as profile management.

Administrator routes are protected by `ProtectedRoute role="ADMIN"` in `App.jsx`. Customer routes are protected by `ProtectedRoute role="CUSTOMER"`.
