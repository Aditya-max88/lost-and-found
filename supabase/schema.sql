-- Lost & Found Detective: paste this whole file into Supabase -> SQL Editor -> Run.
-- Row Level Security is ON with no policies, so only the server (service role key) can read or write.

create table if not exists items (
  id text primary key,
  kind text not null check (kind in ('lost', 'found')),
  title text not null,
  description text not null default '',
  location text not null,
  lost_from timestamptz,
  lost_to timestamptz,
  found_at timestamptz,
  kept_at text,
  reporter_name text not null,
  contact text not null,
  token text not null unique,
  photo_path text,
  facts_public jsonb,
  facts_secret jsonb,
  status text not null default 'open',
  created_at timestamptz not null default now()
);

create table if not exists matches (
  id text primary key,
  lost_id text not null references items(id) on delete cascade,
  found_id text not null references items(id) on delete cascade,
  score int not null,
  parts jsonb not null,
  reasons jsonb not null default '[]',
  status text not null,
  questions jsonb not null default '[]',
  attempts int not null default 0,
  handoff_code text,
  pickup_plan text,
  created_at timestamptz not null default now(),
  unique (lost_id, found_id)
);

create table if not exists notes (
  id text primary key,
  item_id text not null references items(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists agent_log (
  id text primary key,
  agent text not null,
  action text not null,
  detail text not null default '',
  fallback boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists items_kind_status on items (kind, status);
create index if not exists notes_item on notes (item_id);
create index if not exists agent_log_created on agent_log (created_at desc);

alter table items enable row level security;
alter table matches enable row level security;
alter table notes enable row level security;
alter table agent_log enable row level security;

-- Private photo bucket (no public URLs; the server streams photos only to allowed people).
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;
