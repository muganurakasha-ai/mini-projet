# ParkWise Logical ER Diagram

```mermaid
erDiagram
  USERS ||--o{ VEHICLES : owns
  USERS ||--o{ RESERVATIONS : creates
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ VIOLATIONS : receives
  USERS ||--o{ AUDIT_LOGS : acts_in
  USERS ||--o{ GATE_EVENTS : operates
  USERS ||--o{ VISITOR_REQUESTS : submits
  USERS ||--o{ PRIORITY_VEHICLE_ASSIGNMENTS : assigned
  USERS ||--o{ PASSWORD_RESET_REQUESTS : requests
  USERS ||--o{ INSTITUTIONAL_ROSTER : maintains
  PARKING_ZONES ||--o{ PARKING_SLOTS : contains
  PARKING_SLOTS ||--o{ RESERVATIONS : allocated_to
  PARKING_SLOTS ||--o{ PRIORITY_VEHICLE_ASSIGNMENTS : dedicated_to
  VEHICLES ||--o{ RESERVATIONS : used_for
  VEHICLES ||--o{ PRIORITY_VEHICLE_ASSIGNMENTS : assigned
  RESERVATIONS ||--o{ RESERVATION_RULE_EVALUATIONS : evaluated
  RESERVATIONS ||--o{ GATE_EVENTS : tracked
  RESERVATIONS ||--o{ VIOLATIONS : may_generate
  RESERVATIONS ||--o{ PAYMENT_RECORDS : charged
  PRIORITY_VEHICLE_ASSIGNMENTS ||--o{ PRIORITY_ACCESS_EVENTS : logs
  USERS ||--o{ RULE_CONFIGS : updates

  USERS {
    bigint user_id PK
    varchar username UK
    varchar institutional_id UK
    varchar full_name
    varchar email UK
    varchar phone UK
    enum role
    enum account_status
    boolean must_change_password
  }
  INSTITUTIONAL_ROSTER {
    bigint roster_id PK
    varchar institutional_id UK
    varchar full_name
    varchar official_email
    varchar phone
    enum approved_role
    boolean is_active
  }
  VISITOR_REQUESTS {
    bigint visitor_request_id PK
    bigint user_id FK
    varchar host_name
    varchar visit_purpose
    date visit_date
    enum request_status
  }
  VEHICLES {
    bigint vehicle_id PK
    bigint user_id FK
    varchar registration_number UK
    enum vehicle_type
    enum permit_status
    date permit_valid_until
  }
  PARKING_ZONES {
    bigint zone_id PK
    varchar zone_code UK
    varchar zone_name
    json allowed_roles
    enum zone_type
    int total_capacity
    boolean is_active
  }
  PARKING_SLOTS {
    bigint slot_id PK
    bigint zone_id FK
    varchar slot_number UK
    enum vehicle_type
    enum operational_status
    decimal hourly_rate
    boolean is_accessible
    boolean is_ev_charging
  }
  RULE_CONFIGS {
    bigint rule_id PK
    varchar rule_key UK
    varchar rule_value
    enum data_type
    enum category
  }
  RESERVATIONS {
    bigint reservation_id PK
    varchar reservation_code UK
    bigint user_id FK
    bigint vehicle_id FK
    bigint slot_id FK
    datetime start_time
    datetime end_time
    enum status
    char qr_token UK
    datetime exit_declared_at
    datetime checkout_time
  }
  RESERVATION_RULE_EVALUATIONS {
    bigint evaluation_id PK
    bigint reservation_id FK
    bigint user_id FK
    json rule_results
    boolean eligible
    datetime evaluated_at
  }
  PRIORITY_VEHICLE_ASSIGNMENTS {
    bigint assignment_id PK
    bigint user_id FK
    bigint vehicle_id FK
    bigint slot_id FK
    char qr_token UK
    varchar access_code UK
    date valid_from
    date valid_until
    boolean is_active
  }
  GATE_EVENTS {
    bigint gate_event_id PK
    bigint reservation_id FK
    bigint priority_assignment_id
    bigint actor_user_id FK
    enum event_type
    varchar scanned_value
  }
  PRIORITY_ACCESS_EVENTS {
    bigint event_id PK
    bigint assignment_id FK
    enum event_type
    json event_details
  }
  NOTIFICATIONS {
    bigint notification_id PK
    bigint user_id FK
    varchar title
    varchar message
    boolean is_read
  }
  VIOLATIONS {
    bigint violation_id PK
    bigint user_id FK
    bigint vehicle_id FK
    bigint reservation_id FK
    enum violation_type
    decimal fine_amount
    enum payment_status
  }
  PAYMENT_RECORDS {
    bigint payment_id PK
    bigint reservation_id FK
    bigint user_id FK
    varchar provider_order_id UK
    varchar provider_payment_id UK
    decimal amount
    enum payment_status
  }
  PASSWORD_RESET_REQUESTS {
    bigint request_id PK
    bigint user_id FK
    enum request_status
    datetime requested_at
    bigint reviewed_by FK
    datetime reviewed_at
    varchar review_note
  }

  AUDIT_LOGS {
    bigint audit_id PK
    bigint actor_user_id FK
    varchar action_type
    varchar entity_type
    varchar entity_id
    char previous_hash
    char event_hash
  }
```

## Normalization and integrity notes

- Identity, institutional roster, vehicle, zone and bay records are separated so shared attributes are not duplicated in reservations.
- Reservation rows reference user, vehicle and bay by foreign key; rule evaluation is stored separately to preserve the decision trail.
- Faculty/Principal direct-entry allocation is a separate entity from ordinary timed reservations because the bay is dedicated to a verified role/vehicle assignment.
- Rules, rates, notifications, gate events, violations, payment records and audit events have independent lifecycles.
- MySQL InnoDB constraints and transaction row locks protect referential integrity and reservation concurrency.
- Audit rows have MySQL triggers that reject ordinary updates and deletes.
