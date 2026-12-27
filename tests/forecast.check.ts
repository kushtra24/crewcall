// Dashboard forecast (shared/utils/forecast.ts): open places per day and city vs. people who could still come.
//   node tests/forecast.check.ts
import assert from 'node:assert/strict'
import { forecast } from '../shared/utils/forecast.ts'

const evening = { 0: ['abend'], 1: ['abend'], 2: ['abend'], 3: ['abend'], 4: ['abend'], 5: ['abend'], 6: ['abend'] }
const person = (id: string, extra = {}) => ({ id, firstName: id, lastName: 'X', city: 'Wien', lat: 48.2, lng: 16.37, roles: ['service'], trainings: [], rating: 4, reliability: 0.9, hoursThisMonth: 0, telegramConnected: true, availability: evening, shiftsByClient: {}, blockedByClients: [], ...extra }) as any
const base = {
  venues: [{ id: 'v', name: 'Saal', city: 'Wien', address: '', lat: 48.2, lng: 16.37 }] as any,
  events: [{ id: 'e', clientId: 'c', venueId: 'v', date: '2027-01-08' }] as any,
  shifts: [{ id: 's', eventId: 'e', role: 'service', start: '2027-01-08T18:00', end: '2027-01-08T23:00', places: 3, requiredTrainings: [] }] as any,
}
const now = '2027-01-01T09:00'

// 3 open, only 2 can come (one not on Telegram, one only free in the morning): shortage
const few = forecast({ ...base, invitations: [], students: [person('a'), person('b'), person('c', { telegramConnected: false }), person('d', { availability: { 4: ['vormittag'] } })] }, now)
assert.deepEqual(few, [{ date: '2027-01-08', city: 'Wien', open: 3, available: 2, level: 'engpass' }])

// 5 can come for 3 places (fewer than 2×): tight; one confirmed → 2 open, 4 others are enough
const five = ['a', 'b', 'c', 'd', 'e'].map(id => person(id))
assert.equal(forecast({ ...base, invitations: [], students: five }, now)[0]!.level, 'knapp')
assert.deepEqual(forecast({ ...base, invitations: [{ id: 'i', shiftId: 's', studentId: 'a', status: 'accepted' }] as any, students: five }, now), [])

// outside the 14 days, or already started: not counted
assert.deepEqual(forecast({ ...base, invitations: [], students: [] }, '2026-12-01T09:00'), [])
assert.deepEqual(forecast({ ...base, invitations: [], students: [] }, '2027-01-08T19:00'), [])
console.log('forecast ok')
