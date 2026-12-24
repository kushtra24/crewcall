-- "Platz frei geworden": when a confirmed place frees up (or places are added), everyone who got "full"
-- on that shift is invited again; first come, first served as before (respond_invitation closes the rest).
-- Only for shifts that haven't started and aren't cancelled; deactivated people are skipped.
create function reoffer_places(p_shift text)
returns setof text language plpgsql as $$
declare v_open int;
begin
  -- same lock as respond_invitation, so an answer and a re-offer never interleave
  select places - (select count(*) from invitations where shift_id = p_shift and status = 'accepted') into v_open
  from shifts where id = p_shift and cancelled_at is null and starts_at > now() for update;
  if not found or v_open <= 0 then return; end if;
  return query
    update invitations i set status = 'invited', responded_at = null, sent_at = now()
    from students s
    where s.id = i.student_id and s.deactivated_at is null and i.shift_id = p_shift and i.status = 'full'
    returning i.id;
end $$;

revoke execute on function reoffer_places from public, anon, authenticated;
grant execute on function reoffer_places to service_role;
