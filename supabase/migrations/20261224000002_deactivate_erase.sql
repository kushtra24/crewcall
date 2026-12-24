-- Soft delete of staff (deactivate / reactivate) and GDPR erasure of a deactivated person.
alter table students add column deactivated_at timestamptz, add column erased_at timestamptz;

-- Deactivate: open and confirmed invitations for shifts that haven't started become 'cancelled',
-- so their places are free again. Returns the invitations that changed (with their old status).
create function deactivate_student(p_student text)
returns table (id text, previous invitation_status) language plpgsql as $$
begin
  update students set deactivated_at = now() where students.id = p_student and deactivated_at is null and erased_at is null;
  return query
    with changed as (
      select i.id, i.status from invitations i join shifts s on s.id = i.shift_id
      where i.student_id = p_student and i.status in ('invited', 'accepted') and s.starts_at > now()
      for update of i
    ), upd as (
      update invitations i set status = 'cancelled', responded_at = now() from changed c where i.id = c.id returning i.id
    )
    select c.id, c.status from changed c;
end $$;

-- GDPR erasure ("Recht auf Löschung"): every personal field and personal table goes. The row stays as an
-- anonymous stub, so past shifts keep their head counts (who worked is no longer known).
create function erase_student(p_student text)
returns void language plpgsql as $$
begin
  if not exists (select 1 from students where id = p_student and deactivated_at is not null and erased_at is null) then
    raise exception 'Nur deaktivierte Personen können gelöscht werden';
  end if;
  delete from student_week_availability where student_id = p_student;
  delete from student_client_shifts where student_id = p_student;
  delete from client_blocks where student_id = p_student;
  delete from qualification_requests where student_id = p_student;
  update invitations set withdrawn_reason = null, late_minutes = null where student_id = p_student;
  update students set
    first_name = 'Gelöschte', last_name = 'Person', lat = 0, lng = 0, roles = '{}', trainings = '{}',
    rating = 0, reliability = 0, hours_this_month = 0, availability = '{}', telegram_connected = false,
    telegram_chat_id = null, telegram_link_token = null, telegram_link_expires_at = null, erased_at = now()
  where id = p_student;
end $$;

-- Deactivated people can't take a shift any more (also not by changing their mind on a declined one).
create or replace function respond_invitation(p_shift text, p_student text, p_accept boolean)
returns setof invitations language plpgsql as $$
declare
  v_places int;
  v_taken int;
begin
  select places into v_places from shifts where id = p_shift and cancelled_at is null for update;
  if not found or exists (select 1 from students where id = p_student and deactivated_at is not null) then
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

revoke execute on function deactivate_student, erase_student from public, anon, authenticated;
grant execute on function deactivate_student, erase_student to service_role;
