-- ParkWise: preserve bay history while removing deleted bays from active inventory.
-- Apply once to an existing database before restarting the updated API.
ALTER TABLE parking_slots
  ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER operational_status,
  ADD INDEX idx_slot_archived_zone (is_archived, zone_id);
