-- RideFlow initial schema for Supabase PostgreSQL.
-- Apply this migration to a NEW RideFlow Supabase project.

create type public.app_role as enum ('rider', 'driver', 'admin');
create type public.driver_approval_status as enum ('pending', 'approved', 'rejected');
create type public.driver_availability as enum ('offline', 'available', 'on_trip');
create type public.ride_status as enum ('requested', 'accepted', 'driver_arriving', 'in_progress', 'completed', 'cancelled');

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 100),
  phone text,
  role public.app_role not null default 'rider',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.drivers (
  id uuid primary key references public.profiles(id) on delete cascade,
  license_number text not null unique,
  vehicle_make text not null,
  vehicle_model text not null,
  vehicle_color text not null,
  plate_number text not null unique,
  approval_status public.driver_approval_status not null default 'pending',
  availability_status public.driver_availability not null default 'offline',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  rider_id uuid not null references public.profiles(id),
  driver_id uuid references public.drivers(id),
  pickup_address text not null check (char_length(pickup_address) between 5 and 300),
  dropoff_address text not null check (char_length(dropoff_address) between 5 and 300),
  estimated_distance_km numeric(7,2) not null check (estimated_distance_km > 0 and estimated_distance_km <= 250),
  estimated_fare numeric(10,2) not null check (estimated_fare >= 0),
  final_fare numeric(10,2),
  status public.ride_status not null default 'requested',
  cancellation_reason text,
  requested_at timestamptz not null default now(),
  accepted_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ride_events (
  id bigint generated always as identity primary key,
  ride_id uuid not null references public.rides(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  from_status public.ride_status,
  to_status public.ride_status not null,
  note text,
  created_at timestamptz not null default now()
);

-- The latest driver coordinate is stored separately from ride history.
create table public.driver_locations (
  driver_id uuid primary key references public.drivers(id) on delete cascade,
  latitude numeric(9,6) not null check (latitude between -90 and 90),
  longitude numeric(9,6) not null check (longitude between -180 and 180),
  updated_at timestamptz not null default now()
);

create index rides_rider_created_idx on public.rides (rider_id, created_at desc);
create index rides_driver_created_idx on public.rides (driver_id, created_at desc);
create index rides_open_requests_idx on public.rides (created_at asc) where status = 'requested' and driver_id is null;
create index ride_events_ride_created_idx on public.ride_events (ride_id, created_at asc);
create index driver_locations_updated_idx on public.driver_locations (updated_at desc);

create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
create trigger drivers_set_updated_at before update on public.drivers
for each row execute function public.set_updated_at();
create trigger rides_set_updated_at before update on public.rides
for each row execute function public.set_updated_at();

-- Create a least-privilege rider profile whenever Supabase Auth creates a user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), 'New Rider'),
    nullif(trim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Record the initial requested state so each ride has a complete event timeline.
create or replace function public.record_initial_ride_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.ride_events (ride_id, actor_id, from_status, to_status, note)
  values (new.id, new.rider_id, null, 'requested', 'Ride requested');
  return new;
end;
$$;

create trigger rides_record_initial_event
after insert on public.rides
for each row execute function public.record_initial_ride_event();

-- SECURITY DEFINER helper avoids recursive profiles RLS policies.
create or replace function public.is_admin()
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

alter table public.profiles enable row level security;
alter table public.drivers enable row level security;
alter table public.rides enable row level security;
alter table public.ride_events enable row level security;
alter table public.driver_locations enable row level security;

create policy profiles_select_self_or_admin on public.profiles
for select to authenticated
using (id = (select auth.uid()) or public.is_admin());

create policy profiles_update_self on public.profiles
for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

create policy drivers_select_self_or_admin on public.drivers
for select to authenticated
using (id = (select auth.uid()) or public.is_admin());

create policy drivers_insert_self_as_rider on public.drivers
for insert to authenticated
with check (
  id = (select auth.uid())
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'rider'
  )
);

create policy rides_select_participants_admin_or_approved_driver on public.rides
for select to authenticated
using (
  rider_id = (select auth.uid())
  or driver_id = (select auth.uid())
  or public.is_admin()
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

create policy rides_insert_as_rider on public.rides
for insert to authenticated
with check (
  rider_id = (select auth.uid())
  and driver_id is null
  and status = 'requested'
  and exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'rider'
  )
);

