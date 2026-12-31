import type { Client, CrewEvent, Invitation, InvitationStatus, OnSiteStatus, Qualification, QualificationRequest, Shift, Student, TeamMember, Venue, WeekAvailability } from '#shared/types/crewcall'
import type { Tone } from '~/components/StatusPill.vue'

// Module-level state, loaded from the database by loadCrew() (app/plugins/crew.client.ts).
// Every change goes through a server route (server/api) and the saved row comes back into this state.
const invitations = ref<Invitation[]>([])
// reactive arrays: pages keep using shifts.filter(...), and push() updates every page
const shifts = reactive<Shift[]>([])
const events = reactive<CrewEvent[]>([])
const students = reactive<Student[]>([])
const clients = reactive<Client[]>([])
const venues = reactive<Venue[]>([])
const team = reactive<TeamMember[]>([])
const requests = ref<QualificationRequest[]>([])

/** Last failed save, shown as a banner by the layouts. */
const crewError = ref<string>()
/** A save is running: forms disable their submit button so nothing is created twice. */
const busy = ref(0)

async function api<T>(url: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<T> {
  busy.value++
  try {
    crewError.value = undefined
    return await $fetch<T>(url, { method, body: body as Record<string, unknown> })
  }
  catch (err: any) {
    crewError.value = err?.data?.message ?? err?.data?.statusMessage ?? 'Speichern fehlgeschlagen'
    throw err
  }
  finally {
    busy.value--
  }
}

/** Merge rows into a list by id, updating objects in place: pages hold references to them (e.g. the open shift). */
function put<T extends { id: string }>(list: T[], rows: T[], prune = false) {
  const incoming = new Set(rows.map(r => r.id))
  if (prune) for (let i = list.length - 1; i >= 0; i--) if (!incoming.has(list[i]!.id)) list.splice(i, 1)
  const current = new Map(list.map(x => [x.id, x]))
  for (const row of rows) {
    const cur = current.get(row.id) as Record<string, unknown> | undefined
    if (!cur) {
      list.push(row)
      continue
    }
    for (const k of Object.keys(cur)) if (!(k in row)) delete cur[k] // e.g. onSite cleared
    Object.assign(cur, row)
  }
}

export async function loadCrew() {
  const d = await $fetch('/api/crew')
  put(invitations.value, d.invitations, true)
  put(requests.value, d.requests, true)
  put(shifts, d.shifts, true)
  put(events, d.events, true)
  put(students, d.students, true)
  put(clients, d.clients, true)
  put(venues, d.venues, true)
  put(team, d.team, true)
}

// Replies, check-ins and requests from other people (students on their phones, other planners).
// ponytail: polling every 4 s while the tab is visible; Supabase Realtime once there are real logins.
export function startLive() {
  setInterval(async () => {
    if (document.hidden) return
    const d = await $fetch('/api/live').catch(() => undefined)
    if (!d) return
    put(invitations.value, d.invitations, true)
    put(requests.value, d.requests, true)
    requests.value.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    // linked on a phone meanwhile: they answer in Telegram, the demo must not answer for them
    for (const s of students) s.telegramLinked = d.linked.includes(s.id) || undefined
  }, 4000)
}

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)

