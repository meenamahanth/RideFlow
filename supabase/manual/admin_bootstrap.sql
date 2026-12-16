-- ONE-TIME MANUAL ADMIN BOOTSTRAP
-- Create a dedicated admin account through the normal RideFlow signup flow,
-- confirm its email, then replace the email below and run this in the Supabase
-- SQL Editor as the project owner. Never expose this through a public API.

update public.profiles p
set role = 'admin'::public.app_role
from auth.users u
where u.id = p.id
  and lower(u.email) = lower('replace-with-admin-email@example.com');

-- Verify the intended admin account(s) after the update.
select p.id, u.email, p.full_name, p.role
from public.profiles p
join auth.users u on u.id = p.id
where p.role = 'admin';