create policy ride_events_select_participants on public.ride_events
for select to authenticated
using (
  public.is_admin()
  or exists (
    select 1 from public.rides r
    where r.id = ride_events.ride_id
      and (r.rider_id = (select auth.uid()) or r.driver_id = (select auth.uid()))
  )
);

create policy driver_locations_select_owner_admin_or_active_rider on public.driver_locations
for select to authenticated
using (
  driver_id = (select auth.uid())
  or public.is_admin()
  or exists (
    select 1 from public.rides r
    where r.driver_id = driver_locations.driver_id
      and r.rider_id = (select auth.uid())
      and r.status in ('accepted', 'driver_arriving', 'in_progress')
  )
);

-- Column grants prevent a user from changing their own role or driver approval/status.
revoke all on public.profiles, public.drivers, public.rides, public.ride_events, public.driver_locations from PUBLIC, anon, authenticated;
grant select on public.profiles, public.drivers, public.rides, public.ride_events, public.driver_locations to authenticated;
revoke update on public.profiles from authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant insert (id, license_number, vehicle_make, vehicle_model, vehicle_color, plate_number)
on public.drivers to authenticated;
grant insert (rider_id, pickup_address, dropoff_address, estimated_distance_km, estimated_fare)
on public.rides to authenticated;

-- Atomically changes a driver's availability. An on-trip driver cannot change availability until the trip ends.
create or replace function public.set_driver_availability(p_available boolean)
returns public.drivers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver public.drivers;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and role = 'driver') then
    raise exception 'Only approved drivers can change availability';
  end if;

  update public.drivers
  set availability_status = case when p_available then 'available'::public.driver_availability else 'offline'::public.driver_availability end
  where id = auth.uid()
    and approval_status = 'approved'
    and availability_status <> 'on_trip'
  returning * into v_driver;

  if not found then raise exception 'Driver is not approved or cannot change availability during an active trip'; end if;
  return v_driver;
end;
$$;

-- Row update locking plus a conditional driver update prevents accepting two rides.
create or replace function public.accept_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if not exists (
    select 1 from public.profiles p join public.drivers d on d.id = p.id
    where p.id = auth.uid() and p.role = 'driver'
      and d.approval_status = 'approved' and d.availability_status = 'available'
  ) then raise exception 'Driver must be approved and available'; end if;

  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found or v_ride.status <> 'requested' or v_ride.driver_id is not null then
    raise exception 'Ride is no longer available';
  end if;

  update public.drivers set availability_status = 'on_trip'
  where id = auth.uid() and approval_status = 'approved' and availability_status = 'available';
  if not found then raise exception 'Driver is no longer available'; end if;

  update public.rides
  set driver_id = auth.uid(), status = 'accepted', accepted_at = now()
  where id = p_ride_id and status = 'requested' and driver_id is null
  returning * into v_ride;
  if not found then raise exception 'Ride was accepted by another driver'; end if;

  insert into public.ride_events (ride_id, actor_id, from_status, to_status, note)
  values (p_ride_id, auth.uid(), 'requested', 'accepted', 'Ride accepted by driver');
  return v_ride;
end;
$$;

