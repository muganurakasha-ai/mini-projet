"""Rule-first reservation validation. Every rule is evaluated; failures accumulate."""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

DEFAULT_RULES: dict[str, Any] = {
    "MAX_ADVANCE_BOOKING_HOURS": 48,
    "PAST_START_TOLERANCE_MINUTES": 15,
    "MAX_DURATION_STUDENT_MINUTES": 240,
    "MAX_DURATION_FACULTY_MINUTES": 600,
    "MAX_DURATION_PRINCIPAL_MINUTES": 720,
    "MAX_DURATION_VISITOR_MINUTES": 360,
    "MAX_DAILY_STUDENT_BOOKINGS": 1,
    "MAX_DAILY_FACULTY_BOOKINGS": 3,
    "MAX_DAILY_PRINCIPAL_BOOKINGS": 3,
    "MAX_DAILY_VISITOR_BOOKINGS": 2,
    "MAX_UNPAID_FINE": 0,
    "NO_SHOW_FINE": 0,
    "ENABLE_DAILY_QUOTA": True,
}

ACTIVE_RESERVATION_STATES = {"RESERVED", "OCCUPIED", "EXIT_DECLARED"}


def _as_datetime(value: Any) -> datetime | None:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str) and value.strip():
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    else:
        return None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def _rule_value(rules: dict[str, Any], key: str) -> Any:
    value = rules.get(key, DEFAULT_RULES.get(key))
    if isinstance(value, dict):
        value = value.get("value", value.get("rule_value", DEFAULT_RULES.get(key)))
    return value


def _int_rule(rules: dict[str, Any], key: str, fallback: int) -> int:
    try:
        return int(float(_rule_value(rules, key)))
    except (TypeError, ValueError):
        return fallback


def _bool_rule(rules: dict[str, Any], key: str, fallback: bool) -> bool:
    value = _rule_value(rules, key)
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return bool(value)
    if isinstance(value, str):
        return value.strip().lower() in {"true", "1", "yes", "on"}
    return fallback


def _roles_allowed(raw: Any) -> set[str]:
    if isinstance(raw, list):
        return {str(role).upper() for role in raw}
    if isinstance(raw, str):
        return {role.strip().upper() for role in raw.replace("[", "").replace("]", "").replace('"', "").split(",") if role.strip()}
    return set()


def _add(results: list[dict[str, Any]], code: str, name: str, passed: bool, message: str, category: str) -> None:
    results.append({"code": code, "name": name, "passed": bool(passed), "message": message, "category": category})


