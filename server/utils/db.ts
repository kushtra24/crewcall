// Supabase access for server routes, through its REST API (PostgREST) with the secret key.
// The secret key bypasses row-level security, so it is only ever used here, never sent to the browser.
import type { Client, CrewEvent, Invitation, QualificationRequest, Shift, Student } from '#shared/types/crewcall'

export type Row = Record<string, any>

export async function db<T = Row[]>(path: string, opts: { method?: 'GET' | 'POST' | 'PATCH' | 'DELETE', body?: unknown, onConflict?: 'ignore' | 'merge' } = {}) {
  const { supabaseUrl, supabaseSecretKey } = useRuntimeConfig()
  if (!supabaseSecretKey) throw createError({ statusCode: 500, message: 'NUXT_SUPABASE_SECRET_KEY fehlt (siehe .env.example)' })
  try {
    return await $fetch<T>(`${supabaseUrl}/rest/v1/${path}`, {
      method: opts.method ?? 'GET',
      body: opts.body as Record<string, unknown> | undefined,
      headers: {
        apikey: supabaseSecretKey,
        Prefer: ['return=representation', opts.onConflict && `resolution=${opts.onConflict}-duplicates`].filter(Boolean).join(','),
      },
    })
  }
  catch (err: any) {
    const status = err?.response?.status
    // 4xx = the data broke a rule in the database (enum, check, foreign key): the caller sent something invalid.
    if (status && status < 500) throw createError({ statusCode: 400, message: err.data?.message ?? 'Ungültige Daten' })
    throw createError({ statusCode: 503, message: `Datenbank nicht erreichbar (npm run db:start?): ${err?.message}` })
  }
}

// Input checks at the API boundary. Enums, ranges and references are enforced by the database itself.
const bad = (name: string) => createError({ statusCode: 400, message: `${name} fehlt oder ist ungültig` })
export const str = (v: unknown, name: string, max = 2000) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw bad(name)
  return v.trim()
}
export const optStr = (v: unknown, name: string, max = 2000) => (v === undefined || v === null || v === '' ? null : str(v, name, max))
export const num = (v: unknown, name: string) => {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw bad(name)
  return v
}
export const list = (v: unknown, name: string) => {
  if (!Array.isArray(v) || v.some(x => typeof x !== 'string')) throw bad(name)
  return v as string[]
}
export const localDateTime = (v: unknown, name: string) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) throw bad(name)
  return `${v.replace('T', ' ')} Europe/Vienna` // shift times are Vienna wall-clock times
}

// Database rows → the app's types (shared/types/crewcall.ts)
const iso = (v: string | null) => (v ? new Date(v).toISOString() : undefined)
const vienna = (v: string) => new Date(v).toLocaleString('sv-SE', { timeZone: 'Europe/Vienna' }).slice(0, 16).replace(' ', 'T')

export const CLIENT_SELECT = '*,client_venues(venue_id)'
export const STUDENT_SELECT = '*,student_client_shifts(client_id,shifts),client_blocks(client_id),student_week_availability(week_start,availability)'

export const toClient = (c: Row): Client => ({
  id: c.id,
  name: c.name,
  venueIds: c.client_venues.map((v: Row) => v.venue_id),
  type: c.type ?? undefined,
  uid: c.uid ?? undefined,
  address: c.company_street ? { street: c.company_street, zip: c.company_zip, city: c.company_city } : undefined,
  billingAddress: c.billing_same_as_company ? undefined : { street: c.billing_street, zip: c.billing_zip, city: c.billing_city },
  contact: c.contact_name ? { name: c.contact_name, role: c.contact_role ?? '', phone: c.contact_phone ?? '', email: c.contact_email ?? '' } : undefined,
  source: c.source,
})

export const toStudent = (s: Row): Student => ({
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
  telegramLinked: s.telegram_chat_id != null || undefined,
  availability: s.availability,
  availabilityByWeek: s.student_week_availability.length
    ? Object.fromEntries(s.student_week_availability.map((w: Row) => [w.week_start, w.availability]))
    : undefined,
  shiftsByClient: Object.fromEntries(s.student_client_shifts.map((x: Row) => [x.client_id, x.shifts])),
  blockedByClients: s.client_blocks.map((x: Row) => x.client_id),
  deactivatedAt: iso(s.deactivated_at),
  erasedAt: iso(s.erased_at),
})

export const toEvent = (e: Row): CrewEvent => ({
  id: e.id,
  name: e.name,
  clientId: e.client_id,
  venueId: e.venue_id,
  date: e.date,
  dresscode: e.dresscode,
  meetingPoint: e.meeting_point,
  contact: e.contact_member_id ? { kind: 'team', memberId: e.contact_member_id } : { kind: 'client', text: e.contact_text },
  demo: e.demo,
  cancelledAt: iso(e.cancelled_at),
  cancelReason: e.cancel_reason ?? undefined,
})

export const toShift = (s: Row): Shift => ({
  id: s.id,
  eventId: s.event_id,
  role: s.role,
  start: vienna(s.starts_at),
  end: vienna(s.ends_at),
  places: s.places,
  hourlyPay: Number(s.hourly_pay),
  requiredTrainings: s.required_trainings,
  cancelledAt: iso(s.cancelled_at),
  cancelReason: s.cancel_reason ?? undefined,
})

export const toInvitation = (i: Row): Invitation => ({
  id: i.id,
  shiftId: i.shift_id,
  studentId: i.student_id,
  status: i.status,
  sentAt: iso(i.sent_at)!,
  respondedAt: iso(i.responded_at),
  onSite: i.on_site_status ? { status: i.on_site_status, at: iso(i.on_site_at)!, lateMinutes: i.late_minutes ?? undefined } : undefined,
  withdrawnReason: i.withdrawn_reason ?? undefined,
})

export const toRequest = (r: Row): QualificationRequest => ({
  id: r.id,
  studentId: r.student_id,
  qualification: r.role ? { kind: 'role', value: r.role } : { kind: 'training', value: r.training },
  note: r.note,
  status: r.status,
  createdAt: iso(r.created_at)!,
  decidedAt: iso(r.decided_at),
})

export const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id, undefined, { numeric: true }) // s2 before s10
export const one = <T>(rows: T[]) => {
  if (!rows[0]) throw createError({ statusCode: 404, message: 'Nicht gefunden' })
  return rows[0]
}
