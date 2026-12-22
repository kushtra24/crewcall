// Run: node tests/match.check.ts
import assert from 'node:assert/strict'
import type { Shift, Student, Venue } from '../shared/types/crewcall'
import { availabilityFor, busyStudents, explainFit, distanceKm, fitProblems, slotOf, suggestStaff, weekOf } from '../shared/utils/match.ts'

assert.deepEqual(slotOf('2027-01-09T18:00'), { day: 5, slot: 'abend' }) // Saturday evening
assert.deepEqual(slotOf('2027-01-10T01:00'), { day: 6, slot: 'nacht' })
assert.equal(weekOf('2027-01-10T01:00'), '2027-01-04') // Sunday belongs to the week starting Monday
assert.ok(Math.abs(distanceKm({ lat: 47.8095, lng: 13.055 }, { lat: 48.2082, lng: 16.3738 }) - 252) < 5) // Salzburg–Wien

const venue: Venue = { id: 'v', name: 'V', city: 'Salzburg', address: '', lat: 47.8, lng: 13.05 }
const shift: Shift = { id: 'x', eventId: 'e', role: 'service', start: '2027-01-09T18:00', end: '2027-01-09T23:00', places: 2, hourlyPay: 16, requiredTrainings: ['hygiene'] }
const other: Shift = { ...shift, id: 'y', start: '2027-01-09T20:00', end: '2027-01-10T01:00' }
const base: Student = {
  id: 'ok', firstName: 'A', lastName: 'B', city: 'Salzburg', lat: 47.8, lng: 13.05, roles: ['service'], trainings: ['hygiene'],
  rating: 5, reliability: 1, hoursThisMonth: 0, telegramConnected: true, availability: { 5: ['abend'] }, shiftsByClient: { c: 5 }, blockedByClients: [],
}
const far: Student = { ...base, id: 'far', lat: 48.2, lng: 16.37 }
const students: Student[] = [
  base,
  far,
  { ...base, id: 'wrongRole', roles: ['bar'] },
  { ...base, id: 'noTraining', trainings: [] },
  { ...base, id: 'unavailable', availability: { 5: ['vormittag'] } },
  { ...base, id: 'blocked', blockedByClients: ['c'] },
  { ...base, id: 'offThisWeek', availabilityByWeek: { '2027-01-04': { 5: [] } } }, // standard says yes, this week says no
  { ...base, id: 'busy' },
]
const invitations = [{ id: 'i', shiftId: 'y', studentId: 'busy', status: 'accepted' as const, sentAt: '' }]

assert.deepEqual(availabilityFor(base, shift.start), { 5: ['abend'] })

const result = suggestStaff(shift, venue, 'c', students, invitations, [shift, other])
assert.deepEqual(result.map(r => r.student.id), ['ok']) // 'far' is ~250 km away, over MAX_KM
assert.equal(result[0]!.score, 100)
assert.ok(result[0]!.reasons.includes('5× bei diesem Kunden'))
const busy = busyStudents(shift, invitations, [shift, other])
assert.deepEqual(fitProblems(shift, venue, 'c', students.find(s => s.id === 'busy')!, busy), ['Andere Schicht zur selben Zeit'])
assert.deepEqual(fitProblems(shift, venue, 'c', students.find(s => s.id === 'offThisWeek')!, busy), ['Nicht verfügbar'])
assert.deepEqual(fitProblems(shift, venue, 'c', far, busy), ['251 km entfernt'])
const why = explainFit(shift, venue, 'c', students.find(s => s.id === 'wrongRole')!, busy)
assert.equal(why.fits, false)
assert.deepEqual(why.checks.filter(c => !c.ok).map(c => c.label), ['Rolle'])
const good = explainFit(shift, venue, 'c', base, busy)
assert.equal(Math.round(good.parts.reduce((n, p) => n + p.points, 0)), result[0]!.score) // explanation adds up to the shown score
console.log('match ok')
