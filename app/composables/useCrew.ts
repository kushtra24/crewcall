import type { Client, CrewEvent, Invitation, InvitationStatus, OnSiteStatus, Qualification, QualificationRequest, Shift, Student, TeamMember, Venue } from '#shared/types/crewcall'
import type { Tone } from '~/components/StatusPill.vue'

// Module-level state, filled once from the database by loadCrew() (app/plugins/crew.client.ts).
// ponytail: reads come from Supabase; changes (invite, respond, approve, new client …) still live in memory
// and are gone after a reload. Next: write them through server routes, then realtime for the live column.
const invitations = ref<Invitation[]>([])
// reactive arrays: pages keep using shifts.filter(...), and push() updates every page
const shifts = reactive<Shift[]>([])
const events = reactive<CrewEvent[]>([])
const students = reactive<Student[]>([])
const clients = reactive<Client[]>([])
const venues = reactive<Venue[]>([])
const team = reactive<TeamMember[]>([])
const requests = ref<QualificationRequest[]>([])

export async function loadCrew() {
  const d = await $fetch('/api/crew')
  invitations.value = d.invitations
  requests.value = d.requests
  const fill = <T>(target: T[], rows: T[]) => target.splice(0, target.length, ...rows)
  fill(shifts, d.shifts)
  fill(events, d.events)
  fill(students, d.students)
  fill(clients, d.clients)
  fill(venues, d.venues)
  fill(team, d.team)
}

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)

export function useCrew() {
  const count = (shiftId: string, status: InvitationStatus) =>
    invitations.value.filter(i => i.shiftId === shiftId && i.status === status).length
  const filled = (s: Shift) => count(s.id, 'accepted')

  /** Staffing summary of one event; shared by dashboard and events list so both say the same thing. */
  function eventSummary(e: CrewEvent) {
    const es = shifts.filter(s => s.eventId === e.id).sort((a, b) => a.start.localeCompare(b.start))
    const f = sum(es, filled)
    const p = sum(es, s => s.places)
    const start = es[0]?.start ?? `${e.date}T00:00`
    const end = es.map(s => s.end).sort().at(-1) ?? start
    const status: { tone: Tone, label: string }
      = !es.length ? { tone: 'pending', label: 'Keine Schichten' }
        : f >= p ? { tone: 'confirmed', label: 'Voll besetzt' }
          : hoursUntil(start) <= 48 ? { tone: 'cancelled', label: `${p - f} offen · dringend` }
            : { tone: 'invited', label: `${p - f} offen` }
    const roles = es.map(s => ({ id: s.id, label: roleLabel[s.role], f: filled(s), p: s.places }))
    return { start, end, f, p, status, roles, full: es.length > 0 && f >= p }
  }

  /** Send invitations for a shift. In the demo, replies are simulated a few seconds later. */
  function invite(shift: Shift, studentIds: string[]) {
    const sentAt = new Date().toISOString()
    for (const studentId of studentIds) {
      invitations.value.push({ id: `i${Date.now()}-${studentId}`, shiftId: shift.id, studentId, status: 'invited', sentAt })
      // ponytail: demo only. Real replies arrive from the Telegram bot webhook and call respond().
      setTimeout(() => respond(shift, studentId, Math.random() < 0.75), 2000 + Math.random() * 8000)
    }
  }

  /** A student tapped Annehmen/Ablehnen. First come, first served; once full, everyone still waiting gets "full". */
  function respond(shift: Shift, studentId: string, accept: boolean) {
    const inv = invitations.value.find(i => i.shiftId === shift.id && i.studentId === studentId && i.status === 'invited')
    if (!inv) return
    inv.respondedAt = new Date().toISOString()
    inv.status = !accept ? 'declined' : filled(shift) >= shift.places ? 'full' : 'accepted'
    if (filled(shift) >= shift.places) {
      for (const other of invitations.value.filter(i => i.shiftId === shift.id && i.status === 'invited')) {
        other.status = 'full'
        other.respondedAt = inv.respondedAt
      }
    }
  }

  /** Student asks for a role or training; nothing changes for matching until a planner approves. */
  function requestQualification(studentId: string, qualification: Qualification, note: string) {
    requests.value.unshift({ id: `q${Date.now()}`, studentId, qualification, note, status: 'open', createdAt: new Date().toISOString() })
  }

  function decide(req: QualificationRequest, approve: boolean) {
    req.status = approve ? 'approved' : 'rejected'
    req.decidedAt = new Date().toISOString()
    const s = students.find(x => x.id === req.studentId)
    if (!approve || !s) return
    const q = req.qualification
    if (q.kind === 'role' && !s.roles.includes(q.value)) s.roles.push(q.value)
    if (q.kind === 'training' && !s.trainings.includes(q.value)) s.trainings.push(q.value)
  }

  function setOnSite(inv: Invitation, status: OnSiteStatus, lateMinutes?: number) {
    inv.onSite = { status, at: new Date().toISOString(), lateMinutes }
  }

  /** Confirmed person drops out. The place is open again, so the shift shows up as needing a replacement. */
  function withdraw(inv: Invitation, reason: string) {
    inv.status = 'withdrawn'
    inv.withdrawnReason = reason
    inv.respondedAt = new Date().toISOString()
    inv.onSite = undefined
  }

  /**
   * ponytail: demo only. Plays out a shift start in ~15 s: people report "unterwegs", arrive, start working,
   * one runs late, one cancels. Live, each step is a Telegram button press ("Bin unterwegs", "Bin da").
   */
  function simulateShiftStart(shift: Shift) {
    const team = invitations.value.filter(i => i.shiftId === shift.id && i.status === 'accepted')
    team.forEach((inv, n) => {
      const t = (s: number) => (s + n * 0.7) * 1000
      if (n === 1 && team.length >= 3) {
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

  return {
    team,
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
    count,
    filled,
    eventSummary,
    event: (id: string) => events.find(e => e.id === id)!,
    venue: (id: string) => venues.find(v => v.id === id)!,
    client: (id: string) => clients.find(c => c.id === id)!,
    member: (id: string) => team.find(t => t.id === id)!,
  }
}
