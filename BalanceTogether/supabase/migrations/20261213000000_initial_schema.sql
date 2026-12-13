-- =============================================================================
-- Together in Balance (ביחד באיזון) — initial database schema
--
-- Security model (there are no user accounts):
--   * The browser holds only the public anon / publishable key.
--   * Tables are closed to anon/authenticated: no grants, RLS enabled, no policies.
--   * Every read and write goes through a SECURITY DEFINER function in "public"
--     that receives the group-link token and verifies it. Only the SHA-256 of the
--     token is stored, so the database never contains a usable link.
--   * Every financial change runs in one transaction while holding a lock on the
--     group row, so concurrent actions in the same group are applied one by one.
--   * Internal helpers live in schema "app_private", which the API does not expose.
--
-- Money is stored as whole agorot (bigint). 1 ₪ = 100 agorot. No floating point.
--
-- Accounting model:
--   expenses        – facts: who paid how much (soft-deleted, never removed)
--   expense_shares  – DERIVED: each participant's share of each expense.
--                     Fully recomputed after every change; safe to rebuild.
--   transfers       – facts: reported / confirmed money transfers.
--                     A confirmed transfer can never be changed or deleted.
--   balance         = paid − share + confirmed sent − confirmed received
--
-- Who shares an expense: every participant who is active now, or who was removed
-- AFTER the expense was recorded (created_at). New participants therefore share all
-- past expenses, and removing a participant never changes anyone's balance.
--
-- Rounding: amount / n agorot each; the remaining agorot (amount % n) go one each
-- to the first participants in an order derived from md5(expense_id || participant_id),
-- which is deterministic but not always the same person.
-- =============================================================================

create schema if not exists app_private;
revoke all on schema app_private from public;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 80),
  token_hash  bytea not null unique,
  created_at  timestamptz not null default now()
);

create table public.participants (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups (id) on delete cascade,
  display_name  text not null check (char_length(display_name) between 1 and 40),
  joined_at     timestamptz not null default now(),
  removed_at    timestamptz,
  unique (id, group_id),
  check (removed_at is null or removed_at >= joined_at)
);
create index participants_group_idx on public.participants (group_id);
create unique index participants_active_name_uq
  on public.participants (group_id, lower(display_name)) where removed_at is null;

create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  group_id    uuid not null references public.groups (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 30),
  is_default  boolean not null default false,
  sort_order  integer not null default 1000,
  created_at  timestamptz not null default now(),
  unique (id, group_id)
);
create unique index categories_name_uq on public.categories (group_id, lower(name));

create table public.expenses (
  id                 uuid primary key default gen_random_uuid(),
  group_id           uuid not null references public.groups (id) on delete cascade,
  description        text not null check (char_length(description) between 1 and 120),
  amount_agorot      bigint not null check (amount_agorot > 0 and amount_agorot <= 10000000000),
  payer_id           uuid not null,
  category_id        uuid not null,
  expense_date       date not null,
  notes              text check (notes is null or char_length(notes) <= 1000),
  client_request_id  uuid not null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz,
  unique (id, group_id),
  unique (group_id, client_request_id),
  foreign key (payer_id, group_id) references public.participants (id, group_id),
  foreign key (category_id, group_id) references public.categories (id, group_id)
);
create index expenses_group_date_idx on public.expenses (group_id, expense_date) where deleted_at is null;

create table public.expense_shares (
  expense_id      uuid not null,
  participant_id  uuid not null,
  group_id        uuid not null,
  share_agorot    bigint not null check (share_agorot >= 0),
  primary key (expense_id, participant_id),
  foreign key (expense_id, group_id) references public.expenses (id, group_id) on delete cascade,
  foreign key (participant_id, group_id) references public.participants (id, group_id)
);
create index expense_shares_group_idx on public.expense_shares (group_id, participant_id);

create table public.transfers (
  id                 uuid primary key default gen_random_uuid(),
  group_id           uuid not null references public.groups (id) on delete cascade,
  from_id            uuid not null,
  to_id              uuid not null,
  amount_agorot      bigint not null check (amount_agorot > 0 and amount_agorot <= 10000000000),
  status             text not null default 'pending'
                     check (status in ('pending', 'confirmed', 'rejected', 'cancelled')),
  note               text check (note is null or char_length(note) <= 200),
  client_request_id  uuid not null,
  reported_at        timestamptz not null default now(),
  resolved_at        timestamptz,
  unique (group_id, client_request_id),
  check (from_id <> to_id),
  check ((status = 'pending') = (resolved_at is null)),
  foreign key (from_id, group_id) references public.participants (id, group_id),
  foreign key (to_id, group_id) references public.participants (id, group_id)
);
create index transfers_group_status_idx on public.transfers (group_id, status);

