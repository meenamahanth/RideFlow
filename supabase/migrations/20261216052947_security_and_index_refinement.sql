-- RideFlow security and indexing refinement.
-- Internal authorization helper is moved out of the API-exposed public schema.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function private.is_admin() from public, anon;
grant execute on function private.is_admin() to authenticated;

drop policy if exists profiles_select_self_or_admin on public.profiles;
create policy profiles_select_self_or_admin on public.profiles
for select to authenticated
using (id = (select auth.uid()) or private.is_admin());

drop policy if exists drivers_select_self_or_admin on public.drivers;
create policy drivers_select_self_or_admin on public.drivers
for select to authenticated
using (id = (select auth.uid()) or private.is_admin());

drop policy if exists rides_select_participants_admin_or_approved_driver on public.rides;
create policy rides_select_participants_admin_or_approved_driver on public.rides
for select to authenticated
using (
  rider_id = (select auth.uid())
  or driver_id = (select auth.uid())
  or private.is_admin()
  or (
    status = 'requested' and driver_id is null
    and exists (
      select 1 from public.drivers d
      join public.profiles p on p.id = d.id
      where d.id = (select auth.uid())
        and d.approval_status = 'approved'
        and d.availability_status = 'available'
        and p.role = 'driver'
    )
  )
);

drop policy if exists ride_events_select_participants on public.ride_events;
create policy ride_events_select_participants on public.ride_events
for select to authenticated
using (
  private.is_admin()
  or exists (
    select 1 from public.rides r
    where r.id = ride_events.ride_id
      and (r.rider_id = (select auth.uid()) or r.driver_id = (select auth.uid()))
  )
);

drop policy if exists driver_locations_select_owner_admin_or_active_rider on public.driver_locations;
create policy driver_locations_select_owner_admin_or_active_rider on public.driver_locations
for select to authenticated
using (
  driver_id = (select auth.uid())
  or private.is_admin()
  or exists (
    select 1 from public.rides r
    where r.driver_id = driver_locations.driver_id
      and r.rider_id = (select auth.uid())
      and r.status in ('accepted', 'driver_arriving', 'in_progress')
  )
);

create or replace function public.cancel_ride(p_ride_id uuid, p_reason text default null)
returns public.rides
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_ride public.rides;
  v_old_status public.ride_status;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'Ride not found'; end if;
  if not (v_ride.rider_id = auth.uid() or v_ride.driver_id = auth.uid() or private.is_admin()) then
    raise exception 'You are not a participant in this ride';
  end if;
  if v_ride.status not in ('requested', 'accepted', 'driver_arriving') then
    raise exception 'This ride can no longer be cancelled';
  end if;

  v_old_status := v_ride.status;
  update public.rides
  set status = 'cancelled', cancelled_at = now(), cancellation_reason = nullif(trim(p_reason), '')
  where id = p_ride_id returning * into v_ride;

  if v_ride.driver_id is not null then
    update public.drivers
    set availability_status = 'available'
    where id = v_ride.driver_id and availability_status = 'on_trip';
  end if;

  insert into public.ride_events (ride_id, actor_id, from_status, to_status, note)
  values (p_ride_id, auth.uid(), v_old_status, 'cancelled', nullif(trim(p_reason), ''));
  return v_ride;
end;
$$;

create or replace function public.review_driver_application(p_driver_id uuid, p_approved boolean)
returns public.drivers
language plpgsql
security definer
set search_path = public, private
as $$
declare
  v_driver public.drivers;
begin
  if not private.is_admin() then raise exception 'Administrator permission required'; end if;

  update public.drivers
  set approval_status = case when p_approved then 'approved'::public.driver_approval_status else 'rejected'::public.driver_approval_status end
  where id = p_driver_id and approval_status = 'pending'
  returning * into v_driver;

  if not found then raise exception 'Pending driver application not found'; end if;

  update public.profiles
  set role = case when p_approved then 'driver'::public.app_role else 'rider'::public.app_role end
  where id = p_driver_id;
  return v_driver;
end;
$$;

revoke all on function public.is_admin() from public, anon, authenticated;
drop function public.is_admin();

create index if not exists ride_events_actor_id_idx on public.ride_events (actor_id);
drop index if exists public.driver_locations_updated_idx;

comment on function private.is_admin() is 'Internal role-check helper. Kept in a non-exposed schema; not a public Data API endpoint.';
