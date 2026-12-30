-- ParkWise operations / free-parking / generated-bay migration
-- MySQL 8.0+. Apply once to the existing parkwise_campus database.
-- BACK UP THE DATABASE FIRST. This migration preserves users, vehicles,
-- reservations, QR tokens, gate events, notifications and audit rows.
-- It removes only obsolete parking-payment/reset-request structures and columns.

USE parkwise_campus;

DELIMITER $$
DROP PROCEDURE IF EXISTS pw_apply_free_parking_update$$
CREATE PROCEDURE pw_apply_free_parking_update()
BEGIN
  DECLARE has_col INT DEFAULT 0;
  DECLARE has_constraint INT DEFAULT 0;
  DECLARE has_index INT DEFAULT 0;

  -- The role allocation is stored on generated bays, not inferred manually.
  SELECT COUNT(*) INTO has_col FROM information_schema.columns
   WHERE table_schema=DATABASE() AND table_name='parking_slots' AND column_name='reserved_for_role';
  IF has_col=0 THEN
    ALTER TABLE parking_slots ADD COLUMN reserved_for_role ENUM('STUDENT','FACULTY','PRINCIPAL','VISITOR') NULL AFTER vehicle_type;
  END IF;

  -- The institutional register stores only the identifier and account category.
  -- Students use USNs/roll numbers; faculty and principals use employee IDs.
  -- Personal contact and department details are entered by the account owner.
  SELECT COUNT(*) INTO has_constraint FROM information_schema.table_constraints
   WHERE constraint_schema=DATABASE() AND table_name='institutional_roster'
     AND constraint_name='fk_roster_programme' AND constraint_type='FOREIGN KEY';
  IF has_constraint>0 THEN ALTER TABLE institutional_roster DROP FOREIGN KEY fk_roster_programme; END IF;

  SELECT COUNT(*) INTO has_index FROM information_schema.statistics
   WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND index_name='idx_roster_programme_batch';
  IF has_index>0 THEN ALTER TABLE institutional_roster DROP INDEX idx_roster_programme_batch; END IF;

  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='programme_id';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN programme_id; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='admission_year';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN admission_year; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='current_semester';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN current_semester; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='section';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN section; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='full_name';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN full_name; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='official_email';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN official_email; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='phone';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN phone; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='department';
  IF has_col>0 THEN ALTER TABLE institutional_roster DROP COLUMN department; END IF;
  ALTER TABLE institutional_roster MODIFY COLUMN approved_role ENUM('STUDENT','FACULTY','PRINCIPAL') NOT NULL DEFAULT 'STUDENT';
  DROP TABLE IF EXISTS academic_programmes;

  -- Migrate legacy vehicle category labels before narrowing the enum.
  UPDATE vehicles SET vehicle_type='FOUR_WHEELER'
   WHERE vehicle_id > 0 AND vehicle_type IN ('ELECTRIC_VEHICLE','ACCESSIBLE');
  ALTER TABLE vehicles MODIFY COLUMN vehicle_type ENUM('TWO_WHEELER','FOUR_WHEELER') NOT NULL;

  -- An old ACCESSIBLE slot retains its special accessibility flag while its
  -- vehicle category becomes ANY; EV-labelled bays become four-wheeler bays.
  UPDATE parking_slots SET is_accessible=1,vehicle_type='ANY'
   WHERE slot_id > 0 AND vehicle_type='ACCESSIBLE';
  UPDATE parking_slots SET vehicle_type='FOUR_WHEELER'
   WHERE slot_id > 0 AND vehicle_type='ELECTRIC_VEHICLE';
  ALTER TABLE parking_slots
    MODIFY COLUMN vehicle_type ENUM('TWO_WHEELER','FOUR_WHEELER','ANY') NOT NULL DEFAULT 'ANY';

  -- Remove the old EV-charging / distance / price attributes from bays.
  SELECT COUNT(*) INTO has_col FROM information_schema.columns
   WHERE table_schema=DATABASE() AND table_name='parking_slots' AND column_name='is_ev_charging';
  IF has_col>0 THEN ALTER TABLE parking_slots DROP COLUMN is_ev_charging; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns
   WHERE table_schema=DATABASE() AND table_name='parking_slots' AND column_name='distance_meters';
  IF has_col>0 THEN ALTER TABLE parking_slots DROP COLUMN distance_meters; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns
   WHERE table_schema=DATABASE() AND table_name='parking_slots' AND column_name='hourly_rate';
  IF has_col>0 THEN ALTER TABLE parking_slots DROP COLUMN hourly_rate; END IF;

  -- Remove legacy EV zone classification; zones are access-role/capacity areas.
  UPDATE parking_zones SET zone_type='MIXED'
   WHERE zone_id > 0 AND zone_type IN ('EV','ACCESSIBLE');
  ALTER TABLE parking_zones
    MODIFY COLUMN zone_type ENUM('STUDENT','FACULTY','PRINCIPAL','VISITOR','MIXED') NOT NULL DEFAULT 'MIXED';

  -- Existing pending-payment rows become ordinary free reservations.
  UPDATE reservations SET status='RESERVED'
   WHERE reservation_id > 0 AND status='PENDING_PAYMENT';

  SELECT COUNT(*) INTO has_constraint FROM information_schema.table_constraints
   WHERE constraint_schema=DATABASE() AND table_name='reservations'
     AND constraint_name='chk_res_amount' AND constraint_type='CHECK';
  IF has_constraint>0 THEN ALTER TABLE reservations DROP CHECK chk_res_amount; END IF;

  SELECT COUNT(*) INTO has_col FROM information_schema.columns
   WHERE table_schema=DATABASE() AND table_name='reservations' AND column_name='hourly_rate';
  IF has_col>0 THEN ALTER TABLE reservations DROP COLUMN hourly_rate; END IF;
  SELECT COUNT(*) INTO has_col FROM information_schema.columns
   WHERE table_schema=DATABASE() AND table_name='reservations' AND column_name='total_amount';
  IF has_col>0 THEN ALTER TABLE reservations DROP COLUMN total_amount; END IF;
  ALTER TABLE reservations
    MODIFY COLUMN status ENUM('RESERVED','OCCUPIED','EXIT_DECLARED','COMPLETED','CANCELLED','CANCELLED_NO_SHOW','EXPIRED') NOT NULL DEFAULT 'RESERVED';

  -- A supporting index for role/type allocation and availability lookup.
  SELECT COUNT(*) INTO has_col FROM information_schema.statistics
   WHERE table_schema=DATABASE() AND table_name='parking_slots' AND index_name='idx_slot_role_type';
  IF has_col=0 THEN
    ALTER TABLE parking_slots ADD KEY idx_slot_role_type (reserved_for_role,vehicle_type,operational_status);
  END IF;

  -- No per-user reset approval queue or paid reservation ledger is used.
  DROP TABLE IF EXISTS payment_records;
  DROP TABLE IF EXISTS password_reset_requests;
  DELETE FROM rule_configs WHERE rule_id > 0 AND rule_key='PENDING_PAYMENT_MINUTES';