create or replace function public.update_ride_status(p_ride_id uuid, p_new_status public.ride_status, p_note text default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
  v_old_status public.ride_status;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'Ride not found'; end if;
  if v_ride.driver_id <> auth.uid() then raise exception 'Only the assigned driver can update this ride'; end if;

  v_old_status := v_ride.status;
  if not (
    (v_old_status = 'accepted' and p_new_status = 'driver_arriving') or
    (v_old_status = 'driver_arriving' and p_new_status = 'in_progress') or
    (v_old_status = 'in_progress' and p_new_status = 'completed')
  ) then raise exception 'Invalid ride status transition'; end if;

  update public.rides
  set status = p_new_status,
      started_at = case when p_new_status = 'in_progress' then now() else started_at end,
      completed_at = case when p_new_status = 'completed' then now() else completed_at end,
      final_fare = case when p_new_status = 'completed' then estimated_fare else final_fare end
  where id = p_ride_id returning * into v_ride;

  insert into public.ride_events (ride_id, actor_id, from_status, to_status, note)
  values (p_ride_id, auth.uid(), v_old_status, p_new_status, nullif(trim(p_note), ''));

  if p_new_status = 'completed' then
    update public.drivers set availability_status = 'available' where id = auth.uid();
  end if;
  return v_ride;
end;
$$;

create or replace function public.cancel_ride(p_ride_id uuid, p_reason text default null)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
  v_old_status public.ride_status;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then raise exception 'Ride not found'; end if;
  if not (v_ride.rider_id = auth.uid() or v_ride.driver_id = auth.uid() or public.is_admin()) then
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
    update public.drivers set availability_status = 'available' where id = v_ride.driver_id and availability_status = 'on_trip';
  end if;
  insert into public.ride_events (ride_id, actor_id, from_status, to_status, note)
  values (p_ride_id, auth.uid(), v_old_status, 'cancelled', nullif(trim(p_reason), ''));
  return v_ride;
end;
$$;


-- Update the caller's latest location only while they are the assigned, active driver.
create or replace function public.update_driver_location(p_latitude numeric, p_longitude numeric)
returns public.driver_locations
language plpgsql
security definer
set search_path = public
as $$
declare
  v_location public.driver_locations;
begin
  if (select auth.uid()) is null then raise exception 'Authentication required'; end if;
  if p_latitude not between -90 and 90 or p_longitude not between -180 and 180 then
    raise exception 'Latitude or longitude is outside its valid range';
  end if;
  if not exists (
    select 1 from public.profiles p join public.drivers d on d.id = p.id
    where p.id = auth.uid() and p.role = 'driver'
      and d.approval_status = 'approved' and d.availability_status = 'on_trip'
  ) then raise exception 'Only an approved driver on an active trip can update location'; end if;
  if not exists (
    select 1 from public.rides r
    where r.driver_id = auth.uid() and r.status in ('accepted', 'driver_arriving', 'in_progress')
  ) then raise exception 'No active trip is assigned to this driver'; end if;

  insert into public.driver_locations (driver_id, latitude, longitude, updated_at)
  values (auth.uid(), p_latitude, p_longitude, now())
  on conflict (driver_id) do update
    set latitude = excluded.latitude,
        longitude = excluded.longitude,
        updated_at = excluded.updated_at
  returning * into v_location;
  return v_location;
end;
$$;

create or replace function public.review_driver_application(p_driver_id uuid, p_approved boolean)
returns public.drivers
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver public.drivers;
begin
  if not public.is_admin() then raise exception 'Administrator permission required'; end if;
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

revoke all on function public.is_admin() from public, anon;
revoke all on function public.set_driver_availability(boolean) from public, anon;
revoke all on function public.accept_ride(uuid) from public, anon;
revoke all on function public.update_ride_status(uuid, public.ride_status, text) from public, anon;
revoke all on function public.cancel_ride(uuid, text) from public, anon;
revoke all on function public.review_driver_application(uuid, boolean) from public, anon;
revoke all on function public.update_driver_location(numeric, numeric) from public, anon;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.record_initial_ride_event() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.set_driver_availability(boolean) to authenticated;
grant execute on function public.accept_ride(uuid) to authenticated;
grant execute on function public.update_ride_status(uuid, public.ride_status, text) to authenticated;
grant execute on function public.cancel_ride(uuid, text) to authenticated;
grant execute on function public.review_driver_application(uuid, boolean) to authenticated;
grant execute on function public.update_driver_location(numeric, numeric) to authenticated;

comment on table public.rides is 'RideFlow ride bookings. All state transitions occur through SECURITY DEFINER RPC functions with explicit actor checks.';
comment on table public.ride_events is 'Append-only audit trail of ride status transitions.';
comment on table public.driver_locations is 'Latest driver coordinate; visible only to the driver, admins, and riders on that active trip.';
comment on function public.accept_ride(uuid) is 'Atomically accepts a ride and marks the driver on-trip; concurrent acceptance is rejected.';
comment on function public.update_driver_location(numeric, numeric) is 'Stores latest coordinates only for an approved driver assigned to an active ride.';

-- Enable Supabase Realtime for live trip state and coordinate updates.
alter publication supabase_realtime add table public.rides;
alter publication supabase_realtime add table public.ride_events;
alter publication supabase_realtime add table public.driver_locations;
