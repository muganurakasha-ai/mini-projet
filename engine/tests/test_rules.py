from datetime import datetime, timedelta, timezone
from parkwise_engine.rules import evaluate_reservation


def valid_payload(**overrides):
    now = datetime.now(timezone.utc)
    payload = {
        "now": now.isoformat(),
        "user": {"userId": 12, "role": "STUDENT", "accountStatus": "ACTIVE"},
        "vehicle": {"vehicleId": 3, "userId": 12, "vehicleType": "TWO_WHEELER", "permitStatus": "ACTIVE", "permitValidUntil": (now.date() + timedelta(days=60)).isoformat()},
        "zone": {"isActive": True, "allowedRoles": ["STUDENT"]},
        "slot": {"slotId": 7, "vehicleType": "TWO_WHEELER", "operationalStatus": "AVAILABLE", "isEvCharging": False},
        "reservation": {"startTime": (now + timedelta(hours=2)).isoformat(), "endTime": (now + timedelta(hours=3)).isoformat()},
        "rules": {}, "existingReservations": [], "unpaidFineTotal": 0, "dailyBookingCount": 0,
    }
    payload.update(overrides)
    return payload


def test_all_ten_rules_pass_for_valid_student():
    result = evaluate_reservation(valid_payload())
    assert result["eligible"] is True
    assert result["checked"] == 10
    assert result["passed"] == 10


def test_rules_do_not_short_circuit_and_collect_multiple_failures():
    p = valid_payload()
    p["user"]["accountStatus"] = "SUSPENDED"
    p["vehicle"]["permitStatus"] = "REVOKED"
    p["zone"]["allowedRoles"] = ["FACULTY"]
    p["unpaidFineTotal"] = 100
    result = evaluate_reservation(p)
    assert result["eligible"] is False
    assert result["checked"] == 10
    assert result["failed"] >= 4


def test_overlapping_reservation_is_blocked():
    p = valid_payload()
    p["existingReservations"] = [{"slotId": 7, "status": "RESERVED", "startTime": p["reservation"]["startTime"], "endTime": p["reservation"]["endTime"]}]
    result = evaluate_reservation(p)
    assert "R10_TEMPORAL_EXCLUSION" in result["failureCodes"]


def test_reservation_after_handover_buffer_is_allowed():
    p = valid_payload()
    start = datetime.fromisoformat(p["reservation"]["startTime"])
    p["existingReservations"] = [{"slotId": 7, "status": "RESERVED", "startTime": (start - timedelta(hours=1, minutes=31)).isoformat(), "endTime": (start - timedelta(minutes=31)).isoformat()}]
    result = evaluate_reservation(p)
    assert "R10_TEMPORAL_EXCLUSION" not in result["failureCodes"]


def test_daily_quota_is_role_sensitive():
    p = valid_payload(dailyBookingCount=1)
    result = evaluate_reservation(p)
    assert "R09_DAILY_QUOTA" in result["failureCodes"]


def test_admin_is_not_blocked_by_daily_quota():
    p = valid_payload(dailyBookingCount=20)
    p["user"]["role"] = "ADMIN"
    p["zone"]["allowedRoles"] = ["STUDENT"]
    result = evaluate_reservation(p)
    assert "R09_DAILY_QUOTA" not in result["failureCodes"]


def test_accessible_bay_requires_approved_campus_access():
    p = valid_payload()
    p["slot"].update({"vehicleType": "TWO_WHEELER", "isAccessible": True})
    result = evaluate_reservation(p)
    assert "R05_VEHICLE_BAY_MATCH" in result["failureCodes"]

    p["user"]["accessibilityApproved"] = True
    result = evaluate_reservation(p)
    assert "R05_VEHICLE_BAY_MATCH" not in result["failureCodes"]


def test_handover_buffer_blocks_adjacent_reservation():
    p = valid_payload()
    start = datetime.fromisoformat(p["reservation"]["startTime"])
    p["existingReservations"] = [{
        "slotId": 7,
        "status": "RESERVED",
        "startTime": (start - timedelta(hours=2)).isoformat(),
        "endTime": (start - timedelta(minutes=20)).isoformat(),
    }]
    result = evaluate_reservation(p)
    assert "R10_TEMPORAL_EXCLUSION" in result["failureCodes"]


def test_reservation_after_full_handover_buffer_is_allowed():
    p = valid_payload()
    start = datetime.fromisoformat(p["reservation"]["startTime"])
    p["existingReservations"] = [{
        "slotId": 7,
        "status": "RESERVED",
        "startTime": (start - timedelta(hours=2)).isoformat(),
        "endTime": (start - timedelta(minutes=31)).isoformat(),
    }]
    result = evaluate_reservation(p)
    assert "R10_TEMPORAL_EXCLUSION" not in result["failureCodes"]


def test_reservation_shorter_than_one_hour_is_rejected():
    p = valid_payload()
    start = datetime.fromisoformat(p["reservation"]["startTime"])
    p["reservation"]["endTime"] = (start + timedelta(minutes=45)).isoformat()
    result = evaluate_reservation(p)
    assert "R08_DURATION_CEILING" in result["failureCodes"]
    rule = next(item for item in result["rules"] if item["code"] == "R08_DURATION_CEILING")
    assert rule["message"] == "A parking reservation must be at least 1 hour."


def test_one_hour_reservation_passes_minimum_duration_rule():
    p = valid_payload()
    start = datetime.fromisoformat(p["reservation"]["startTime"])
    p["reservation"]["endTime"] = (start + timedelta(hours=1)).isoformat()
    result = evaluate_reservation(p)
    assert "R08_DURATION_CEILING" not in result["failureCodes"]
