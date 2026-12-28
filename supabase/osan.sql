-- Study bases. Only the server reads these tables, through its own Postgres connection.
-- Row level security is on with no policies, so the Supabase API roles cannot see them.
-- Variables and points are AES-256-GCM ciphertext. The key lives in the app's
-- environment (OSAN_DATA_KEY), never here; `key` names the key version of each row.
create table if not exists osan_bases (
  id int generated always as identity primary key,
  name text not null, at timestamptz not null default now(), total int not null,
  key text not null, variables text not null
);
-- Variable ids an admin chose to show in the open view. Empty means the base is not published.
alter table osan_bases add column if not exists published int[] not null default '{}';
create table if not exists osan_points (
  base int not null references osan_bases(id) on delete cascade, n int not null,
  key text not null, data text not null, primary key (base, n)
);
create table if not exists osan_members (
  user_id uuid primary key, email text not null, role text not null check (role in ('admin', 'lector')),
  at timestamptz not null default now()
);
-- Access log: sign-ins, each variable or record consulted, uploads, removals and access
-- given. Rows are only ever added, and never hold study values.
create table if not exists osan_audit (
  id int generated always as identity primary key, at timestamptz not null default now(),
  user_id uuid not null, email text not null, action text not null, base int, detail text not null default ''
);
-- Choices for the open pages. `atlas` off leaves the simulated Atlas out of the Observatorio,
-- so only the published bases show. No row means on.
create table if not exists osan_settings (name text primary key, value boolean not null);
alter table osan_settings enable row level security;
alter table osan_bases enable row level security;
alter table osan_points enable row level security;
alter table osan_members enable row level security;
alter table osan_audit enable row level security;
do $$ begin
  if exists (select from pg_roles where rolname = 'anon') then
    revoke all on osan_bases, osan_points, osan_members, osan_audit, osan_settings from anon, authenticated;
  end if;
end $$;