END$$
DELIMITER ;

CALL pw_apply_free_parking_update();
DROP PROCEDURE IF EXISTS pw_apply_free_parking_update;

CREATE TABLE IF NOT EXISTS zone_capacity_allocations (
  allocation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  zone_id BIGINT UNSIGNED NOT NULL,
  account_role ENUM('STUDENT','FACULTY','PRINCIPAL','VISITOR') NOT NULL,
  vehicle_type ENUM('TWO_WHEELER','FOUR_WHEELER') NOT NULL,
  slot_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (allocation_id),
  UNIQUE KEY uq_zone_role_vehicle (zone_id,account_role,vehicle_type),
  CONSTRAINT fk_capacity_zone FOREIGN KEY (zone_id) REFERENCES parking_zones(zone_id) ON DELETE CASCADE,
  CONSTRAINT chk_capacity_count CHECK (slot_count >= 0)
) ENGINE=InnoDB;

-- Backfill allocation totals from any existing role-specific generated bays.
INSERT IGNORE INTO zone_capacity_allocations (zone_id,account_role,vehicle_type,slot_count)
SELECT zone_id,reserved_for_role,vehicle_type,COUNT(*)
FROM parking_slots
WHERE reserved_for_role IS NOT NULL AND vehicle_type IN ('TWO_WHEELER','FOUR_WHEELER')
GROUP BY zone_id,reserved_for_role,vehicle_type;

SELECT 'ParkWise free-parking migration completed' AS result,
       (SELECT COUNT(*) FROM zone_capacity_allocations) AS capacityAllocationRows,
       (SELECT COUNT(*) FROM reservations) AS preservedReservations,
       (SELECT COUNT(*) FROM users) AS preservedUsers;