export function useCrew() {
  const count = (shiftId: string, status: InvitationStatus) =>
    invitations.value.filter(i => i.shiftId === shiftId && i.status === status).length
  const filled = (s: Shift) => count(s.id, 'accepted')

  /** Staffing summary of one event; shared by dashboard and events list so both say the same thing. */
  function eventSummary(e: CrewEvent) {
    // Cancelled shifts don't count; a cancelled event says so instead of showing open places.
    const es = shifts.filter(s => s.eventId === e.id && !s.cancelledAt).sort((a, b) => a.start.localeCompare(b.start))
    const f = sum(es, filled)
    const p = sum(es, s => s.places)
    const start = es[0]?.start ?? `${e.date}T00:00`
    const end = es.map(s => s.end).sort().at(-1) ?? start
    const status: { tone: Tone, label: string }
      = e.cancelledAt ? { tone: 'pending', label: 'Abgesagt' }
        : !es.length ? { tone: 'pending', label: 'Keine Schichten' }
        : f >= p ? { tone: 'confirmed', label: 'Voll besetzt' }
          : hoursUntil(start) <= 48 ? { tone: 'cancelled', label: `${p - f} offen · dringend` }
            : { tone: 'invited', label: `${p - f} offen` }
    const roles = es.map(s => ({ id: s.id, label: roleLabel[s.role], f: filled(s), p: s.places }))
    return { start, end, f, p, status, roles, full: !e.cancelledAt && es.length > 0 && f >= p, cancelled: !!e.cancelledAt }
  }

  const isDemo = (shift: Shift) => !!events.find(e => e.id === shift.eventId)?.demo

  /** Send invitations for a shift. On demo events, replies are simulated a few seconds later. */
  async function invite(shift: Shift, studentIds: string[]) {
    const rows = await api<Invitation[]>('/api/invitations', 'POST', { shiftId: shift.id, studentIds })
    put(invitations.value, rows)
    simulateReplies(shift, rows)
  }

  /** Demo events only: invited people answer by themselves, except those with a real Telegram chat (they answer themselves). */
  function simulateReplies(shift: Shift, rows: Invitation[]) {
    if (!isDemo(shift)) return // real event: students answer in Telegram or the app
    for (const r of rows.filter(r => !students.find(s => s.id === r.studentId)?.telegramLinked)) setTimeout(() => respond(shift, r.studentId, Math.random() < 0.75), 2000 + Math.random() * 8000)
  }

  /** A student tapped Annehmen/Ablehnen. First come, first served is decided by the database. */
  async function respond(shift: Shift, studentId: string, accept: boolean) {
    put(invitations.value, await api<Invitation[]>('/api/invitations/respond', 'POST', { shiftId: shift.id, studentId, accept }))
  }

  /** Student asks for a role or training; nothing changes for matching until a planner approves. */
  async function requestQualification(studentId: string, qualification: Qualification, note: string) {
    const row = await api<QualificationRequest>('/api/requests', 'POST', { studentId, kind: qualification.kind, value: qualification.value, note })
    requests.value.unshift(row)
  }

  async function decide(req: QualificationRequest, approve: boolean) {
    const d = await api<{ request: QualificationRequest, student: Student }>(`/api/requests/${req.id}`, 'POST', { approve })
    put(requests.value, [d.request])
    put(students, [d.student])
  }

  async function setOnSite(inv: Invitation, status: OnSiteStatus, lateMinutes?: number) {
    put(invitations.value, [await api<Invitation>(`/api/invitations/${inv.id}`, 'PATCH', { onSiteStatus: status, lateMinutes })])
  }

  /** Confirmed person drops out. The place is open again, so the shift shows up as needing a replacement. */
  /** Last-minute cancellation; the freed place is offered again to everyone who got "full" (server side). */
  async function withdraw(inv: Invitation, reason: string) {
    const d = await api<{ invitation: Invitation, reoffered: Invitation[] }>(`/api/invitations/${inv.id}`, 'PATCH', { withdrawnReason: reason })
    put(invitations.value, [d.invitation, ...d.reoffered])
    simulateReplies(shifts.find(s => s.id === inv.shiftId)!, d.reoffered)
    return d.reoffered.length
  }

  /**
   * Demo events only. Plays out a shift start in ~15 s: people report "unterwegs", arrive, start working,
   * one runs late, one cancels. Live, each step is a Telegram button press ("Bin unterwegs", "Bin da").
   */
  function simulateShiftStart(shift: Shift) {
    if (!isDemo(shift)) return
    const crew = invitations.value.filter(i => i.shiftId === shift.id && i.status === 'accepted')
    crew.forEach((inv, n) => {
      const t = (s: number) => (s + n * 0.7) * 1000
      if (n === 1 && crew.length >= 3) {
        setTimeout(() => withdraw(inv, 'Krank gemeldet (Telegram)'), t(3))
        return
      }
      setTimeout(() => setOnSite(inv, 'unterwegs'), t(1))
      if (n === 2) {
        setTimeout(() => setOnSite(inv, 'verspaetet', 15), t(5))
        return
      }
      setTimeout(() => setOnSite(inv, 'angekommen'), t(6))
      if (n % 2 === 0) setTimeout(() => setOnSite(inv, 'arbeitet'), t(11))
    })
  }

  async function createEvent(input: Omit<CrewEvent, 'id'>) {
    const row = await api<CrewEvent>('/api/events', 'POST', input)
    events.push(row)
    return row
  }

  async function createShift(input: Omit<Shift, 'id'>) {
    const row = await api<Shift>('/api/shifts', 'POST', input)
    shifts.push(row)
    return row
  }

  async function createClient(input: Omit<Client, 'id' | 'venueIds'> & { venues: Pick<Venue, 'name' | 'address' | 'city'>[] }) {
    const d = await api<{ client: Client, venues: Venue[] }>('/api/clients', 'POST', input)
    venues.push(...d.venues)
    clients.push(d.client)
    return d.client
  }

  async function createStudent(input: Pick<Student, 'firstName' | 'lastName' | 'city' | 'roles' | 'trainings'>) {
    const row = await api<Student>('/api/students', 'POST', input)
    students.push(row)
    return row
  }

  /** availability + week (one week) or + dropWeek (new standard week), or telegramConnected. */
  type EventInput = Omit<CrewEvent, 'id' | 'demo' | 'cancelledAt' | 'cancelReason'>
  type ShiftInput = Omit<Shift, 'id' | 'eventId' | 'cancelledAt' | 'cancelReason'>
  const drop = <T extends { id: string }>(list: T[], keep: (x: T) => boolean) => {
    for (let i = list.length - 1; i >= 0; i--) if (!keep(list[i]!)) list.splice(i, 1)
  }

  /** Edit an event; a new date moves its shifts. Confirmed people are told by Telegram (server side). */
  async function updateEvent(id: string, input: EventInput) {
    const d = await api<{ event: CrewEvent, shifts: Shift[] }>(`/api/events/${id}`, 'PATCH', input)
    put(events, [d.event])
    put(shifts, d.shifts)
  }

  async function cancelEvent(id: string, reason: string) {
    const d = await api<{ event: CrewEvent, shifts: Shift[], invitations: Invitation[] }>(`/api/events/${id}/cancel`, 'POST', { reason })
    put(events, [d.event])
    put(shifts, d.shifts)
    put(invitations.value, d.invitations)
  }

  /** Only possible while nobody was invited yet. */
  async function deleteEvent(id: string) {
    await api(`/api/events/${id}`, 'DELETE')
    drop(shifts, s => s.eventId !== id)
    drop(events, e => e.id !== id)
  }

  async function updateShift(id: string, input: ShiftInput) {
    const d = await api<{ shift: Shift, reoffered: Invitation[] }>(`/api/shifts/${id}`, 'PATCH', input)
    put(shifts, [d.shift])
    put(invitations.value, d.reoffered)
    simulateReplies(d.shift, d.reoffered)
  }

  async function cancelShift(id: string, reason: string) {
    const d = await api<{ shift: Shift, invitations: Invitation[] }>(`/api/shifts/${id}/cancel`, 'POST', { reason })
    put(shifts, [d.shift])
    put(invitations.value, d.invitations)
  }

  async function deleteShift(id: string) {
    await api(`/api/shifts/${id}`, 'DELETE')
    drop(shifts, s => s.id !== id)
  }

  // Only people still working with us; the full list keeps everyone for past shifts.
  const activeStudents = computed(() => students.filter(s => !s.deactivatedAt))

  /** Soft delete; upcoming invitations are cancelled on the server. */
  async function deactivateStudent(id: string) {
    const d = await api<{ student: Student, invitations: Invitation[], reoffered: Invitation[] }>(`/api/students/${id}/deactivate`, 'POST')
    put(students, [d.student])
    put(invitations.value, [...d.invitations, ...d.reoffered])
  }
  async function reactivateStudent(id: string) {
    put(students, [await api<Student>(`/api/students/${id}/reactivate`, 'POST')])
  }
  /** GDPR erasure; only for deactivated people, cannot be undone. */
  async function eraseStudent(id: string) {
    put(students, [await api<Student>(`/api/students/${id}/erase`, 'POST')])
  }

  /** Fresh copy of one person, e.g. while waiting for the Telegram link to complete. */
  async function refreshStudent(id: string) {
    const row = await $fetch<Student>(`/api/students/${id}`).catch(() => undefined)
    if (row) put(students, [row])
    return row
  }

  async function updateStudent(id: string, body: { availability?: WeekAvailability, week?: string, dropWeek?: string, telegramConnected?: true }) {
    put(students, [await api<Student>(`/api/students/${id}`, 'PATCH', body)])
  }

  return {
    team,
    crewError,
    busy,
    createEvent,
    createShift,
    createClient,
    createStudent,
    updateStudent,
    refreshStudent,
    updateEvent,
    cancelEvent,
    deleteEvent,
    updateShift,
    cancelShift,
    deleteShift,
    api,
    setOnSite,
    withdraw,
    simulateShiftStart,
    requests,
    clients,
    venues,
    requestQualification,
    decide,
    invite,
    respond,
    invitations,
    shifts,
    events,
    students,
    activeStudents,
    deactivateStudent,
    reactivateStudent,
    eraseStudent,
    count,
    filled,
    eventSummary,
    event: (id: string) => events.find(e => e.id === id)!,
    venue: (id: string) => venues.find(v => v.id === id)!,
    client: (id: string) => clients.find(c => c.id === id)!,
    member: (id: string) => team.find(t => t.id === id)!,
  }
}