create table public.notifications (
  id            uuid primary key default gen_random_uuid(),
  group_id      uuid not null references public.groups (id) on delete cascade,
  recipient_id  uuid not null,
  type          text not null check (type in (
                  'expense_added', 'expense_updated', 'expense_deleted',
                  'participant_joined', 'participant_removed',
                  'transfer_reported', 'transfer_confirmed', 'transfer_rejected', 'transfer_cancelled',
                  'debt_reminder')),
  payload       jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  foreign key (recipient_id, group_id) references public.participants (id, group_id)
);
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;

create table public.activity_logs (
  id           bigint generated always as identity primary key,
  group_id     uuid not null references public.groups (id) on delete cascade,
  actor_id     uuid,  -- participant the user said they are; NOT a verified identity
  action       text not null,
  entity_type  text not null,
  entity_id    uuid,
  details      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  foreign key (actor_id, group_id) references public.participants (id, group_id)
);
create index activity_logs_group_idx on public.activity_logs (group_id, created_at desc);

-- -----------------------------------------------------------------------------
-- Integrity triggers
-- Note: they also block ON DELETE CASCADE from groups. Groups are never deleted
-- by the app; an administrator deleting one must disable these triggers first.
-- -----------------------------------------------------------------------------

create function app_private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'immutable_record';
end $$;

create trigger activity_logs_immutable
  before update or delete on public.activity_logs
  for each row execute function app_private.forbid_change();

-- A transfer may only move from 'pending' to a final status, once.
create function app_private.guard_transfer() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'transfer_delete_forbidden';
  end if;
  if old.status <> 'pending' then
    raise exception 'transfer_already_resolved';
  end if;
  if new.group_id <> old.group_id or new.from_id <> old.from_id or new.to_id <> old.to_id
     or new.amount_agorot <> old.amount_agorot or new.reported_at <> old.reported_at
     or new.client_request_id <> old.client_request_id
     or new.note is distinct from old.note then
    raise exception 'transfer_fields_immutable';
  end if;
  return new;
end $$;

create trigger transfers_guard
  before update or delete on public.transfers
  for each row execute function app_private.guard_transfer();

-- created_at decides who shares an expense, so it must never change.
create function app_private.guard_expense() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.created_at <> old.created_at or new.group_id <> old.group_id
     or new.client_request_id <> old.client_request_id then
    raise exception 'expense_fields_immutable';
  end if;
  return new;
end $$;

create trigger expenses_guard
  before update on public.expenses
  for each row execute function app_private.guard_expense();

-- -----------------------------------------------------------------------------
-- Row Level Security: on everywhere, no policies → anon/authenticated see nothing.
-- -----------------------------------------------------------------------------

alter table public.groups          enable row level security;
alter table public.participants    enable row level security;
alter table public.categories      enable row level security;
alter table public.expenses        enable row level security;
alter table public.expense_shares  enable row level security;
alter table public.transfers       enable row level security;
alter table public.notifications   enable row level security;
alter table public.activity_logs   enable row level security;

-- -----------------------------------------------------------------------------
-- Private helpers
-- -----------------------------------------------------------------------------

create function app_private.hash_token(p_token text) returns bytea
language sql immutable set search_path = '' as $$
  select sha256(convert_to(p_token, 'UTF8'))
$$;

-- 32 random bytes from the server's secure random source → 43-char URL-safe string.
create function app_private.new_token() returns text
language sql volatile set search_path = '' as $$
  select translate(
           rtrim(encode(uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid()), 'base64'), '='),
           '+/', '-_')
$$;

