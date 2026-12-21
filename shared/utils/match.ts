import type { DaySlot, Invitation, Shift, Student, Suggestion, Venue, Weekday } from '../types/crewcall'

export function slotOf(start: string): { day: Weekday, slot: DaySlot } {
  const d = new Date(start)
  const h = d.getHours()
  const slot: DaySlot = h >= 6 && h < 12 ? 'vormittag' : h >= 12 && h < 17 ? 'nachmittag' : h >= 17 && h < 22 ? 'abend' : 'nacht'
  return { day: ((d.getDay() + 6) % 7) as Weekday, slot }
}

export function distanceKm(a: { lat: number, lng: number }, b: { lat: number, lng: number }): number {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export const MAX_KM = 50 // ponytail: one radius for all, per-student travel radius if they want it

const overlaps = (a: Shift, b: Shift) => a.start < b.end && b.start < a.end

/**
 * Hard filters, then a 0–100 score: distance 30, client experience 20, rating 20, reliability 15, fairness 15.
 * ponytail: fixed weights, make them configurable per agency if planners ask for it.
 */
export function suggestStaff(
  shift: Shift,
  venue: Venue,
  clientId: string,
  students: Student[],
  invitations: Invitation[],
  shifts: Shift[],
): Suggestion[] {
  const { day, slot } = slotOf(shift.start)
  const busy = new Set(
    invitations
      .filter(i => i.status === 'accepted' && i.shiftId !== shift.id)
      .filter(i => {
        const other = shifts.find(s => s.id === i.shiftId)
        return other && overlaps(other, shift)
      })
      .map(i => i.studentId),
  )

  return students
    .filter(s =>
      s.roles.includes(shift.role)
      && shift.requiredTrainings.every(t => s.trainings.includes(t))
      && (s.availability[day] ?? []).includes(slot)
      && !s.blockedByClients.includes(clientId)
      && !busy.has(s.id)
      && distanceKm(s, venue) <= MAX_KM)
    .map((s) => {
      const km = distanceKm(s, venue)
      const atClient = s.shiftsByClient[clientId] ?? 0
      const score
        = Math.max(0, 30 - km)
        + Math.min(atClient, 5) * 4
        + (s.rating / 5) * 20
        + s.reliability * 15
        + Math.max(0, 15 - s.hoursThisMonth / 8)

      const reasons = [`${Math.round(km)} km entfernt`, 'Verfügbar']
      if (atClient) reasons.push(`${atClient}× bei diesem Kunden`)
      reasons.push(`★ ${s.rating.toFixed(1)}`)
      if (s.hoursThisMonth < 40) reasons.push('Wenig Stunden diesen Monat')
      return { student: s, score: Math.round(score), reasons }
    })
    .sort((a, b) => b.score - a.score)
}
