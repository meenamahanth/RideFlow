-- Realtime updates for driver onboarding and role promotion.
alter publication supabase_realtime add table public.drivers;
alter publication supabase_realtime add table public.profiles;
