import type { CrewEvent, Invitation, Shift, Student, Venue } from '../types/crewcall'
import { suggestStaff } from './match.ts'

/**
 * "Prognose" on the dashboard: per day and city, open places vs. people who could still take them
 * (fit the shift by the same rules as the suggestions, reachable on Telegram, not asked for that shift yet).
 * Rule-based on today's data; an AI forecast would add history (seasons, typical declines, late bookings).
 */
export interface ForecastDay { date: string, city: string, open: number, available: number, level: 'engpass' | 'knapp' }

export function forecast(
  d: { events: CrewEvent[], shifts: Shift[], students: Student[], invitations: Invitation[], venues: Venue[] },
  now: string, // local 'YYYY-MM-DDTHH:MM', like shift times
  days = 14,
): ForecastDay[] {
  const until = new Date(new Date(now).getTime() + days * 86_400_000).toLocaleString('sv-SE').replace(' ', 'T').slice(0, 16)
  const groups = new Map<string, { date: string, city: string, open: number, people: Set<string> }>()
  for (const s of d.shifts) {
    if (s.cancelledAt || s.start <= now || s.start > until) continue
    const open = s.places - d.invitations.filter(i => i.shiftId === s.id && i.status === 'accepted').length
    if (open <= 0) continue
    const e = d.events.find(x => x.id === s.eventId)!
    const v = d.venues.find(x => x.id === e.venueId)!
    const asked = new Set(d.invitations.filter(i => i.shiftId === s.id).map(i => i.studentId))
    const key = `${s.start.slice(0, 10)}|${v.city}`
    const g = groups.get(key) ?? { date: s.start.slice(0, 10), city: v.city, open: 0, people: new Set<string>() }
    g.open += open
    for (const sug of suggestStaff(s, v, e.clientId, d.students, d.invitations, d.shifts)) {
      if (sug.student.telegramConnected && !asked.has(sug.student.id)) g.people.add(sug.student.id)
    }
    groups.set(key, g)
  }
  // Inviting about 2× the open places fills a shift; fewer than that is tight, fewer than the places is a shortage.
  return [...groups.values()]
    .filter(g => g.people.size < g.open * 2)
    .map(g => ({ date: g.date, city: g.city, open: g.open, available: g.people.size, level: g.people.size < g.open ? 'engpass' as const : 'knapp' as const }))
    .sort((a, b) => Number(a.level === 'knapp') - Number(b.level === 'knapp') || a.date.localeCompare(b.date))
}