def evaluate_reservation(payload: dict[str, Any]) -> dict[str, Any]:
    """Evaluate the 10 policy rules without short-circuiting on the first failure."""
    user = payload.get("user") or {}
    vehicle = payload.get("vehicle") or {}
    zone = payload.get("zone") or {}
    slot = payload.get("slot") or {}
    booking = payload.get("reservation") or {}
    rules = payload.get("rules") or {}
    existing = payload.get("existingReservations") or []
    role = str(user.get("role", "STUDENT")).upper()
    user_id = user.get("userId", user.get("user_id"))
    vehicle_id = vehicle.get("vehicleId", vehicle.get("vehicle_id"))
    slot_id = slot.get("slotId", slot.get("slot_id"))
    now = _as_datetime(payload.get("now")) or datetime.now(timezone.utc)
    start = _as_datetime(booking.get("startTime", booking.get("start_time")))
    end = _as_datetime(booking.get("endTime", booking.get("end_time")))
    results: list[dict[str, Any]] = []

    # R1 — institutional account must be active.
    account_active = str(user.get("accountStatus", user.get("account_status", "ACTIVE"))).upper() == "ACTIVE"
    _add(results, "R01_ACCOUNT_ACTIVE", "Active institutional account", account_active,
         "Account is active." if account_active else "This institutional account is suspended or inactive.", "ACCESS")

    # R2 — ownership, permit standing, and permit expiry are one indivisible permit check.
    owner_id = vehicle.get("userId", vehicle.get("user_id"))
    permit_status = str(vehicle.get("permitStatus", vehicle.get("permit_status", "ACTIVE"))).upper()
    expiry_raw = vehicle.get("permitValidUntil", vehicle.get("permit_valid_until"))
    expiry_ok = False
    try:
        expiry = expiry_raw if isinstance(expiry_raw, date) else date.fromisoformat(str(expiry_raw)[:10])
        expiry_ok = expiry >= now.date()
    except (TypeError, ValueError):
        expiry_ok = False
    permit_ok = vehicle_id is not None and str(owner_id) == str(user_id) and permit_status == "ACTIVE" and expiry_ok
    permit_message = "Vehicle permit belongs to this user and is valid."
    if vehicle_id is None:
        permit_message = "Select a registered vehicle before reserving."
    elif str(owner_id) != str(user_id):
        permit_message = "This vehicle is registered to another campus user."
    elif permit_status != "ACTIVE":
        permit_message = f"Vehicle permit is {permit_status.lower()}; contact the mobility office."
    elif not expiry_ok:
        permit_message = "Vehicle permit has expired or has an invalid expiry date."
    _add(results, "R02_PERMIT_STANDING", "Vehicle ownership and permit standing", permit_ok, permit_message, "ACCESS")

    # R3 — zone and slot must be operational. A future RESERVED status may still pass R10 if time windows do not collide.
    zone_active = bool(zone.get("isActive", zone.get("is_active", True)))
    slot_status = str(slot.get("operationalStatus", slot.get("operational_status", "AVAILABLE"))).upper()
    resource_ok = zone_active and slot_status not in {"OCCUPIED", "MAINTENANCE", "CLOSED", "BLOCKED", "UNAVAILABLE", "PRIORITY_RESERVED"}
    resource_message = "Zone and bay are operational."
    if not zone_active:
        resource_message = "This parking zone is temporarily closed by campus administration."
    elif slot_status == "MAINTENANCE":
        resource_message = "This bay is under maintenance and cannot be reserved."
    elif slot_status == "PRIORITY_RESERVED":
        resource_message = "This bay is assigned to a verified faculty or principal vehicle."
    elif slot_status == "OCCUPIED":
        resource_message = "This bay is currently occupied. Choose another slot or time."
    _add(results, "R03_RESOURCE_OPERATIONAL", "Zone and bay operational status", resource_ok, resource_message, "OPERATIONS")

    # R4 — role-to-zone and role-owned capacity segregation.
    allowed_roles = _roles_allowed(zone.get("allowedRoles", zone.get("allowed_roles", [])))
    allocated_role = str(slot.get("reservedForRole", slot.get("reserved_for_role", "")) or "").upper()
    role_ok = (not allowed_roles or role in allowed_roles or role == "ADMIN") and (not allocated_role or allocated_role == role)
    role_message = "Your campus role is permitted in this zone and bay allocation."
    if not role_ok:
        role_message = f"This bay is not allocated to {role.title()} accounts. Choose a bay from your category."
    _add(results, "R04_ROLE_ZONE_ACCESS", "Role-to-zone authorization", role_ok, role_message, "ACCESS")

    # R5 — vehicle-to-bay compatibility. The campus uses two-wheeler/four-wheeler classes only.
    vehicle_type = str(vehicle.get("vehicleType", vehicle.get("vehicle_type", ""))).upper()
    bay_type = str(slot.get("vehicleType", slot.get("vehicle_type", "ANY"))).upper()
    is_accessible_bay = bool(slot.get("isAccessible", slot.get("is_accessible", False)))
    accessibility_approved = bool(user.get("accessibilityApproved", user.get("accessibility_approved", False)))
    type_ok = vehicle_type in {"TWO_WHEELER", "FOUR_WHEELER"} and bay_type in {"ANY", vehicle_type}
    if is_accessible_bay and not accessibility_approved:
        type_ok = False
        type_message = "This accessible bay requires an approved campus accessibility permit."
    elif not type_ok:
        type_message = "Choose a bay that matches your two-wheeler or four-wheeler category."
    else:
        type_message = "Vehicle category matches this bay."
    _add(results, "R05_VEHICLE_BAY_MATCH", "Vehicle and bay compatibility", type_ok, type_message, "ACCESS")

    # R6 — outstanding dues must not exceed the configurable threshold.
    try:
        unpaid = float(payload.get("unpaidFineTotal", payload.get("unpaid_fine_total", 0)) or 0)
        fine_limit = float(_rule_value(rules, "MAX_UNPAID_FINE") or 0)
    except (TypeError, ValueError):
        unpaid, fine_limit = 0.0, 0.0
    dues_ok = unpaid <= fine_limit
    _add(results, "R06_FINANCIAL_STANDING", "Outstanding fine standing", dues_ok,
         "No outstanding fine blocks this reservation." if dues_ok else f"Outstanding campus dues of ₹{unpaid:.0f} must be settled before booking.", "FINANCIAL")

    # R7 — start time bounds and interval shape.
    advance_hours = _int_rule(rules, "MAX_ADVANCE_BOOKING_HOURS", 48)
    past_tolerance = _int_rule(rules, "PAST_START_TOLERANCE_MINUTES", 15)
    time_shape_ok = start is not None and end is not None and start < end
    time_bounds_ok = time_shape_ok
    time_message = "Reservation timing is valid."
    if not time_shape_ok:
        time_message = "Choose a valid start and end time; end must be later than start."
    else:
        earliest = now - timedelta(minutes=past_tolerance)
        latest = now + timedelta(hours=advance_hours)
        if start < earliest:
            time_bounds_ok = False
            time_message = f"Reservation start cannot be more than {past_tolerance} minutes in the past."
        elif start > latest:
            time_bounds_ok = False
            time_message = f"Bookings can be made up to {advance_hours} hours in advance."
    _add(results, "R07_TIME_BOUNDARIES", "Reservation time boundaries", time_bounds_ok, time_message, "TIME")

    # R8 — role-specific contiguous duration ceiling.
    duration_ok = time_shape_ok
    duration_minutes = ((end - start).total_seconds() / 60) if time_shape_ok else 0
    duration_key = f"MAX_DURATION_{role}_MINUTES"
    role_defaults = {"STUDENT": 240, "FACULTY": 600, "VISITOR": 360, "ADMIN": 600, "ATTENDANT": 240}
    max_duration = _int_rule(rules, duration_key, role_defaults.get(role, 240))
    duration_message = f"Duration is within the 1h minimum and {max_duration // 60}h {max_duration % 60:02d}m role limit."
    if time_shape_ok and duration_minutes < 60:
        duration_ok = False
        duration_message = "A parking reservation must be at least 1 hour."
    elif time_shape_ok and duration_minutes > max_duration:
        duration_ok = False
        duration_message = f"This role may reserve for at most {max_duration // 60}h {max_duration % 60:02d}m per session."
    _add(results, "R08_DURATION_CEILING", "Role-based reservation duration", duration_ok, duration_message, "TIME")

    # R9 — daily quota (optional policy).
    quota_enabled = _bool_rule(rules, "ENABLE_DAILY_QUOTA", True)
    quota_key = f"MAX_DAILY_{role}_BOOKINGS"
    quota_defaults = {"STUDENT": 1, "FACULTY": 3, "VISITOR": 2, "ADMIN": 20, "ATTENDANT": 0}
    max_daily = _int_rule(rules, quota_key, quota_defaults.get(role, 1))
    daily_count = int(payload.get("dailyBookingCount", payload.get("daily_booking_count", 0)) or 0)
    quota_ok = not quota_enabled or role == "ADMIN" or daily_count < max_daily
    _add(results, "R09_DAILY_QUOTA", "Daily reservation quota", quota_ok,
         "Daily reservation allowance is available." if quota_ok else f"Daily limit reached ({max_daily} reservation{'s' if max_daily != 1 else ''} for this role).", "ACCESS")

    # R10 — time-window exclusivity includes the configured bay handover buffer.
    # Reservation expiry is logical/schedule-based; this is not physical exit verification.
    overlap = False
    clearance_minutes = _int_rule(rules, "EXIT_GRACE_MINUTES", 15) + _int_rule(rules, "CLEARANCE_BUFFER_MINUTES", 15)
    clearance = timedelta(minutes=max(0, clearance_minutes))
    if time_shape_ok and slot_id is not None:
        for item in existing:
            existing_slot = item.get("slotId", item.get("slot_id"))
            status = str(item.get("status", item.get("reservationStatus", item.get("reservation_status", "RESERVED")))).upper()
            other_start = _as_datetime(item.get("startTime", item.get("start_time")))
            other_end = _as_datetime(item.get("endTime", item.get("end_time")))
            if str(existing_slot) == str(slot_id) and status in ACTIVE_RESERVATION_STATES and other_start and other_end:
                if start < other_end + clearance and end + clearance > other_start:
                    overlap = True
                    break
    _add(results, "R10_TEMPORAL_EXCLUSION", "Slot time-window exclusivity", not overlap,
         "No conflicting reservation exists within the configured exit and handover buffer." if not overlap else f"This bay overlaps another reservation or its {clearance_minutes}-minute exit and handover buffer.", "TIME")

    failed = [item for item in results if not item["passed"]]
    return {
        "eligible": len(failed) == 0,
        "checked": len(results),
        "passed": len(results) - len(failed),
        "failed": len(failed),
        "rules": results,
        "summary": "All eligibility checks passed." if not failed else f"Reservation blocked by {len(failed)} of {len(results)} checks.",
        "failureCodes": [item["code"] for item in failed],
    }
