# RideFlow — Smart Ride Booking Platform

RideFlow is a full-stack ride-booking application using **React + Vite**, **Supabase Auth**, **Supabase PostgreSQL**, **Row Level Security (RLS)**, **Postgres RPC functions**, and **Supabase Realtime**. The production web client talks directly to the existing Supabase project through its Data API and authenticated database functions. Vercel hosts the frontend; Supabase provides the cloud backend.

> **Deployment model:** GitHub is the source repository, Supabase is the online backend, and Vercel hosts the web client. The Express implementation in `backend-express/` is retained as a separate local REST API/reference implementation; it is not required by the production React app and is not deployed by Supabase.

## Live platform components

- Supabase project: `rideflow-backend`
- Project URL: `https://vetizbyteymceiaobfnq.supabase.co`
- Project reference: `vetizbyteymceiaobfnq`
- Assigned region: `eu-west-1` (Europe West)
- PostgreSQL 17, Supabase Auth, RLS, database RPCs and Realtime publication are already configured.

The deployed database currently contains five RLS-enabled tables:

| Table | Responsibility |
|---|---|
| `profiles` | Account profile and rider / driver / admin role |
| `drivers` | License, vehicle, review and availability data |
| `rides` | Booking, driver assignment, fare and trip lifecycle |
| `ride_events` | Append-only trip activity history |
| `driver_locations` | Latest coordinates shared during an active trip |

## Features

### Rider
- Email/password sign-up and sign-in using Supabase Auth.
- Profile automatically created by the database trigger; new accounts start as riders.
- Create a ride request with pickup, destination and estimated distance.
- Fare estimate (demo pricing): **₹50 base + ₹12/km**.
- View journey history, trip status and audit events.
- Cancel eligible ride requests.

### Driver
- Submit driving-license and vehicle information for administrator review.
- View application status.
- Approved drivers can go online/offline, find open ride requests, accept a ride atomically and progress the trip.
- Share current device coordinates for an active trip. No map provider is used.

### Administrator
- Dashboard counts for accounts, rides, pending applications, approved drivers and completed rides.
- Review pending driver applications and approve/reject them.
- View platform ride records permitted by the administrator RLS policies.

### Platform
- Responsive dark-first React interface.
- Supabase Realtime subscriptions for ride, driver, location and ride-event changes.
- RLS protects database reads and writes; privileged trip state transitions run through role-checked Postgres functions.
- CI workflow builds the frontend and runs the Express API tests.

## Repository layout

```text
RideFlow/
├── frontend/                 # React + Vite production web app
│   ├── src/
│   ├── .env.example
│   └── vercel.json
├── supabase/
│   ├── config.toml
│   ├── migrations/            # Mirrors migrations applied to live project
│   └── manual/                 # One-time admin bootstrap SQL
├── backend-express/           # Separate local REST API reference implementation
├── docs/                       # OpenAPI, ERD and Postman collection for Express API
├── .github/workflows/ci.yml
└── README.md
```

## Run the frontend locally

Requirements: Node.js 22+ and npm.

```bash
npm install
cp frontend/.env.example frontend/.env
```

Set `VITE_SUPABASE_PUBLISHABLE_KEY` in `frontend/.env` to the project's **publishable key** from Supabase Dashboard → Connect → API Keys. The project URL is already populated in the example file.

```bash
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

### Public client configuration

The React client intentionally uses only:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

A Supabase publishable key is designed for browser use when combined with RLS. **Never put a Supabase service-role key, secret API key, database password, JWT, or refresh token in frontend code, Vercel client environment variables, GitHub, or screenshots.**

## Deploy the frontend to Vercel

1. Push this repository to GitHub.
2. In Vercel, import the GitHub repository.
3. Set **Root Directory** to `frontend`.
4. Framework preset: **Vite**. Build command: `npm run build`; output directory: `dist`.
5. Add production environment variables:
   - `VITE_SUPABASE_URL=https://vetizbyteymceiaobfnq.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY=<your Supabase publishable key>`
6. Deploy. Subsequent pushes to the connected production branch will trigger new Vercel deployments.

The `frontend/vercel.json` file configures SPA route fallback.

## Connect GitHub to Supabase

The schema is already deployed to the existing Supabase project. To keep future database changes version-controlled and deployable:

1. Open the existing `rideflow-backend` project in Supabase.
2. Connect the GitHub repository through the project's GitHub integration.
3. Ensure the Supabase CLI configuration points to this project reference.
4. Keep new schema changes in timestamped files under `supabase/migrations/` and review them before applying to production.

Do not re-run the initial schema migration on the existing database. It is intended for a clean project. The repository includes the migration history already applied to the live project:

1. `20261216052802_initial_schema.sql`
2. `20261216052947_security_and_index_refinement.sql`
3. `20261216055739_security_hardening.sql`
4. `20261216061450_ride_fare_integrity.sql`
5. `20261216061700_realtime_profiles_drivers.sql`

The final two migrations enforce the demo fare at the database policy layer and add `profiles` / `drivers` to the Realtime publication so the UI can react to onboarding and role changes.

## Supabase authentication configuration

After receiving the Vercel production domain:

1. Supabase Dashboard → Authentication → URL Configuration.
2. Set **Site URL** to the Vercel production domain.
3. Add local development URL `http://localhost:5173` and the production domain to allowed redirect URLs.
4. Test signup, email confirmation and sign-in on the deployed domain.

New accounts receive the `rider` role from the database; users cannot choose their role during sign-up.

## One-time administrator bootstrap

The application deliberately has no public admin-promotion endpoint. Create a dedicated admin account using the normal signup flow and confirm its email. Then open `supabase/manual/admin_bootstrap.sql`, replace the placeholder email with the exact intended admin account email, and run it in Supabase SQL Editor as the project owner. Verify the returned profile before using the admin console. Never promote an untrusted account.

## Fare and location assumptions

This is a portfolio/demo MVP. Users enter an estimated distance manually because Google Maps/routing is intentionally excluded. The database insert policy enforces the demo fare formula **₹50 + ₹12 × distance** so callers cannot submit a forged price through the Data API. A real transport product should calculate route distance and final fare using a trusted server-side routing/pricing service.

Driver coordinates are stored as latitude/longitude and scoped through RLS to the driver, administrator and rider on the active trip. This app does not render a map.

## Express reference API

`backend-express/` preserves the separate Node.js 22 + Express 5 REST API implementation, its tests and environment template. It can be run independently:

```bash
cd backend-express
npm install
cp .env.example .env
# set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in .env
npm run dev
```

The Express API is useful as a separate backend implementation for interview practice and Postman testing. The production React app in this repository uses Supabase directly, so there is no Express service to deploy for the Supabase-only hosting design.

## Validation

From the repository root:

```bash
npm run build
npm run test:web
npm run test:express
```

The GitHub Actions workflow runs these commands on pushes and pull requests to `main`. Build/test results should be checked after dependency installation in CI; no successful CI result is claimed merely because the files are present.

## Security notes

- RLS is enabled on all five application tables.
- The browser uses a publishable key only; it never uses a service-role or secret key.
- Profile update grants do not allow users to modify their role.
- Ride acceptance is atomic; only one eligible driver can claim a requested ride.
- Ride transitions, cancellation, driver availability, location updates and admin review use database RPCs with actor/role checks.
- Admin promotion is manual and never exposed to normal users.
- Supabase currently reports leaked-password protection disabled for this project; review the Auth security settings and plan availability before production use.
- This MVP does not include payments, SMS/OTP, maps/geocoding, Redis, or a production-grade distance provider.
