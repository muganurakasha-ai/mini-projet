# ParkWise 4.4 database setup and upgrade

## New database

For a brand-new empty database only, execute `database/schema.sql`. It is a destructive clean-install script that drops and recreates ParkWise tables. Never execute it over records you want to keep.

## Existing database from the original OTP-era project

1. Back up `parkwise_campus` first.
2. Run `database/migrations/2026-11-22-account-review-recovery.sql`. It creates the administrator-assisted password reset queue, transitions legacy `PENDING_VERIFICATION` accounts to `PENDING_APPROVAL`, and removes retired OTP structures. The update uses `user_id > 0` to work with MySQL Workbench Safe Update Mode.
3. Run `database/migrations/2026-11-22-academic-programmes-roster.sql`. It adds the programme catalogue and programme/batch/semester/section metadata to the institutional roster. It checks schema metadata before adding columns, indexes and the foreign key.
4. Restart ParkWise and verify `http://localhost:4000/api/v1/health`.

Both migration scripts target `parkwise_campus`. If `MYSQL_DATABASE` is different, edit the `USE` statement before running them. The programme migration is safe to rerun. The account migration is also designed to tolerate the already-created reset table and already-removed OTP artifacts. Keep a backup regardless.

## Already upgraded database

If `password_reset_requests`, `academic_programmes` and the roster columns `programme_id`, `admission_year`, `current_semester`, and `section` already exist, do not run migrations again. Check with `SHOW TABLES` and `SHOW COLUMNS FROM institutional_roster`.

## Official student data

The project ships `student_roster_template.csv`, which contains headers only. Get the real active-student export from the campus ERP/academic office. Import it through Admin → Campus Directory → Import Student CSV. ParkWise does not invent, scrape or include personal student records.
