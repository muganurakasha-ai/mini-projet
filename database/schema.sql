-- ParkWise CPSRR — MySQL 8.0+ clean installation
-- This script removes only ParkWise tables in the selected schema and recreates them.
-- No sample students, vehicles, bays, reservations or demo events are inserted.
CREATE DATABASE IF NOT EXISTS parkwise_campus CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE parkwise_campus;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS priority_access_events;
DROP TABLE IF EXISTS visitor_requests;
DROP TABLE IF EXISTS priority_vehicle_assignments;
DROP TABLE IF EXISTS zone_capacity_allocations;
DROP TABLE IF EXISTS payment_records;
DROP TABLE IF EXISTS password_reset_requests;
DROP TABLE IF EXISTS notification_deliveries;
DROP TABLE IF EXISTS auth_otp_challenges;
DROP TABLE IF EXISTS reservation_rule_evaluations;
DROP TABLE IF EXISTS gate_events;
DROP TABLE IF EXISTS notifications;
DROP TABLE IF EXISTS audit_logs;
DROP TABLE IF EXISTS violations;
DROP TABLE IF EXISTS reservations;
DROP TABLE IF EXISTS rule_configs;
DROP TABLE IF EXISTS parking_slots;
DROP TABLE IF EXISTS parking_zones;
DROP TABLE IF EXISTS vehicles;
DROP TABLE IF EXISTS institutional_roster;
DROP TABLE IF EXISTS academic_programmes;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

