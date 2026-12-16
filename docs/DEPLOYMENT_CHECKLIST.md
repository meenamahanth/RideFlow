# RideFlow deployment checklist

## Already completed in Supabase
- [x] Project `rideflow-backend` is healthy.
- [x] PostgreSQL schema and five RLS-enabled tables exist.
- [x] Auth profile trigger creates default rider profiles.
- [x] Driver approval and ride lifecycle RPCs are deployed.
- [x] Realtime publication includes rides, ride events, driver locations, profiles and drivers.
- [x] Privilege hardening migration is applied.
- [x] Ride fare insert policy now enforces ₹50 + ₹12/km.

## GitHub
- [ ] Create an empty repository named `RideFlow` (or `rideflow-platform`) under the intended GitHub account.
- [ ] Push the contents of this repository to the `main` branch.
- [ ] Confirm the `.env` files and all secret keys are excluded.
- [ ] Wait for the GitHub Actions workflow to complete successfully.
- [ ] Connect the repository to the existing Supabase project for migration tracking.

## Vercel
- [ ] Connect the Vercel app in ChatGPT / authorize the account.
- [ ] Import the GitHub repository into Vercel.
- [ ] Set Root Directory to `frontend`.
- [ ] Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` to Production and Preview environments as required.
- [ ] Deploy and check the production build logs.

## Supabase Auth
- [ ] Add the final Vercel domain to Authentication → URL Configuration.
- [ ] Set Site URL to the final production domain.
- [ ] Test signup and email confirmation.
- [ ] Test sign-in for a rider.
- [ ] Create a separate admin account and run the manual bootstrap SQL.
- [ ] Test the driver application → admin approval → driver availability → ride accept → trip completion flow with separate accounts.

## Security and validation
- [ ] Verify no secret/service-role key appears in GitHub history or Vercel client variables.
- [ ] Confirm RLS for each role using separate rider, driver and admin accounts.
- [ ] Run an end-to-end test of cancellation and ride acceptance concurrency.
- [ ] Review current Supabase security/performance issues before real users.
