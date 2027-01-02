-- 0007_role_model.sql
-- Phase 2 of the SaaS brief: three access levels (developer / owner / employee),
-- account status, per-account permissions and append-only audit trails.
--
-- Additive only. Nothing is dropped, no row is rewritten destructively, and the single
-- existing owner keeps working: `shop_members` gains defaults that match today's data.

-- ---------------------------------------------------------------------------
-- Memberships: role values, status, display name, granular permissions
-- ---------------------------------------------------------------------------
alter table public.shop_members
  add column if not exists status text not null default 'active';
alter table public.shop_members
  add column if not exists display_name text;
alter table public.shop_members
  add column if not exists permissions jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shop_members_status_check') then
    alter table public.shop_members
      add constraint shop_members_status_check check (status in ('active', 'suspended')) not valid;
  end if;
  -- A legacy constraint (0001) pinned role to 'owner'. Replace it so employees can exist.
  if exists (
    select 1 from pg_constraint
    where conname = 'shop_members_role_check'
      and pg_get_constraintdef(oid) like '%owner%'
      and pg_get_constraintdef(oid) not like '%employee%'
  ) then
    alter table public.shop_members drop constraint shop_members_role_check;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'shop_members_role_check') then
    -- 'developer' is deliberately NOT a membership role: platform admins live in
    -- platform_admins so a shop role can never be escalated into platform access.
    alter table public.shop_members
      add constraint shop_members_role_check check (role in ('owner', 'employee')) not valid;
  end if;
end $$;

create index if not exists shop_members_shop_role_idx on public.shop_members (shop_id, role, status);

-- ---------------------------------------------------------------------------
-- Platform admins (the DEVELOPER account). Never created by public registration.
-- ---------------------------------------------------------------------------
create table if not exists public.platform_admins (
  user_id uuid primary key,
  display_name text not null default 'Developer',
  note text,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Businesses: lifecycle status + who provisioned them
-- ---------------------------------------------------------------------------
alter table public.shops add column if not exists status text not null default 'active';
alter table public.shops add column if not exists created_by uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'shops_status_check') then
    alter table public.shops
      add constraint shops_status_check check (status in ('active', 'suspended')) not valid;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Shop activity log (created order, payment confirmed, order closed, settings changed)
-- ---------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null,
  user_id uuid,
  actor_role text,
  action text not null,
  entity_type text,
  entity_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists activity_logs_shop_created_idx on public.activity_logs (shop_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Platform audit log (every sensitive developer action)
-- ---------------------------------------------------------------------------
create table if not exists public.platform_audit_logs (
  id uuid primary key default gen_random_uuid(),
  developer_id uuid not null,
  action text not null,
  affected_shop_id uuid,
  affected_user_id uuid,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists platform_audit_logs_created_idx on public.platform_audit_logs (created_at desc);

-- ---------------------------------------------------------------------------
-- Error events (monitoring surface for the developer console)
-- ---------------------------------------------------------------------------
create table if not exists public.error_events (
  id uuid primary key default gen_random_uuid(),
  request_id text,
  method text,
  path text,
  status_code integer,
  code text,
  message text,
  user_id uuid,
  shop_id uuid,
  created_at timestamptz not null default now()
);
create index if not exists error_events_created_idx on public.error_events (created_at desc);

-- ---------------------------------------------------------------------------
-- Row Level Security. The API connects as a privileged role and re-checks every request;
-- these policies protect anything that talks to Supabase directly with a user JWT.
-- ---------------------------------------------------------------------------
alter table public.platform_admins enable row level security;
alter table public.activity_logs enable row level security;
alter table public.platform_audit_logs enable row level security;
alter table public.error_events enable row level security;

-- A signed-in shop member can read their own shop's activity; nobody reads audit or
-- error tables through the client API, and nobody can write activity rows directly.
drop policy if exists activity_logs_member_select on public.activity_logs;
create policy activity_logs_member_select on public.activity_logs
  for select to authenticated
  using (shop_id = public.laundydesk_current_shop_id());

-- A developer may read their own admin row (needed for the identity check) and nothing else.
-- platform_audit_logs and error_events keep zero policies: no client can read or write them.
drop policy if exists platform_admins_self_select on public.platform_admins;
create policy platform_admins_self_select on public.platform_admins
  for select to authenticated
  using (user_id = public.laundydesk_current_user_id());

-- Suspended memberships must not resolve a shop through RLS either.
-- SECURITY DEFINER on purpose: the function reads shop_members/shops while the caller may
-- be `authenticated`, and without this the policy on shop_members would call the function
-- again (infinite recursion → "stack depth limit exceeded"). It returns a single uuid and
-- never exposes rows.
create or replace function public.laundydesk_current_shop_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $function$
    select sm.shop_id
    from shop_members sm
    join shops s on s.id = sm.shop_id
    where sm.user_id = laundydesk_current_user_id()
      and sm.status = 'active'
      and s.status = 'active'
    limit 1
$function$;

comment on table public.platform_admins is 'Developer accounts. Provisioned out-of-band, never by public registration.';
comment on table public.platform_audit_logs is 'Append-only record of sensitive developer actions.';

-- ---------------------------------------------------------------------------
-- Membership lookup used by the API identity check.
-- SECURITY DEFINER so a suspended account can still be *identified* (and told it is
-- suspended) instead of silently falling through RLS and getting a generic 403.
-- ---------------------------------------------------------------------------
create or replace function public.laundydesk_membership()
returns table (
  shop_id uuid,
  role text,
  status text,
  display_name text,
  permissions jsonb,
  shop_status text
)
language sql
stable
security definer
set search_path = public
as $function$
    select sm.shop_id, sm.role, sm.status, sm.display_name, sm.permissions, s.status
    from shop_members sm
    join shops s on s.id = sm.shop_id
    where sm.user_id = laundydesk_current_user_id()
    limit 1
$function$;

grant execute on function public.laundydesk_membership() to authenticated;
