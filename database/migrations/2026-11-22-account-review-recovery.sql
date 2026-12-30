-- ParkWise 4.3 migration: move identity activation and password recovery to campus administration.
-- Safe migration for an already-created ParkWise database. It does not delete user, vehicle,
-- reservation, payment, notification or audit records. Back up before applying any migration.
USE parkwise_campus;

CREATE TABLE IF NOT EXISTS password_reset_requests (
  request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  request_status ENUM('PENDING','ISSUED','REJECTED') NOT NULL DEFAULT 'PENDING',
  requested_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  review_note VARCHAR(500) NULL,
  PRIMARY KEY (request_id),
  KEY idx_password_reset_user_status (user_id, request_status, requested_at),
  KEY idx_password_reset_status_date (request_status, requested_at),
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_password_reset_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Existing accounts that were waiting for the retired verification flow move to manual review.
UPDATE users SET account_status='PENDING_APPROVAL' WHERE user_id > 0 AND account_status='PENDING_VERIFICATION';

-- The old field and table have no role in ParkWise 4.3. The table held only short-lived
-- sign-in challenges, not user, vehicle, reservation or audit history.
ALTER TABLE users MODIFY account_status ENUM('PENDING_APPROVAL','ACTIVE','SUSPENDED','INACTIVE') NOT NULL DEFAULT 'PENDING_APPROVAL';
SET @parkwise_has_phone_verified_at = (
  SELECT COUNT(*) FROM information_schema.columns
  WHERE table_schema=DATABASE() AND table_name='users' AND column_name='phone_verified_at'
);
SET @parkwise_drop_phone_verified_sql = IF(
  @parkwise_has_phone_verified_at > 0,
  'ALTER TABLE users DROP COLUMN phone_verified_at',
  'SELECT 1'
);
PREPARE parkwise_drop_phone_verified_stmt FROM @parkwise_drop_phone_verified_sql;
EXECUTE parkwise_drop_phone_verified_stmt;
DEALLOCATE PREPARE parkwise_drop_phone_verified_stmt;
DROP TABLE IF EXISTS auth_otp_challenges;

-- The API and web app use the password_reset_requests queue for administrator-assisted recovery.
