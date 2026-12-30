from parkwise_engine.ranking import rank_slots


def test_ranker_uses_role_and_vehicle_compatibility_without_price_or_distance():
    result = rank_slots([
        {"slotId": 1, "slotNumber": "Z-02", "vehicleType": "TWO_WHEELER", "reservedForRole": "STUDENT"},
        {"slotId": 2, "slotNumber": "Z-01", "vehicleType": "TWO_WHEELER", "reservedForRole": None},
        {"slotId": 3, "slotNumber": "Z-03", "vehicleType": "FOUR_WHEELER", "reservedForRole": "STUDENT"},
        {"slotId": 4, "slotNumber": "Z-04", "vehicleType": "TWO_WHEELER", "reservedForRole": "FACULTY"},
    ], {"role": "STUDENT", "vehicleType": "TWO_WHEELER"})
    assert [row["slotId"] for row in result] == [1, 2]
    assert result[0]["recommendationRank"] == 1
    assert result[1]["recommendationRank"] == 2
    assert "recommendationReasons" in result[0]
