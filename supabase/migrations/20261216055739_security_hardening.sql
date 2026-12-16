-- Additional privilege hardening for the live RideFlow Supabase project.
-- Keep the event trigger installed so newly created public tables continue
-- to receive RLS automatically, but prevent direct RPC invocation.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;

-- Fix deterministic search paths for SECURITY DEFINER routines. The auth
-- schema is included because these routines explicitly validate auth.uid().
alter function private.is_admin()
  set search_path = pg_catalog, public, private, auth;
alter function public.set_driver_availability(boolean)
  set search_path = pg_catalog, public, private, auth;
alter function public.accept_ride(uuid)
  set search_path = pg_catalog, public, private, auth;
alter function public.update_ride_status(uuid, public.ride_status, text)
  set search_path = pg_catalog, public, private, auth;
alter function public.cancel_ride(uuid, text)
  set search_path = pg_catalog, public, private, auth;
alter function public.update_driver_location(numeric, numeric)
  set search_path = pg_catalog, public, private, auth;
alter function public.review_driver_application(uuid, boolean)
  set search_path = pg_catalog, public, private, auth;
alter function public.handle_new_user()
  set search_path = pg_catalog, public, auth;
alter function public.record_initial_ride_event()
  set search_path = pg_catalog, public, auth;
alter function public.set_updated_at()
  set search_path = pg_catalog, public;

comment on function public.rls_auto_enable() is
  'Supabase event-trigger helper. EXECUTE is revoked from API roles; PostgreSQL invokes it through its event-trigger registration.';
