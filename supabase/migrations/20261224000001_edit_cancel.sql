-- Editing and cancelling events and shifts. Cancelled rows stay for the record, with the reason.
alter table events add column cancelled_at timestamptz, add column cancel_reason text;
alter table shifts add column cancelled_at timestamptz, add column cancel_reason text;

-- Cancel a shift: open and confirmed invitations become 'cancelled', so every count of confirmed or
-- waiting people drops them automatically. Returns the invitations that changed (with their old status).
create function cancel_shift(p_shift text, p_reason text)
returns table (id text, previous invitation_status) language plpgsql as $$
begin
  update shifts set cancelled_at = now(), cancel_reason = p_reason where shifts.id = p_shift and cancelled_at is null;
  return query
    with changed as (
      select i.id, i.status from invitations i where i.shift_id = p_shift and i.status in ('invited', 'accepted') for update
    ), upd as (
      update invitations i set status = 'cancelled', responded_at = now() from changed c where i.id = c.id returning i.id
    )
    select c.id, c.status from changed c;
end $$;

create function cancel_event(p_event text, p_reason text)
returns table (id text, previous invitation_status) language plpgsql as $$
declare s text;
begin
  update events set cancelled_at = now(), cancel_reason = p_reason where events.id = p_event and cancelled_at is null;
  for s in select shifts.id from shifts where event_id = p_event and cancelled_at is null loop
    return query select * from cancel_shift(s, p_reason);
  end loop;
end $$;

-- New date for an event: its shifts move by the same number of days, keeping their Vienna wall-clock times
-- (also across a daylight-saving change).
create function move_event(p_event text, p_date date)
returns void language plpgsql as $$
declare d int;
begin
  select p_date - date into d from events where id = p_event for update;
  if d is null or d = 0 then return; end if;
  update events set date = p_date where id = p_event;
  update shifts set
    starts_at = ((starts_at at time zone 'Europe/Vienna') + make_interval(days => d)) at time zone 'Europe/Vienna',
    ends_at = ((ends_at at time zone 'Europe/Vienna') + make_interval(days => d)) at time zone 'Europe/Vienna'
  where event_id = p_event;
end $$;

-- Answers to a cancelled shift change nothing.
create or replace function respond_invitation(p_shift text, p_student text, p_accept boolean)
returns setof invitations language plpgsql as $$
declare
  v_places int;
  v_taken int;
begin
  select places into v_places from shifts where id = p_shift and cancelled_at is null for update;
  if not found then
    return query select * from invitations where shift_id = p_shift;
    return;
  end if;
  select count(*) into v_taken from invitations where shift_id = p_shift and status = 'accepted';

  update invitations
  set status = case when not p_accept then 'declined' when v_taken >= v_places then 'full' else 'accepted' end::invitation_status,
      responded_at = now()
  where shift_id = p_shift and student_id = p_student
    and (status = 'invited' or (p_accept and status = 'declined'));

  if (select count(*) from invitations where shift_id = p_shift and status = 'accepted') >= v_places then
    update invitations set status = 'full', responded_at = now() where shift_id = p_shift and status = 'invited';
  end if;

  return query select * from invitations where shift_id = p_shift;
end $$;

revoke execute on function cancel_shift, cancel_event, move_event from public, anon, authenticated;
grant execute on function cancel_shift, cancel_event, move_event to service_role;
