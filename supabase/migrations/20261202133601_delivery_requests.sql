-- Hay delivery requests: the public can submit, only staff can read.
-- Written for a project where new tables get NO automatic API grants, so every privilege below is explicit.

-- 1. Requests table ---------------------------------------------------------------------------------------------
-- CHECK constraints repeat the server-side validation, because the publishable key is public and anyone can
-- insert through the Supabase API directly, without going through the Next.js server.
create table public.delivery_requests (
  id                 uuid primary key default gen_random_uuid(),
  created_at         timestamptz not null default now(),
  name               text not null check (btrim(name) <> '' and char_length(name) <= 100),
  phone              text not null check (phone ~ '^\+1[2-9][0-9]{2}[2-9][0-9]{6}$'),
  zip                text not null check (zip ~ '^[0-9]{5}$'),
  bale_type          text not null check (bale_type in ('2-string', '3-string')),
  bale_count         integer not null check (bale_count between 1 and 10000),

  -- Quote snapshot, computed by the server when the request was made. Not trusted as proof of price:
  -- a direct API insert could write any values that pass these checks.
  outcome            text not null check (outcome in ('qualified', 'below_minimum', 'custom_quote', 'unknown_zip')),
  zone               smallint check (zone in (1, 2)),
  road_miles         numeric(4, 1) check (road_miles >= 0),
  delivery_fee_cents integer check (delivery_fee_cents > 0),
  constraint quote_snapshot_shape check (
       (outcome in ('qualified', 'below_minimum')
          and zone is not null and road_miles is not null and delivery_fee_cents is not null)
    or (outcome = 'custom_quote'
          and zone is null and road_miles is not null and delivery_fee_cents is null)
    or (outcome = 'unknown_zip'
          and zone is null and road_miles is null and delivery_fee_cents is null)
  )
);

comment on table public.delivery_requests is
  'Hay delivery requests from the public form. Insert: anyone. Select: staff only (private.is_staff()).';

alter table public.delivery_requests enable row level security;

-- 2. Staff membership -------------------------------------------------------------------------------------------
-- In public so service_role can manage it through the API (the RLS test marks a user as staff this way).
-- anon and authenticated get no grants and no policies, so they cannot read or change it.
create table public.staff_members (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.staff_members is 'Users who may read delivery_requests. Managed by service_role only.';

alter table public.staff_members enable row level security;

-- 3. Staff check ------------------------------------------------------------------------------------------------
-- security definer so it can read staff_members on the caller's behalf; empty search_path so every name is
-- schema-qualified and nothing can be shadowed. Kept in a schema the API does not expose.
create schema if not exists private;

create function private.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_members where user_id = (select auth.uid())
  );
$$;

-- The read policy runs the function as the calling role, so authenticated needs EXECUTE or every signed-in
-- read fails with "permission denied for function is_staff". It does NOT need USAGE on schema private: the
-- policy stores a resolved reference to the function, so the schema is never looked up by name at query time.
-- Verified on the live project by revoking each grant in turn and running npm run test:rls.
revoke all on function private.is_staff() from public, anon;
grant execute on function private.is_staff() to authenticated;

-- 4. Table privileges -------------------------------------------------------------------------------------------
revoke all on table public.delivery_requests from anon, authenticated;
revoke all on table public.staff_members from anon, authenticated;

-- Column list leaves out id and created_at, so a client cannot choose them.
grant insert (name, phone, zip, bale_type, bale_count, outcome, zone, road_miles, delivery_fee_cents)
  on table public.delivery_requests to anon, authenticated;
grant select on table public.delivery_requests to authenticated;

-- service_role bypasses RLS but still needs grants. Used only by the RLS integration test (setup and cleanup).
grant select, insert, delete on table public.delivery_requests to service_role;
grant select, insert, delete on table public.staff_members to service_role;

-- 5. Policies ---------------------------------------------------------------------------------------------------
-- No update or delete policies: nobody can change or remove a request through the API.
create policy "Anyone can submit a delivery request"
  on public.delivery_requests
  for insert
  to anon, authenticated
  with check (true);

create policy "Staff can read delivery requests"
  on public.delivery_requests
  for select
  to authenticated
  using ((select private.is_staff()));
