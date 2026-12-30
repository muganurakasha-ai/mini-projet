-- ParkWise incremental migration: multi-programme student register.
-- Safe to re-run against MySQL 8: each table/column/index/constraint is checked first.
-- Back up parkwise_campus before applying. Do NOT rerun the destructive clean-install schema.

USE parkwise_campus;

CREATE TABLE IF NOT EXISTS academic_programmes (
  programme_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  programme_code VARCHAR(24) NOT NULL,
  programme_name VARCHAR(120) NOT NULL,
  qualification_type ENUM('UG','PG','DIPLOMA','OTHER') NOT NULL DEFAULT 'UG',
  department VARCHAR(120) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (programme_id),
  UNIQUE KEY uq_academic_programme_code (programme_code),
  KEY idx_academic_programme_active (is_active, programme_code)
) ENGINE=InnoDB;

-- Add each roster column only if it is not already present.
SET @has_col = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='programme_id');
SET @ddl = IF(@has_col=0, 'ALTER TABLE institutional_roster ADD COLUMN programme_id BIGINT UNSIGNED NULL AFTER department', 'SELECT 1');
PREPARE pw_stmt FROM @ddl; EXECUTE pw_stmt; DEALLOCATE PREPARE pw_stmt;

SET @has_col = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='admission_year');
SET @ddl = IF(@has_col=0, 'ALTER TABLE institutional_roster ADD COLUMN admission_year SMALLINT UNSIGNED NULL AFTER programme_id', 'SELECT 1');
PREPARE pw_stmt FROM @ddl; EXECUTE pw_stmt; DEALLOCATE PREPARE pw_stmt;

SET @has_col = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='current_semester');
SET @ddl = IF(@has_col=0, 'ALTER TABLE institutional_roster ADD COLUMN current_semester TINYINT UNSIGNED NULL AFTER admission_year', 'SELECT 1');
PREPARE pw_stmt FROM @ddl; EXECUTE pw_stmt; DEALLOCATE PREPARE pw_stmt;

SET @has_col = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND column_name='section');
SET @ddl = IF(@has_col=0, 'ALTER TABLE institutional_roster ADD COLUMN section VARCHAR(24) NULL AFTER current_semester', 'SELECT 1');
PREPARE pw_stmt FROM @ddl; EXECUTE pw_stmt; DEALLOCATE PREPARE pw_stmt;

-- Add index only when missing.
SET @has_idx = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema=DATABASE() AND table_name='institutional_roster' AND index_name='idx_roster_programme_batch');
SET @ddl = IF(@has_idx=0, 'ALTER TABLE institutional_roster ADD KEY idx_roster_programme_batch (programme_id, admission_year, current_semester, is_active)', 'SELECT 1');
PREPARE pw_stmt FROM @ddl; EXECUTE pw_stmt; DEALLOCATE PREPARE pw_stmt;

-- Add programme foreign key only when missing.
SET @has_fk = (SELECT COUNT(*) FROM information_schema.referential_constraints WHERE constraint_schema=DATABASE() AND table_name='institutional_roster' AND constraint_name='fk_roster_programme');
SET @ddl = IF(@has_fk=0, 'ALTER TABLE institutional_roster ADD CONSTRAINT fk_roster_programme FOREIGN KEY (programme_id) REFERENCES academic_programmes(programme_id) ON DELETE SET NULL', 'SELECT 1');
PREPARE pw_stmt FROM @ddl; EXECUTE pw_stmt; DEALLOCATE PREPARE pw_stmt;

-- Seed only the programme codes supplied by the campus so far. New official
-- codes are added automatically by the roster CSV importer. BSE's full name is
-- deliberately not guessed; the official CSV can provide it.
INSERT INTO academic_programmes (programme_code, programme_name, qualification_type)
VALUES
  ('BBA','BBA','UG'),
  ('BCA','BCA','UG'),
  ('BSE','BSE','UG'),
  ('ARCH','ARCH','UG'),
  ('CS','CS','UG'),
  ('EC','EC','UG'),
  ('EEE','EEE','UG'),
  ('DIPLOMA','Diploma','DIPLOMA')
ON DUPLICATE KEY UPDATE programme_name=VALUES(programme_name), is_active=1;

-- Existing roster records are retained. Import the official campus CSV to
-- attach programme, admission-year, semester and section metadata.
