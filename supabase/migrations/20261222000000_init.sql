-- Crewcall schema, mirrors shared/types/crewcall.ts.
-- Ids are text so the demo ids (s1, sh3, …) carry over; new rows get a uuid by default.

create type city as enum ('Wien', 'Salzburg', 'Linz', 'Graz');
create type staff_role as enum ('service', 'bar', 'kueche', 'empfang', 'logistik');
create type training as enum ('hygiene', 'bar', 'wein');
create type client_type as enum ('hotel', 'catering', 'location', 'kongress', 'firma', 'privat');
create type invitation_status as enum ('invited', 'accepted', 'declined', 'full', 'withdrawn');
create type on_site_status as enum ('unterwegs', 'verspaetet', 'angekommen', 'arbeitet');
create type request_status as enum ('open', 'approved', 'rejected');

-- Gastro Exclusive staff (planners, team leads)
create table team_members (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  role text not null,
  city city not null,
  phone text not null,
  email text not null unique
);

create table venues (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  city city not null,
  address text not null,
  lat double precision not null,
  lng double precision not null
);

create table clients (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  type client_type,
  uid text check (uid ~ '^ATU[0-9]{8}$'), -- Austrian VAT id
  billing_address text,
  contact_name text,
  contact_role text,
  contact_phone text,
  contact_email text,
  source text not null default 'manual' check (source in ('manual', 'crm'))
);

-- Locations a client books us for (a venue can serve several clients)
create table client_venues (
  client_id text not null references clients on delete cascade,
  venue_id text not null references venues on delete cascade,
  primary key (client_id, venue_id)
);

create table students (
  id text primary key default gen_random_uuid()::text,
  first_name text not null,
  last_name text not null,
  city city not null,
  lat double precision not null,
  lng double precision not null,
  roles staff_role[] not null default '{service}',
  trainings training[] not null default '{}',
  rating numeric(2, 1) not null check (rating between 1 and 5),
  reliability numeric(3, 2) not null check (reliability between 0 and 1), -- share of shifts worked as agreed
  hours_this_month int not null default 0 check (hours_this_month >= 0),
  telegram_connected boolean not null default false,
  -- standard week: {"0": ["abend"], …}, 0 = Montag … 6 = Sonntag
  availability jsonb not null default '{}'
);

-- One week's own availability, overrides the standard week
create table student_week_availability (
  student_id text not null references students on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1), -- Monday
  availability jsonb not null,
  primary key (student_id, week_start)
);

-- Experience per client (feeds the matching score)
create table student_client_shifts (
  student_id text not null references students on delete cascade,
  client_id text not null references clients on delete cascade,
  shifts int not null check (shifts > 0),
  primary key (student_id, client_id)
);

-- Client does not want this person again (hard filter in matching)
create table client_blocks (
  client_id text not null references clients on delete cascade,
  student_id text not null references students on delete cascade,
  primary key (client_id, student_id)
);

create table events (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  client_id text not null references clients,
  venue_id text not null references venues,
  date date not null,
  dresscode text not null default '',
  meeting_point text not null default '',
  -- on-site contact: someone from our team or a free-text person from the client
  contact_member_id text references team_members,
  contact_text text,
  check ((contact_member_id is null) <> (contact_text is null))
);

create table shifts (
  id text primary key default gen_random_uuid()::text,
  event_id text not null references events on delete cascade,
  role staff_role not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  places int not null check (places > 0),
  hourly_pay numeric(6, 2) not null check (hourly_pay >= 0),
  required_trainings training[] not null default '{}'
);
create index on shifts (event_id);

create table invitations (
  id text primary key default gen_random_uuid()::text,
  shift_id text not null references shifts on delete cascade,
  student_id text not null references students on delete cascade,
  status invitation_status not null default 'invited',
  sent_at timestamptz not null default now(),
  responded_at timestamptz,
  on_site_status on_site_status,
  on_site_at timestamptz,
  late_minutes int check (late_minutes > 0),
  withdrawn_reason text,
  unique (shift_id, student_id)
);
create index on invitations (student_id);

-- Student asks for a role or training; a planner approves it before matching uses it
create table qualification_requests (
  id text primary key default gen_random_uuid()::text,
  student_id text not null references students on delete cascade,
  role staff_role,
  training training,
  note text not null default '',
  status request_status not null default 'open',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check ((role is null) <> (training is null))
);

-- Locked by default: the Supabase API can't read or write any table until policies are added
-- together with real logins. Direct database connections (WebStorm, psql) are not affected.
do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;
