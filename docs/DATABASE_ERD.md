# RideFlow database relationships

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : creates
  PROFILES ||--o| DRIVERS : applies_as
  PROFILES ||--o{ RIDES : requests
  DRIVERS ||--o{ RIDES : accepts
  RIDES ||--o{ RIDE_EVENTS : records
  DRIVERS ||--o| DRIVER_LOCATIONS : reports

  PROFILES {
    uuid id PK
    string full_name
    string phone
    enum role
    timestamp created_at
  }
  DRIVERS {
    uuid id PK,FK
    string license_number UK
    string vehicle_make
    string vehicle_model
    string vehicle_color
    string plate_number UK
    enum approval_status
    enum availability_status
  }
  RIDES {
    uuid id PK
    uuid rider_id FK
    uuid driver_id FK
    string pickup_address
    string dropoff_address
    numeric estimated_distance_km
    numeric estimated_fare
    numeric final_fare
    enum status
    timestamp requested_at
    timestamp completed_at
  }
  RIDE_EVENTS {
    bigint id PK
    uuid ride_id FK
    uuid actor_id FK
    enum from_status
    enum to_status
    string note
    timestamp created_at
  }
  DRIVER_LOCATIONS {
    uuid driver_id PK,FK
    numeric latitude
    numeric longitude
    timestamp updated_at
  }
```

`PROFILES.id` is the Supabase Auth user ID. A driver is a profile that has submitted a `DRIVERS` application and has been approved by an administrator. `RIDES` records a customer request and optional assigned driver. Every initial request and later state transition is recorded in `RIDE_EVENTS`. `DRIVER_LOCATIONS` stores only the latest coordinate per driver and is readable by that driver, admins, and the rider on that driver's active trip.