CREATE TABLE users (
  user_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(80) NOT NULL,
  institutional_id VARCHAR(48) NULL,
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL,
  phone VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('STUDENT','FACULTY','PRINCIPAL','VISITOR','ADMIN') NOT NULL DEFAULT 'STUDENT',
  department VARCHAR(100) NULL,
  account_status ENUM('PENDING_APPROVAL','ACTIVE','SUSPENDED','INACTIVE') NOT NULL DEFAULT 'PENDING_APPROVAL',
  must_change_password TINYINT(1) NOT NULL DEFAULT 0,
  accessibility_approved TINYINT(1) NOT NULL DEFAULT 0,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_institutional_id (institutional_id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_phone (phone),
  KEY idx_users_role_status (role, account_status)
) ENGINE=InnoDB;

CREATE TABLE institutional_roster (
  roster_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  institutional_id VARCHAR(48) NOT NULL,
  approved_role ENUM('STUDENT','FACULTY','PRINCIPAL') NOT NULL DEFAULT 'STUDENT',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (roster_id),
  UNIQUE KEY uq_roster_institutional_id (institutional_id),
  KEY idx_roster_role_active (approved_role, is_active),
  CONSTRAINT fk_roster_creator FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE visitor_requests (
  visitor_request_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  host_name VARCHAR(120) NOT NULL,
  visit_purpose VARCHAR(255) NOT NULL,
  visit_date DATE NOT NULL,
  request_status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
  reviewed_by BIGINT UNSIGNED NULL,
  reviewed_at DATETIME NULL,
  review_note VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (visitor_request_id),
  UNIQUE KEY uq_visitor_request_user (user_id),
  KEY idx_visitor_request_status_date (request_status, visit_date),
  CONSTRAINT fk_visitor_request_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_visitor_request_reviewer FOREIGN KEY (reviewed_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE vehicles (
  vehicle_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  registration_number VARCHAR(20) NOT NULL,
  vehicle_type ENUM('TWO_WHEELER','FOUR_WHEELER') NOT NULL,
  make_model VARCHAR(100) NOT NULL,
  colour VARCHAR(40) NULL,
  permit_status ENUM('PENDING','ACTIVE','SUSPENDED','REVOKED','EXPIRED') NOT NULL DEFAULT 'PENDING',
  permit_valid_until DATE NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (vehicle_id),
  UNIQUE KEY uq_vehicle_registration (registration_number),
  KEY idx_vehicle_owner (user_id),
  CONSTRAINT fk_vehicle_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE parking_zones (
  zone_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  zone_code VARCHAR(16) NOT NULL,
  zone_name VARCHAR(100) NOT NULL,
  description VARCHAR(255) NULL,
  allowed_roles JSON NOT NULL,
  zone_type ENUM('STUDENT','FACULTY','PRINCIPAL','VISITOR','MIXED') NOT NULL DEFAULT 'MIXED',
  total_capacity INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  map_x DECIMAL(6,2) NULL,
  map_y DECIMAL(6,2) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (zone_id),
  UNIQUE KEY uq_zone_code (zone_code),
  KEY idx_zone_active (is_active)
) ENGINE=InnoDB;

CREATE TABLE parking_slots (
  slot_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  zone_id BIGINT UNSIGNED NOT NULL,
  slot_number VARCHAR(20) NOT NULL,
  vehicle_type ENUM('TWO_WHEELER','FOUR_WHEELER','ANY') NOT NULL DEFAULT 'ANY',
  reserved_for_role ENUM('STUDENT','FACULTY','PRINCIPAL','VISITOR') NULL,
  operational_status ENUM('AVAILABLE','MAINTENANCE','UNAVAILABLE') NOT NULL DEFAULT 'AVAILABLE',
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  is_accessible TINYINT(1) NOT NULL DEFAULT 0,
  is_covered TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (slot_id),
  UNIQUE KEY uq_slot_number (slot_number),
  KEY idx_slot_zone_status (zone_id, operational_status),
  KEY idx_slot_archived_zone (is_archived, zone_id),
  KEY idx_slot_role_type (reserved_for_role, vehicle_type, operational_status),
  CONSTRAINT fk_slot_zone FOREIGN KEY (zone_id) REFERENCES parking_zones(zone_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE zone_capacity_allocations (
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

CREATE TABLE rule_configs (
  rule_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  rule_key VARCHAR(64) NOT NULL,
  rule_name VARCHAR(120) NOT NULL,
  description VARCHAR(500) NOT NULL,
  rule_value VARCHAR(100) NOT NULL,
  data_type ENUM('INTEGER','DECIMAL','BOOLEAN','STRING') NOT NULL DEFAULT 'INTEGER',
  category ENUM('ACCESS','TIME','FINANCIAL','OPERATIONS') NOT NULL DEFAULT 'OPERATIONS',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_by BIGINT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (rule_id),
  UNIQUE KEY uq_rule_key (rule_key),
  CONSTRAINT fk_rule_updater FOREIGN KEY (updated_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE reservations (
  reservation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_code VARCHAR(32) NOT NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  vehicle_id BIGINT UNSIGNED NOT NULL,
  slot_id BIGINT UNSIGNED NOT NULL,
  start_time DATETIME NOT NULL,
  end_time DATETIME NOT NULL,
  status ENUM('RESERVED','OCCUPIED','EXIT_DECLARED','COMPLETED','CANCELLED','CANCELLED_NO_SHOW','EXPIRED') NOT NULL DEFAULT 'RESERVED',
  qr_token CHAR(64) NULL,
  checkin_time DATETIME NULL,
  exit_declared_at DATETIME NULL,
  checkout_time DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cancelled_at DATETIME NULL,
  cancellation_reason VARCHAR(255) NULL,
  PRIMARY KEY (reservation_id),
  UNIQUE KEY uq_reservation_code (reservation_code),
  UNIQUE KEY uq_reservation_qr (qr_token),
  KEY idx_reservation_slot_window (slot_id, status, start_time, end_time),
  KEY idx_reservation_user_date (user_id, start_time, status),
  KEY idx_reservation_status_start (status, start_time),
  CONSTRAINT fk_res_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_res_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
  CONSTRAINT fk_res_slot FOREIGN KEY (slot_id) REFERENCES parking_slots(slot_id) ON DELETE RESTRICT,
  CONSTRAINT chk_res_time CHECK (end_time > start_time)
) ENGINE=InnoDB;

CREATE TABLE reservation_rule_evaluations (
  evaluation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_id BIGINT UNSIGNED NULL,
  user_id BIGINT UNSIGNED NOT NULL,
  request_payload JSON NOT NULL,
  rule_results JSON NOT NULL,
  eligible TINYINT(1) NOT NULL,
  decision_summary VARCHAR(500) NOT NULL,
  evaluated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (evaluation_id),
  KEY idx_eval_user_time (user_id, evaluated_at),
  CONSTRAINT fk_eval_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id) ON DELETE SET NULL,
  CONSTRAINT fk_eval_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE violations (
  violation_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  vehicle_id BIGINT UNSIGNED NULL,
  reservation_id BIGINT UNSIGNED NULL,
  violation_type ENUM('OVERSTAY','NO_SHOW','UNAUTHORIZED_ZONE','UNAUTHORIZED_VEHICLE','INVALID_PERMIT','REPEATED_NO_SHOW') NOT NULL,
  fine_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  payment_status ENUM('UNPAID','PAID','WAIVED') NOT NULL DEFAULT 'UNPAID',
  description VARCHAR(500) NOT NULL,
  receipt_number VARCHAR(32) NULL,
  assessed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  settled_at DATETIME NULL,
  PRIMARY KEY (violation_id),
  KEY idx_violation_user_status (user_id, payment_status),
  CONSTRAINT fk_violation_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_violation_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE SET NULL,
  CONSTRAINT fk_violation_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id) ON DELETE SET NULL,
  CONSTRAINT chk_violation_amount CHECK (fine_amount >= 0)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  notification_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(140) NOT NULL,
  message VARCHAR(500) NOT NULL,
  notification_type ENUM('BOOKING','REMINDER','WARNING','PAYMENT','SYSTEM','SECURITY','ACCESS') NOT NULL DEFAULT 'SYSTEM',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (notification_id),
  KEY idx_notification_user_read (user_id, is_read, created_at),
  CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE notification_deliveries (
  delivery_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  notification_id BIGINT UNSIGNED NOT NULL,
  channel ENUM('SMS','EMAIL') NOT NULL,
  destination VARCHAR(180) NOT NULL,
  provider_message_id VARCHAR(120) NULL,
  delivery_status ENUM('QUEUED','SENT','FAILED') NOT NULL DEFAULT 'QUEUED',
  error_message VARCHAR(500) NULL,
  attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
  last_attempt_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (delivery_id),
  KEY idx_delivery_status (delivery_status, created_at),
  CONSTRAINT fk_delivery_notification FOREIGN KEY (notification_id) REFERENCES notifications(notification_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE gate_events (
  gate_event_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_id BIGINT UNSIGNED NULL,
  priority_assignment_id BIGINT UNSIGNED NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  event_type ENUM('LOOKUP','CHECK_IN','PRIORITY_ENTRY','EXIT_DECLARED','DENIED') NOT NULL,
  scanned_value VARCHAR(100) NULL,
  result VARCHAR(24) NOT NULL,
  notes VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (gate_event_id),
  KEY idx_gate_event_time (created_at, event_type),
  CONSTRAINT fk_gate_reservation FOREIGN KEY (reservation_id) REFERENCES reservations(reservation_id) ON DELETE SET NULL,
  CONSTRAINT fk_gate_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE priority_vehicle_assignments (
  assignment_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  vehicle_id BIGINT UNSIGNED NOT NULL,
  slot_id BIGINT UNSIGNED NOT NULL,
  qr_token CHAR(64) NOT NULL,
  access_code VARCHAR(32) NOT NULL,
  valid_from DATE NOT NULL,
  valid_until DATE NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revoked_at DATETIME NULL,
  revoke_reason VARCHAR(255) NULL,
  PRIMARY KEY (assignment_id),
  UNIQUE KEY uq_priority_vehicle (vehicle_id),
  UNIQUE KEY uq_priority_token (qr_token),
  UNIQUE KEY uq_priority_access_code (access_code),
  KEY idx_priority_active_slot (slot_id, is_active),
  CONSTRAINT fk_priority_user FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_priority_vehicle FOREIGN KEY (vehicle_id) REFERENCES vehicles(vehicle_id) ON DELETE RESTRICT,
  CONSTRAINT fk_priority_slot FOREIGN KEY (slot_id) REFERENCES parking_slots(slot_id) ON DELETE RESTRICT,
  CONSTRAINT fk_priority_creator FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE priority_access_events (
  event_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  assignment_id BIGINT UNSIGNED NOT NULL,
  event_type ENUM('PASS_VALIDATED','ENTRY_RECORDED','PASS_REVOKED','DENIED') NOT NULL,
  actor_user_id BIGINT UNSIGNED NULL,
  event_details JSON NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id),
  KEY idx_priority_event_time (assignment_id, created_at),
  CONSTRAINT fk_priority_event_assignment FOREIGN KEY (assignment_id) REFERENCES priority_vehicle_assignments(assignment_id) ON DELETE RESTRICT,
  CONSTRAINT fk_priority_event_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;



CREATE TABLE audit_logs (
  audit_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  actor_user_id BIGINT UNSIGNED NULL,
  action_type VARCHAR(60) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(64) NULL,
  verdict ENUM('SUCCESS','BLOCKED','OVERRIDE','INFO') NOT NULL DEFAULT 'INFO',
  ip_address VARCHAR(45) NOT NULL DEFAULT '127.0.0.1',
  details JSON NULL,
  previous_hash CHAR(64) NULL,
  event_hash CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (audit_id),
  KEY idx_audit_created (created_at),
  KEY idx_audit_entity (entity_type, entity_id),
  CONSTRAINT fk_audit_actor FOREIGN KEY (actor_user_id) REFERENCES users(user_id) ON DELETE SET NULL
) ENGINE=InnoDB;

DELIMITER $$
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_logs
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AUDIT_IMMUTABLE: audit records cannot be updated';
END$$
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs
FOR EACH ROW BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'AUDIT_IMMUTABLE: audit records cannot be deleted';
END$$
DELIMITER ;

-- Configurable eligibility and time-window policies only. No demo users or parking records.

INSERT INTO rule_configs (rule_key, rule_name, description, rule_value, data_type, category) VALUES
('MAX_ADVANCE_BOOKING_HOURS','Advance booking window','Maximum number of hours before a reservation may begin.','48','INTEGER','TIME'),
('PAST_START_TOLERANCE_MINUTES','Past-start tolerance','Tolerance for a reservation start close to the current time.','15','INTEGER','TIME'),
('MAX_DURATION_STUDENT_MINUTES','Student session limit','Maximum continuous booking length for students.','240','INTEGER','TIME'),
('MAX_DURATION_FACULTY_MINUTES','Faculty session limit','Maximum continuous booking length for faculty.','600','INTEGER','TIME'),
('MAX_DURATION_PRINCIPAL_MINUTES','Principal session limit','Maximum continuous booking length for principal priority access.','720','INTEGER','TIME'),
('MAX_DURATION_VISITOR_MINUTES','Visitor session limit','Maximum continuous booking length for visitors.','360','INTEGER','TIME'),
('MAX_DAILY_STUDENT_BOOKINGS','Student daily quota','Maximum reservations a student may create each day.','1','INTEGER','ACCESS'),
('MAX_DAILY_FACULTY_BOOKINGS','Faculty daily quota','Maximum reservations a faculty member may create each day.','3','INTEGER','ACCESS'),
('MAX_DAILY_PRINCIPAL_BOOKINGS','Principal daily quota','Maximum reservations a principal may create each day.','3','INTEGER','ACCESS'),
('MAX_DAILY_VISITOR_BOOKINGS','Visitor daily quota','Maximum reservations a visitor may create each day.','2','INTEGER','ACCESS'),
('MAX_UNPAID_FINE','Outstanding fine threshold','Reservation is blocked when unpaid fine total exceeds this amount.','0','DECIMAL','FINANCIAL'),
('ARRIVAL_GRACE_MINUTES','Arrival grace period','Minutes after reservation start during which entry remains valid.','15','INTEGER','OPERATIONS'),
('EARLY_ARRIVAL_MINUTES','Early arrival window','Minutes before reservation start when entry opens.','30','INTEGER','OPERATIONS'),
('EXIT_GRACE_MINUTES','Exit declaration grace','Minutes after reservation end before the time-window record is closed.','15','INTEGER','OPERATIONS'),
('CLEARANCE_BUFFER_MINUTES','Bay handover buffer','Buffer after the exit grace before the next reservation may start.','15','INTEGER','OPERATIONS'),
('NO_SHOW_FINE','No-show fine','Optional fine assessed when a customer misses the reservation arrival window.','0','DECIMAL','FINANCIAL'),
('ENABLE_DAILY_QUOTA','Enable daily quotas','Whether daily role quotas are enforced.','true','BOOLEAN','ACCESS');
