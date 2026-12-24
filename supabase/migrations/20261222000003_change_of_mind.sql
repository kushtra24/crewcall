-- Which answer the Telegram message currently shows; messages are updated whenever it differs from status
-- (accepted, then cancelled; declined, then accepted after all).
alter table invitations add column telegram_shown_status invitation_status;
update invitations set telegram_shown_status = status where telegram_message_id is not null;

-- Same as before, plus: someone who declined may still accept while places are free.
create or replace function respond_invitation(p_shift text, p_student text, p_accept boolean)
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
  where shift_id = p_shift and student_id = p_student
    and (status = 'invited' or (p_accept and status = 'declined'));

  if (select count(*) from invitations where shift_id = p_shift and status = 'accepted') >= v_places then
    update invitations set status = 'full', responded_at = now() where shift_id = p_shift and status = 'invited';
  end if;

  return query select * from invitations where shift_id = p_shift;
end $$;