-- Single-line text: control characters removed, whitespace collapsed, trimmed.
create function app_private.clean_line(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[[:cntrl:]]', ' ', 'g'), '\s+', ' ', 'g')), '')
$$;

-- Multi-line text: keeps line breaks, removes other control characters, trimmed.
create function app_private.clean_text(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(btrim(regexp_replace(coalesce(p, ''), '[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]', '', 'g'), E' \t\r\n'), '')
$$;

-- Resolves a link token to the internal group id; optionally locks the group row.
create function app_private.open_group(p_token text, p_lock boolean default false) returns uuid
language plpgsql set search_path = '' as $$
declare
  v_group uuid;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'invalid_group_link';
  end if;
  if p_lock then
    select g.id into v_group from public.groups g
     where g.token_hash = app_private.hash_token(p_token) for update;
  else
    select g.id into v_group from public.groups g
     where g.token_hash = app_private.hash_token(p_token);
  end if;
  if v_group is null then
    raise exception 'invalid_group_link';
  end if;
  return v_group;
end $$;

create function app_private.require_participant(p_group uuid, p_participant uuid, p_must_be_active boolean)
returns void
language plpgsql stable set search_path = '' as $$
declare
  v_found boolean;
  v_removed timestamptz;
begin
  select true, p.removed_at into v_found, v_removed
    from public.participants p
   where p.id = p_participant and p.group_id = p_group;
  if v_found is null then
    raise exception 'participant_not_found';
  end if;
  if p_must_be_active and v_removed is not null then
    raise exception 'participant_inactive';
  end if;
end $$;

create function app_private.active_count(p_group uuid) returns integer
language sql stable set search_path = '' as $$
  select count(*)::integer from public.participants p where p.group_id = p_group and p.removed_at is null
$$;

-- Rebuilds every share in the group from the expenses (see rules at the top).
create function app_private.recompute_shares(p_group uuid) returns void
language plpgsql set search_path = '' as $$
begin
  delete from public.expense_shares s where s.group_id = p_group;

  insert into public.expense_shares (expense_id, participant_id, group_id, share_agorot)
  select x.expense_id, x.participant_id, p_group,
         x.amount_agorot / x.cnt + case when x.rn <= x.amount_agorot % x.cnt then 1 else 0 end
    from (
      select e.id as expense_id, e.amount_agorot, p.id as participant_id,
             count(*) over (partition by e.id) as cnt,
             row_number() over (partition by e.id order by md5(e.id::text || p.id::text), p.id) as rn
        from public.expenses e
        join public.participants p
          on p.group_id = e.group_id
         and (p.removed_at is null or p.removed_at > e.created_at)
       where e.group_id = p_group and e.deleted_at is null
    ) x;
end $$;

create function app_private.balances(p_group uuid)
returns table (participant_id uuid, paid_agorot bigint, share_agorot bigint,
               sent_agorot bigint, received_agorot bigint, balance_agorot bigint)
language sql stable set search_path = '' as $$
  select p.id,
         coalesce(pd.total, 0)::bigint,
         coalesce(sh.total, 0)::bigint,
         coalesce(ts.total, 0)::bigint,
         coalesce(tr.total, 0)::bigint,
         (coalesce(pd.total, 0) - coalesce(sh.total, 0) + coalesce(ts.total, 0) - coalesce(tr.total, 0))::bigint
    from public.participants p
    left join (select e.payer_id as pid, sum(e.amount_agorot) as total
                 from public.expenses e
                where e.group_id = p_group and e.deleted_at is null
                group by e.payer_id) pd on pd.pid = p.id
    left join (select s.participant_id as pid, sum(s.share_agorot) as total
                 from public.expense_shares s
                where s.group_id = p_group
                group by s.participant_id) sh on sh.pid = p.id
    left join (select t.from_id as pid, sum(t.amount_agorot) as total
                 from public.transfers t
                where t.group_id = p_group and t.status = 'confirmed'
                group by t.from_id) ts on ts.pid = p.id
    left join (select t.to_id as pid, sum(t.amount_agorot) as total
                 from public.transfers t
                where t.group_id = p_group and t.status = 'confirmed'
                group by t.to_id) tr on tr.pid = p.id
   where p.group_id = p_group
   order by p.joined_at, p.id
$$;

create function app_private.balance_snapshot(p_group uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(b.participant_id::text, b.balance_agorot), '{}'::jsonb)
    from app_private.balances(p_group) b
$$;

-- Fails the whole transaction if money was created or lost.
create function app_private.assert_invariants(p_group uuid) returns void
language plpgsql stable set search_path = '' as $$
begin
  if exists (
    select 1
      from public.expenses e
      left join (select s.expense_id, sum(s.share_agorot) as total
                   from public.expense_shares s where s.group_id = p_group
                  group by s.expense_id) x on x.expense_id = e.id
     where e.group_id = p_group and e.deleted_at is null
       and coalesce(x.total, 0) <> e.amount_agorot
  ) then
    raise exception 'internal_share_mismatch';
  end if;

  if (select coalesce(sum(b.balance_agorot), 0) from app_private.balances(p_group) b) <> 0 then
    raise exception 'internal_balance_mismatch';
  end if;
end $$;

-- Greedy settlement: largest debts are matched with largest credits.
-- Produces at most (number of participants with a non-zero balance − 1) transfers.
create function app_private.settlement_suggestions(p_group uuid)
returns table (from_participant uuid, to_participant uuid, amount_agorot bigint)
language plpgsql stable set search_path = '' as $$
declare
  v_debtors uuid[];
  v_debts bigint[];
  v_creditors uuid[];
  v_credits bigint[];
  i integer := 1;
  j integer := 1;
  v_amount bigint;
begin
  select coalesce(array_agg(b.participant_id order by b.balance_agorot, b.participant_id), '{}'),
         coalesce(array_agg(-b.balance_agorot order by b.balance_agorot, b.participant_id), '{}')
    into v_debtors, v_debts
    from app_private.balances(p_group) b where b.balance_agorot < 0;

  select coalesce(array_agg(b.participant_id order by b.balance_agorot desc, b.participant_id), '{}'),
         coalesce(array_agg(b.balance_agorot order by b.balance_agorot desc, b.participant_id), '{}')
    into v_creditors, v_credits
    from app_private.balances(p_group) b where b.balance_agorot > 0;

  while i <= coalesce(array_length(v_debtors, 1), 0) and j <= coalesce(array_length(v_creditors, 1), 0) loop
    v_amount := least(v_debts[i], v_credits[j]);
    from_participant := v_debtors[i];
    to_participant := v_creditors[j];
    amount_agorot := v_amount;
    return next;
    v_debts[i] := v_debts[i] - v_amount;
    v_credits[j] := v_credits[j] - v_amount;
    if v_debts[i] = 0 then i := i + 1; end if;
    if v_credits[j] = 0 then j := j + 1; end if;
  end loop;
end $$;

create function app_private.log(p_group uuid, p_actor uuid, p_action text,
                                p_entity_type text, p_entity_id uuid, p_details jsonb)
returns void
language sql set search_path = '' as $$
  insert into public.activity_logs (group_id, actor_id, action, entity_type, entity_id, details)
  values (p_group, p_actor, p_action, p_entity_type, p_entity_id, coalesce(p_details, '{}'::jsonb))
$$;

-- Notifies every active participant except the actor, plus any removed participant
-- whose balance changed. Each recipient gets their own balance before/after.
create function app_private.notify_group(p_group uuid, p_actor uuid, p_type text,
                                         p_payload jsonb, p_before jsonb, p_after jsonb)
returns void
language sql set search_path = '' as $$
  insert into public.notifications (group_id, recipient_id, type, payload)
  select p_group, p.id, p_type,
         jsonb_strip_nulls(p_payload || jsonb_build_object(
           'actor_id', p_actor,
           'balance_before', (p_before ->> p.id::text)::bigint,
           'balance_after', (p_after ->> p.id::text)::bigint))
    from public.participants p
   where p.group_id = p_group
     and p.id is distinct from p_actor
     and (p.removed_at is null or (p_before ->> p.id::text) is distinct from (p_after ->> p.id::text))
$$;

create function app_private.notify_one(p_group uuid, p_recipient uuid, p_type text, p_payload jsonb)
returns void
language sql set search_path = '' as $$
  insert into public.notifications (group_id, recipient_id, type, payload)
  values (p_group, p_recipient, p_type, jsonb_strip_nulls(p_payload))
$$;

create function app_private.validate_expense(p_group uuid, p_description text, p_amount bigint,
                                             p_category uuid, p_date date, p_notes text)
returns void
language plpgsql stable set search_path = '' as $$
begin
  if p_description is null or char_length(p_description) > 120 then
    raise exception 'invalid_description';
  end if;
  if p_amount is null or p_amount <= 0 or p_amount > 10000000000 then
    raise exception 'invalid_amount';
  end if;
  if p_date is null or p_date < date '2000-01-01' or p_date > current_date + 366 then
    raise exception 'invalid_date';
  end if;
  if p_notes is not null and char_length(p_notes) > 1000 then
    raise exception 'invalid_notes';
  end if;
  if not exists (select 1 from public.categories c where c.id = p_category and c.group_id = p_group) then
    raise exception 'category_not_found';
  end if;
end $$;

create function app_private.expense_json(p_expense uuid) returns jsonb
language sql stable set search_path = '' as $$
  select to_jsonb(e) - 'group_id' - 'client_request_id' from public.expenses e where e.id = p_expense
$$;

-- Moves a pending transfer to confirmed / rejected / cancelled.
create function app_private.resolve_transfer(p_token text, p_actor uuid, p_transfer uuid, p_status text)
returns jsonb
language plpgsql set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_t public.transfers%rowtype;
  v_before jsonb;
  v_after jsonb;
  v_notify uuid;
begin
  select t.* into v_t from public.transfers t
   where t.id = p_transfer and t.group_id = v_group for update;
  if not found then
    raise exception 'transfer_not_found';
  end if;

  if p_status in ('confirmed', 'rejected') and p_actor is distinct from v_t.to_id then
    raise exception 'only_recipient_can_resolve';
  end if;
  if p_status = 'cancelled' and p_actor is distinct from v_t.from_id then
    raise exception 'only_sender_can_cancel';
  end if;

  if v_t.status = 'confirmed' then
    raise exception 'transfer_already_confirmed';
  end if;
  if v_t.status <> 'pending' then
    raise exception 'transfer_not_pending';
  end if;

  v_before := app_private.balance_snapshot(v_group);
  update public.transfers t
     set status = p_status, resolved_at = clock_timestamp()
   where t.id = p_transfer;
  v_after := app_private.balance_snapshot(v_group);
  perform app_private.assert_invariants(v_group);

  perform app_private.log(v_group, p_actor, 'transfer_' || p_status, 'transfer', p_transfer,
    jsonb_build_object('from_id', v_t.from_id, 'to_id', v_t.to_id, 'amount_agorot', v_t.amount_agorot));

  v_notify := case when p_status = 'cancelled' then v_t.to_id else v_t.from_id end;
  perform app_private.notify_one(v_group, v_notify, 'transfer_' || p_status,
    jsonb_build_object('transfer_id', p_transfer, 'from_id', v_t.from_id, 'to_id', v_t.to_id,
                       'amount_agorot', v_t.amount_agorot,
                       'balance_before', (v_before ->> v_notify::text)::bigint,
                       'balance_after', (v_after ->> v_notify::text)::bigint));

  return jsonb_build_object('transfer_id', p_transfer, 'status', p_status);
end $$;

-- =============================================================================
-- Public API (called from the browser via supabase.rpc)
-- Errors are raised as short English codes, e.g. 'invalid_group_link';
-- the frontend translates them to Hebrew messages.
-- =============================================================================

create function public.create_group(p_group_name text, p_creator_name text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := app_private.clean_line(p_group_name);
  v_creator text := app_private.clean_line(p_creator_name);
  v_token text := app_private.new_token();
  v_group uuid;
  v_pid uuid;
begin
  if v_name is null or char_length(v_name) > 80 then
    raise exception 'invalid_group_name';
  end if;
  if v_creator is null or char_length(v_creator) > 40 then
    raise exception 'invalid_display_name';
  end if;

  insert into public.groups (name, token_hash)
  values (v_name, app_private.hash_token(v_token))
  returning id into v_group;

  insert into public.categories (group_id, name, is_default, sort_order)
  select v_group, c.name, true, c.ord
    from unnest(array['אוכל', 'קניות', 'תחבורה', 'לינה', 'בילויים', 'ציוד', 'שונות']) with ordinality as c(name, ord);

  insert into public.participants (group_id, display_name, joined_at)
  values (v_group, v_creator, clock_timestamp())
  returning id into v_pid;

  perform app_private.log(v_group, v_pid, 'group_created', 'group', null,
    jsonb_build_object('name', v_name, 'creator', v_creator));

  -- The plain token is returned once, here, and never stored.
  return jsonb_build_object('token', v_token, 'participant_id', v_pid);
end $$;

create function public.get_group_state(p_token text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token);
begin
  return jsonb_build_object(
    'group', (select jsonb_build_object('name', g.name, 'created_at', g.created_at)
                from public.groups g where g.id = v_group),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'display_name', p.display_name, 'joined_at', p.joined_at,
               'removed_at', p.removed_at, 'is_active', p.removed_at is null)
             order by p.joined_at, p.id)
        from public.participants p where p.group_id = v_group), '[]'::jsonb),
    'categories', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'is_default', c.is_default)
             order by c.sort_order, c.created_at, c.name)
        from public.categories c where c.group_id = v_group), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'description', e.description, 'amount_agorot', e.amount_agorot,
               'payer_id', e.payer_id, 'category_id', e.category_id, 'expense_date', e.expense_date,
               'notes', e.notes, 'created_at', e.created_at, 'updated_at', e.updated_at)
             order by e.expense_date desc, e.created_at desc)
        from public.expenses e where e.group_id = v_group and e.deleted_at is null), '[]'::jsonb),
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object(
               'expense_id', s.expense_id, 'participant_id', s.participant_id, 'share_agorot', s.share_agorot))
        from public.expense_shares s where s.group_id = v_group), '[]'::jsonb),
    'transfers', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'from_id', t.from_id, 'to_id', t.to_id, 'amount_agorot', t.amount_agorot,
               'status', t.status, 'note', t.note, 'reported_at', t.reported_at, 'resolved_at', t.resolved_at)
             order by t.reported_at desc)
        from public.transfers t where t.group_id = v_group), '[]'::jsonb),
    'balances', coalesce((select jsonb_agg(to_jsonb(b)) from app_private.balances(v_group) b), '[]'::jsonb),
    'suggestions', coalesce((select jsonb_agg(to_jsonb(s)) from app_private.settlement_suggestions(v_group) s), '[]'::jsonb)
  );
