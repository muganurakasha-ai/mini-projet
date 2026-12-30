# ParkWise multi-programme student register

ParkWise does not generate or scrape real student USNs. The institution's authorized ERP/academic office must provide the official active student register.

## CSV columns

Required: `usn`, `full_name`, `programme_code`.

Optional: `official_email`, `phone`, `programme_name`, `admission_year`, `semester`, `section`, `department`.

Example header:

```csv
usn,full_name,official_email,phone,programme_code,programme_name,admission_year,semester,section,department
```

Programme codes supplied so far are seeded as editable labels: BBA, BCA, BSE, ARCH, CS, EC, EEE and DIPLOMA. Any additional programme code in the CSV is automatically added to `academic_programmes` during import.

## Registration rule

A student must provide an active USN/roll number already present in `institutional_roster`. ParkWise also matches the student's full name and, where present, the official email and contact phone against the campus register. When a valid student record matches, the account is activated and the student is signed in immediately; individual admin activation is not required. Visitor registrations remain subject to campus review.

**Security note:** Since SMS OTP/email verification is intentionally disabled, a USN is an identifier and not proof of ownership. For stronger protection, the college should include its official email and/or registered phone in the roster and distribute access through official student channels. ParkWise does not claim to verify ownership of an unverified contact number.

## Import steps

1. Ask the college academic office/ERP administrator for the current official student register.
2. Export it to CSV and map its columns to the template.
3. In Admin → Campus Directory, choose **CSV template** to download the header or **Import student CSV** to upload the official file.
4. Import supports up to 1,000 rows per file. Split larger files into multiple imports.
5. Duplicate USNs inside one file are rejected. Existing USNs are updated; new USNs are inserted. The whole file is imported transactionally.

Run `database/migrations/2026-11-22-academic-programmes-roster.sql` once before launching this code on an existing ParkWise database. Do not rerun `database/schema.sql` over an existing installation.
