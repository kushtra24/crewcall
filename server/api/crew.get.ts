// Everything the app needs on start, shaped like shared/types/crewcall.ts.
// ponytail: no auth check and no paging yet (whole pool in one response, PostgREST caps at 1000 rows per table).
// TODO: Add the session check with real logins; page or filter once the pool outgrows that.
import type { TeamMember, Venue } from '#shared/types/crewcall'

export default defineEventHandler(async () => {
  const [team, venues, clients, students, events, shifts, invitations, requests] = await Promise.all([
    db('team_members?select=*'),
    db('venues?select=*'),
    db(`clients?select=${CLIENT_SELECT}`),
    db(`students?select=${STUDENT_SELECT}`),
    db('events?select=*'),
    db('shifts?select=*'),
    db('invitations?select=*&order=sent_at'),
    db('qualification_requests?select=*&order=created_at.desc'),
  ])
  return {
    team: (team as TeamMember[]).sort(byId),
    venues: (venues as Venue[]).sort(byId),
    clients: clients.map(toClient).sort(byId),
    students: students.map(toStudent).sort(byId),
    events: events.map(toEvent).sort(byId),
    shifts: shifts.map(toShift).sort(byId),
    invitations: invitations.map(toInvitation),
    requests: requests.map(toRequest),
  }
})
