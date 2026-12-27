// KI-Suche demo answers (shared/utils/ask.ts): person found by full or last name, current shift, queue, events.
//   node tests/ask.check.ts
import assert from 'node:assert/strict'
import { askDemo } from '../shared/utils/ask.ts'

const student = (id: string, firstName: string, lastName: string) => ({ id, firstName, lastName, city: 'Wien', roles: ['service'], trainings: [], blockedByClients: [] }) as any
const d = {
  students: [student('a', 'Lena', 'Gruber'), student('b', 'Jakob', 'Huber'), { ...student('c', 'Gelöschte', 'Person'), erasedAt: '2026-01-01' }],
  venues: [{ id: 'v', name: 'Palais' }] as any,
  events: [{ id: 'e', name: 'Winterball', date: '2027-01-10', venueId: 'v' }] as any,
  shifts: [
    { id: 's1', eventId: 'e', role: 'service', start: '2027-01-10T18:00', end: '2027-01-10T23:00', places: 2 },
    { id: 's2', eventId: 'e', role: 'bar', start: '2027-01-11T18:00', end: '2027-01-11T23:00', places: 1 },
  ] as any,
  invitations: [
    { id: 'i1', shiftId: 's1', studentId: 'a', status: 'accepted' },
    { id: 'i2', shiftId: 's2', studentId: 'a', status: 'invited' },
  ] as any,
}

const working = askDemo('Wo arbeitet Lena Gruber gerade?', d, '2027-01-10T20:00')
assert.equal(working.blocks[0]!.title, 'Lena Gruber (Wien)')
assert.match(working.blocks[0]!.lines[0]!, /^Arbeitet gerade als Service bei „Winterball“ \(Palais\), bis 23:00/)
assert.match(working.blocks[0]!.lines[2]!, /Offene Einladungen.*Bar · Winterball/)
assert.deepEqual(working.links.map(l => l.to), ['/personal?person=a', '/shifts/s1'])

const before = askDemo('welche jobs hat frau gruber in der warteschlange', d, '2027-01-09T12:00') // last name, lower case
assert.equal(before.blocks[0]!.lines[0], 'Arbeitet gerade nicht.')
assert.match(before.blocks[0]!.lines[1]!, /^Bestätigte Schichten: .*18:00–23:00 · Service · Winterball/)

assert.equal(askDemo('Wie voll ist der Winterball?', d, '2027-01-09T12:00').blocks[0]!.lines[0], 'Service 18:00–23:00: 1 von 2 besetzt; Bar 18:00–23:00: 0 von 1 besetzt.')
assert.match(askDemo('Gelöschte Person?', d, '2027-01-09T12:00').blocks[0]!.lines[0]!, /^Dazu habe ich in der Demo nichts gefunden/) // erased people are never found
console.log('ask ok')
