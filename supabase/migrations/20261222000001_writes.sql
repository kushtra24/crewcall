-- Seeded demo events keep simulated replies and check-ins; real events (demo = false) never do.
alter table events add column demo boolean not null default false;

-- New people start without a rating (0 = noch keine Bewertung).
alter table students drop constraint students_rating_check;
alter table students add constraint students_rating_check check (rating between 0 and 5);

-- A student answers an invitation. The shift row is locked, so two people accepting the last place
-- at the same moment can't both get it: first come, first served, everyone still waiting gets 'full'.
create function respond_invitation(p_shift text, p_student text, p_accept boolean)
returns setof invitations language plpgsql as $$
declare
  v_places int;
  v_taken int;
begin
  select places into v_places from shifts where id = p_shift for update;
  select count(*) into v_taken from invitations where shift_id = p_shift and status = 'accepted';

  update invitations
  set status = case when not p_accept then 'declined' when v_taken >= v_places then 'full' else 'accepted' end::invitation_status,
      responded_at = now()
  where shift_id = p_shift and student_id = p_student and status = 'invited';

  if (select count(*) from invitations where shift_id = p_shift and status = 'accepted') >= v_places then
    update invitations set status = 'full', responded_at = now() where shift_id = p_shift and status = 'invited';
  end if;

  return query select * from invitations where shift_id = p_shift;
end $$;

-- A planner approves or rejects a role/training request; approval adds it to the student in the same step.
create function decide_request(p_id text, p_approve boolean)
returns void language plpgsql as $$
declare r qualification_requests;
begin
  update qualification_requests
  set status = case when p_approve then 'approved' else 'rejected' end::request_status, decided_at = now()
  where id = p_id and status = 'open'
  returning * into r;
  if not found or not p_approve then return; end if;
  update students set
    roles = case when r.role is null or r.role = any(roles) then roles else roles || r.role end,
    trainings = case when r.training is null or r.training = any(trainings) then trainings else trainings || r.training end
  where id = r.student_id;
end $$;

-- Only the server (secret key) may call these.
revoke execute on function respond_invitation, decide_request from public, anon, authenticated;
grant execute on function respond_invitation, decide_request to service_role;
