-- Seed for local/staging: the launch zone. Safe to run more than once.
insert into public.zones (name) values ('حدائق الأهرام') on conflict (name) do nothing;