end $$;

-- Adds a participant (someone joining, or added by another participant).
-- The new participant shares ALL past expenses; confirmed transfers are untouched.
create function public.add_participant(p_token text, p_display_name text, p_actor uuid default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_name text := app_private.clean_line(p_display_name);
  v_pid uuid;
  v_actor uuid;
  v_before jsonb;
  v_after jsonb;
begin
  if p_actor is not null then
    perform app_private.require_participant(v_group, p_actor, true);
  end if;
  if v_name is null or char_length(v_name) > 40 then
    raise exception 'invalid_display_name';
  end if;
  if exists (select 1 from public.participants p
              where p.group_id = v_group and p.removed_at is null and lower(p.display_name) = lower(v_name)) then
    raise exception 'display_name_taken';
  end if;
  if app_private.active_count(v_group) >= 50 then
    raise exception 'too_many_participants';
  end if;

  v_before := app_private.balance_snapshot(v_group);
  insert into public.participants (group_id, display_name, joined_at)
  values (v_group, v_name, clock_timestamp())
  returning id into v_pid;
  perform app_private.recompute_shares(v_group);
  perform app_private.assert_invariants(v_group);
  v_after := app_private.balance_snapshot(v_group);

  v_actor := coalesce(p_actor, v_pid);
  perform app_private.log(v_group, v_actor, 'participant_joined', 'participant', v_pid,
    jsonb_build_object('display_name', v_name, 'balances_before', v_before, 'balances_after', v_after));
  perform app_private.notify_group(v_group, v_actor, 'participant_joined',
    jsonb_build_object('participant_id', v_pid, 'display_name', v_name), v_before, v_after);

  return jsonb_build_object('participant_id', v_pid, 'balances_before', v_before, 'balances_after', v_after);
end $$;

-- What removing a participant would mean, shown before the user confirms.
create function public.preview_remove_participant(p_token text, p_participant uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token);
begin
  perform app_private.require_participant(v_group, p_participant, true);
  return jsonb_build_object(
    'participant_id', p_participant,
    'display_name', (select p.display_name from public.participants p where p.id = p_participant),
    'balance', (select to_jsonb(b) from app_private.balances(v_group) b where b.participant_id = p_participant),
    'open_settlements', coalesce((
      select jsonb_agg(to_jsonb(s)) from app_private.settlement_suggestions(v_group) s
       where s.from_participant = p_participant or s.to_participant = p_participant), '[]'::jsonb),
    'pending_transfers', (select count(*) from public.transfers t
                           where t.group_id = v_group and t.status = 'pending'
                             and (t.from_id = p_participant or t.to_id = p_participant)),
    'is_last_active', app_private.active_count(v_group) <= 1
  );
end $$;

-- Marks a participant as removed. History stays; their balance does not change and
-- remains open until settled; they are not included in expenses recorded from now on.
create function public.remove_participant(p_token text, p_participant uuid, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_before jsonb;
  v_after jsonb;
begin
  perform app_private.require_participant(v_group, p_actor, true);
  perform app_private.require_participant(v_group, p_participant, true);
  if app_private.active_count(v_group) <= 1 then
    raise exception 'last_active_participant';
  end if;

  v_before := app_private.balance_snapshot(v_group);
  update public.participants p set removed_at = clock_timestamp() where p.id = p_participant;
  perform app_private.recompute_shares(v_group);
  perform app_private.assert_invariants(v_group);
  v_after := app_private.balance_snapshot(v_group);
  if v_before <> v_after then
    raise exception 'internal_balance_mismatch';
  end if;

  perform app_private.log(v_group, p_actor, 'participant_removed', 'participant', p_participant,
    jsonb_build_object('balance_agorot', (v_after ->> p_participant::text)::bigint));
  perform app_private.notify_group(v_group, p_actor, 'participant_removed',
    jsonb_build_object('participant_id', p_participant,
                       'display_name', (select p.display_name from public.participants p where p.id = p_participant)),
    null, null);

  return jsonb_build_object('participant_id', p_participant,
                            'balance_agorot', (v_after ->> p_participant::text)::bigint);
end $$;

create function public.add_category(p_token text, p_name text, p_actor uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_name text := app_private.clean_line(p_name);
  v_id uuid;
begin
  perform app_private.require_participant(v_group, p_actor, true);
  if v_name is null or char_length(v_name) > 30 then
    raise exception 'invalid_category_name';
  end if;
  if exists (select 1 from public.categories c where c.group_id = v_group and lower(c.name) = lower(v_name)) then
    raise exception 'category_exists';
  end if;
  if (select count(*) from public.categories c where c.group_id = v_group) >= 50 then
    raise exception 'too_many_categories';
  end if;

  insert into public.categories (group_id, name) values (v_group, v_name) returning id into v_id;
  perform app_private.log(v_group, p_actor, 'category_added', 'category', v_id, jsonb_build_object('name', v_name));
  return jsonb_build_object('category_id', v_id);
end $$;

create function public.add_expense(
  p_token text, p_request_id uuid, p_actor uuid, p_description text, p_amount_agorot bigint,
  p_payer_id uuid, p_category_id uuid, p_expense_date date, p_notes text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_description text := app_private.clean_line(p_description);
  v_notes text := app_private.clean_text(p_notes);
  v_existing uuid;
  v_id uuid;
  v_now timestamptz;
  v_before jsonb;
  v_after jsonb;
begin
  if p_request_id is null then
    raise exception 'missing_request_id';
  end if;
  -- Same request sent twice (double click, retry) → return the first result.
  select e.id into v_existing from public.expenses e
   where e.group_id = v_group and e.client_request_id = p_request_id;
  if v_existing is not null then
    return jsonb_build_object('expense_id', v_existing, 'duplicate', true);
  end if;

  perform app_private.require_participant(v_group, p_actor, true);
  perform app_private.validate_expense(v_group, v_description, p_amount_agorot, p_category_id, p_expense_date, v_notes);
  perform app_private.require_participant(v_group, p_payer_id, true);

  v_before := app_private.balance_snapshot(v_group);
  v_now := clock_timestamp();
  insert into public.expenses (group_id, description, amount_agorot, payer_id, category_id,
                               expense_date, notes, client_request_id, created_at, updated_at)
  values (v_group, v_description, p_amount_agorot, p_payer_id, p_category_id,
          p_expense_date, v_notes, p_request_id, v_now, v_now)
  returning id into v_id;
  perform app_private.recompute_shares(v_group);
  perform app_private.assert_invariants(v_group);
  v_after := app_private.balance_snapshot(v_group);

  perform app_private.log(v_group, p_actor, 'expense_added', 'expense', v_id, app_private.expense_json(v_id));
  perform app_private.notify_group(v_group, p_actor, 'expense_added',
    jsonb_build_object('expense_id', v_id, 'description', v_description, 'amount_agorot', p_amount_agorot),
    v_before, v_after);

  return jsonb_build_object('expense_id', v_id, 'duplicate', false);
end $$;

-- p_expected_updated_at: the updated_at the user saw. If someone else edited the
-- expense in the meantime, the update is refused instead of silently overwriting.
create function public.update_expense(
  p_token text, p_actor uuid, p_expense_id uuid, p_expected_updated_at timestamptz,
  p_description text, p_amount_agorot bigint, p_payer_id uuid, p_category_id uuid,
  p_expense_date date, p_notes text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_description text := app_private.clean_line(p_description);
  v_notes text := app_private.clean_text(p_notes);
  v_old public.expenses%rowtype;
  v_before jsonb;
  v_after jsonb;
begin
  perform app_private.require_participant(v_group, p_actor, true);
  select e.* into v_old from public.expenses e
   where e.id = p_expense_id and e.group_id = v_group and e.deleted_at is null
     for update;
  if not found then
    raise exception 'expense_not_found';
  end if;
  if p_expected_updated_at is null or v_old.updated_at <> p_expected_updated_at then
    raise exception 'expense_changed_by_someone_else';
  end if;

  perform app_private.validate_expense(v_group, v_description, p_amount_agorot, p_category_id, p_expense_date, v_notes);
  -- A removed participant may stay the payer of an old expense, but cannot become one.
  perform app_private.require_participant(v_group, p_payer_id, p_payer_id <> v_old.payer_id);

  v_before := app_private.balance_snapshot(v_group);
  update public.expenses e
     set description = v_description, amount_agorot = p_amount_agorot, payer_id = p_payer_id,
         category_id = p_category_id, expense_date = p_expense_date, notes = v_notes,
         updated_at = clock_timestamp()
   where e.id = p_expense_id;
  perform app_private.recompute_shares(v_group);
  perform app_private.assert_invariants(v_group);
  v_after := app_private.balance_snapshot(v_group);

  perform app_private.log(v_group, p_actor, 'expense_updated', 'expense', p_expense_id,
    jsonb_build_object('before', to_jsonb(v_old) - 'group_id' - 'client_request_id',
                       'after', app_private.expense_json(p_expense_id)));
  perform app_private.notify_group(v_group, p_actor, 'expense_updated',
    jsonb_build_object('expense_id', p_expense_id, 'description', v_description, 'amount_agorot', p_amount_agorot),
    v_before, v_after);

  return jsonb_build_object('expense_id', p_expense_id,
    'updated_at', (select e.updated_at from public.expenses e where e.id = p_expense_id));
end $$;

create function public.delete_expense(p_token text, p_actor uuid, p_expense_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_old public.expenses%rowtype;
  v_before jsonb;
  v_after jsonb;
begin
  perform app_private.require_participant(v_group, p_actor, true);
  select e.* into v_old from public.expenses e
   where e.id = p_expense_id and e.group_id = v_group for update;
  if not found then
    raise exception 'expense_not_found';
  end if;
  if v_old.deleted_at is not null then
    return jsonb_build_object('expense_id', p_expense_id, 'already_deleted', true);
  end if;

  v_before := app_private.balance_snapshot(v_group);
  update public.expenses e
     set deleted_at = clock_timestamp(), updated_at = clock_timestamp()
   where e.id = p_expense_id;
  perform app_private.recompute_shares(v_group);
  perform app_private.assert_invariants(v_group);
  v_after := app_private.balance_snapshot(v_group);

  perform app_private.log(v_group, p_actor, 'expense_deleted', 'expense', p_expense_id,
    to_jsonb(v_old) - 'group_id' - 'client_request_id');
  perform app_private.notify_group(v_group, p_actor, 'expense_deleted',
    jsonb_build_object('expense_id', p_expense_id, 'description', v_old.description,
                       'amount_agorot', v_old.amount_agorot),
    v_before, v_after);

  return jsonb_build_object('expense_id', p_expense_id, 'already_deleted', false);
end $$;

-- "I transferred money": saved as pending. It does NOT change any balance
-- until the recipient confirms it.
create function public.report_transfer(p_token text, p_request_id uuid, p_actor uuid,
                                       p_to_id uuid, p_amount_agorot bigint, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token, true);
  v_note text := app_private.clean_line(p_note);
  v_existing uuid;
  v_id uuid;
begin
  if p_request_id is null then
    raise exception 'missing_request_id';
  end if;
  select t.id into v_existing from public.transfers t
   where t.group_id = v_group and t.client_request_id = p_request_id;
  if v_existing is not null then
    return jsonb_build_object('transfer_id', v_existing, 'duplicate', true);
  end if;

  -- Removed participants may still settle their open debts.
  perform app_private.require_participant(v_group, p_actor, false);
  perform app_private.require_participant(v_group, p_to_id, false);
  if p_actor = p_to_id then
    raise exception 'invalid_transfer_parties';
  end if;
  if p_amount_agorot is null or p_amount_agorot <= 0 or p_amount_agorot > 10000000000 then
    raise exception 'invalid_amount';
  end if;
  if v_note is not null and char_length(v_note) > 200 then
    raise exception 'invalid_notes';
  end if;

  insert into public.transfers (group_id, from_id, to_id, amount_agorot, note, client_request_id, reported_at)
  values (v_group, p_actor, p_to_id, p_amount_agorot, v_note, p_request_id, clock_timestamp())
  returning id into v_id;

  perform app_private.log(v_group, p_actor, 'transfer_reported', 'transfer', v_id,
    jsonb_build_object('from_id', p_actor, 'to_id', p_to_id, 'amount_agorot', p_amount_agorot));
  perform app_private.notify_one(v_group, p_to_id, 'transfer_reported',
    jsonb_build_object('transfer_id', v_id, 'from_id', p_actor, 'to_id', p_to_id, 'amount_agorot', p_amount_agorot));

  return jsonb_build_object('transfer_id', v_id, 'duplicate', false);
end $$;

-- Only the recipient may confirm; only a pending transfer can be confirmed, once.
create function public.confirm_transfer(p_token text, p_actor uuid, p_transfer_id uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  select app_private.resolve_transfer(p_token, p_actor, p_transfer_id, 'confirmed')
$$;

create function public.reject_transfer(p_token text, p_actor uuid, p_transfer_id uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  select app_private.resolve_transfer(p_token, p_actor, p_transfer_id, 'rejected')
$$;

create function public.cancel_transfer(p_token text, p_actor uuid, p_transfer_id uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  select app_private.resolve_transfer(p_token, p_actor, p_transfer_id, 'cancelled')
$$;

create function public.get_notifications(p_token text, p_participant uuid, p_limit integer default 50)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token);
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 200);
begin
  perform app_private.require_participant(v_group, p_participant, false);
  return jsonb_build_object(
    'unread_count', (select count(*) from public.notifications n
                      where n.recipient_id = p_participant and n.group_id = v_group and n.read_at is null),
    'items', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.created_at desc)
        from (select n.id, n.type, n.payload, n.created_at, n.read_at
                from public.notifications n
               where n.recipient_id = p_participant and n.group_id = v_group
               order by n.created_at desc
               limit v_limit) x), '[]'::jsonb)
  );
end $$;

-- Marks the given notifications (or all, when p_ids is null) as read. Returns how many.
create function public.mark_notifications_read(p_token text, p_participant uuid, p_ids uuid[] default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token);
  v_count integer;
begin
  perform app_private.require_participant(v_group, p_participant, false);
  update public.notifications n
     set read_at = clock_timestamp()
   where n.recipient_id = p_participant and n.group_id = v_group and n.read_at is null
     and (p_ids is null or n.id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end $$;

create function public.get_activity(p_token text, p_limit integer default 100)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_group uuid := app_private.open_group(p_token);
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 500);
begin
  return coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc)
      from (select a.id, a.action, a.entity_type, a.entity_id, a.actor_id,
                   p.display_name as actor_name, a.details, a.created_at
              from public.activity_logs a
              left join public.participants p on p.id = a.actor_id
             where a.group_id = v_group
             order by a.created_at desc, a.id desc
             limit v_limit) x), '[]'::jsonb);
end $$;

-- =============================================================================
-- Privileges
-- Supabase grants anon/authenticated access to new objects by default — take it
-- all away, then allow only the API functions above.
-- =============================================================================

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema app_private from public, anon, authenticated;

grant execute on function
  public.create_group(text, text),
  public.get_group_state(text),
  public.add_participant(text, text, uuid),
  public.preview_remove_participant(text, uuid),
  public.remove_participant(text, uuid, uuid),
  public.add_category(text, text, uuid),
  public.add_expense(text, uuid, uuid, text, bigint, uuid, uuid, date, text),
  public.update_expense(text, uuid, uuid, timestamptz, text, bigint, uuid, uuid, date, text),
  public.delete_expense(text, uuid, uuid),
  public.report_transfer(text, uuid, uuid, uuid, bigint, text),
  public.confirm_transfer(text, uuid, uuid),
  public.reject_transfer(text, uuid, uuid),
  public.cancel_transfer(text, uuid, uuid),
  public.get_notifications(text, uuid, integer),
  public.mark_notifications_read(text, uuid, uuid[]),
  public.get_activity(text, integer)
to anon, authenticated;
