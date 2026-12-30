"""Rule-aware free parking bay ranking without price or distance inputs."""
from __future__ import annotations
from typing import Any


def rank_slots(slots: list[dict[str, Any]], preferences: dict[str, Any] | None = None) -> list[dict[str, Any]]:
    preferences = preferences or {}
    role = str(preferences.get("role", "STUDENT")).upper()
    vehicle_type = str(preferences.get("vehicleType", "")).upper()
    ranked: list[dict[str, Any]] = []
    for source in slots:
        slot = dict(source)
        bay_role = str(slot.get("reservedForRole", slot.get("reserved_for_role", "")) or "").upper()
        bay_type = str(slot.get("vehicleType", slot.get("vehicle_type", "ANY"))).upper()
        compatible = bay_type in {"ANY", vehicle_type} and (not bay_role or bay_role == role)
        if not compatible:
            continue
        reasons = ["Vehicle category matches"]
        if bay_role:
            reasons.append(f"Allocated for {role.lower()} capacity")
        if bool(slot.get("isAccessible", slot.get("is_accessible", False))):
            reasons.append("Accessible bay")
        slot["recommendationScore"] = 100.0 if bay_role == role else 95.0
        slot["recommendationReasons"] = reasons
        ranked.append(slot)
    ranked.sort(key=lambda item: (0 if item.get("reservedForRole", item.get("reserved_for_role")) == role else 1,
                                  str(item.get("slotNumber", item.get("slot_number", "")))))
    for index, item in enumerate(ranked, 1):
        item["recommendationRank"] = index
    return ranked
