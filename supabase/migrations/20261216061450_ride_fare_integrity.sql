-- Keep the demo fare consistent even when a caller uses Supabase Data API directly.
-- The browser supplies trip distance for this MVP, but it cannot submit a discounted or forged fare.
drop policy if exists rides_insert_as_rider on public.rides;

create policy rides_insert_as_rider on public.rides
for insert to authenticated
with check (
  rider_id = (select auth.uid())
  and driver_id is null
  and status = 'requested'
  and estimated_fare = round(50::numeric + (12::numeric * estimated_distance_km), 2)
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'rider'
  )
);

comment on policy rides_insert_as_rider on public.rides is
  'Riders may create only their own requested rides with the server-enforced demo fare of INR 50 + INR 12/km.';
