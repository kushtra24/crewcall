// Everything the app needs, read from Supabase in one go and shaped like shared/types/crewcall.ts.
// Runs on the server: the secret key bypasses row-level security and must never reach the browser.
// ponytail: no auth check and no paging yet (whole pool in one response, PostgREST caps at 1000 rows per table).
// Add the session check with real logins; page or filter once the pool outgrows that.
import type { Client, CrewEvent, Invitation, QualificationRequest, Shift, Student, TeamMember, Venue } from '#shared/types/crewcall'

type Row = Record<string, any>

const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id, undefined, { numeric: true }) // s2 before s10
const iso = (v: string | null) => (v ? new Date(v).toISOString() : undefined)
// Shift times are local wall-clock strings in the app ("2026-12-24T14:00")
const vienna = (v: string) => new Date(v).toLocaleString('sv-SE', { timeZone: 'Europe/Vienna' }).slice(0, 16).replace(' ', 'T')

export default defineEventHandler(async () => {
  const { supabaseUrl, supabaseSecretKey } = useRuntimeConfig()
  if (!supabaseSecretKey) throw createError({ statusCode: 500, statusMessage: 'NUXT_SUPABASE_SECRET_KEY fehlt (siehe .env.example)' })
  const get = (path: string) => $fetch<Row[]>(`${supabaseUrl}/rest/v1/${path}`, { headers: { apikey: supabaseSecretKey } })

  const [team, venues, clients, students, events, shifts, invitations, requests] = await Promise.all([
    get('team_members?select=*'),
    get('venues?select=*'),
    get('clients?select=*,client_venues(venue_id)'),
    get('students?select=*,student_client_shifts(client_id,shifts),client_blocks(client_id),student_week_availability(week_start,availability)'),
    get('events?select=*'),
    get('shifts?select=*'),
    get('invitations?select=*'),
    get('qualification_requests?select=*&order=created_at.desc'),
  ]).catch((err) => {
    throw createError({ statusCode: 503, statusMessage: `Datenbank nicht erreichbar (npm run db:start?): ${err.message}` })
  })

  return {
    team: (team as TeamMember[]).sort(byId),
    venues: (venues as Venue[]).sort(byId),
    clients: clients.map((c): Client => ({
      id: c.id,
      name: c.name,
      venueIds: c.client_venues.map((v: Row) => v.venue_id),
      type: c.type ?? undefined,
      uid: c.uid ?? undefined,
      billingAddress: c.billing_address ?? undefined,
      contact: c.contact_name ? { name: c.contact_name, role: c.contact_role ?? '', phone: c.contact_phone ?? '', email: c.contact_email ?? '' } : undefined,
      source: c.source,
    })).sort(byId),
    students: students.map((s): Student => ({
      id: s.id,
      firstName: s.first_name,
      lastName: s.last_name,
      city: s.city,
      lat: s.lat,
      lng: s.lng,
      roles: s.roles,
      trainings: s.trainings,
      rating: Number(s.rating),
      reliability: Number(s.reliability),
      hoursThisMonth: s.hours_this_month,
      telegramConnected: s.telegram_connected,
      availability: s.availability,
      availabilityByWeek: s.student_week_availability.length
        ? Object.fromEntries(s.student_week_availability.map((w: Row) => [w.week_start, w.availability]))
        : undefined,
      shiftsByClient: Object.fromEntries(s.student_client_shifts.map((x: Row) => [x.client_id, x.shifts])),
      blockedByClients: s.client_blocks.map((x: Row) => x.client_id),
    })).sort(byId),
    events: events.map((e): CrewEvent => ({
      id: e.id,
      name: e.name,
      clientId: e.client_id,
      venueId: e.venue_id,
      date: e.date,
      dresscode: e.dresscode,
      meetingPoint: e.meeting_point,
      contact: e.contact_member_id ? { kind: 'team', memberId: e.contact_member_id } : { kind: 'client', text: e.contact_text },
    })).sort(byId),
    shifts: shifts.map((s): Shift => ({
      id: s.id,
      eventId: s.event_id,
      role: s.role,
      start: vienna(s.starts_at),
      end: vienna(s.ends_at),
      places: s.places,
      hourlyPay: Number(s.hourly_pay),
      requiredTrainings: s.required_trainings,
    })).sort(byId),
    invitations: invitations.map((i): Invitation => ({
      id: i.id,
      shiftId: i.shift_id,
      studentId: i.student_id,
      status: i.status,
      sentAt: iso(i.sent_at)!,
      respondedAt: iso(i.responded_at),
      onSite: i.on_site_status ? { status: i.on_site_status, at: iso(i.on_site_at)!, lateMinutes: i.late_minutes ?? undefined } : undefined,
      withdrawnReason: i.withdrawn_reason ?? undefined,
    })).sort(byId),
    requests: requests.map((r): QualificationRequest => ({
      id: r.id,
      studentId: r.student_id,
      qualification: r.role ? { kind: 'role', value: r.role } : { kind: 'training', value: r.training },
      note: r.note,
      status: r.status,
      createdAt: iso(r.created_at)!,
      decidedAt: iso(r.decided_at),
    })),
  }
})
