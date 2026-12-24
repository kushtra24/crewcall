// Editing, cancelling and deleting events and shifts through the server routes; cleans up after itself.
//   node --env-file=.env tests/edit.check.ts [http://localhost:3000]
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://localhost:3000'
const call = async (path: string, method = 'GET', body?: unknown) => {
  const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} → ${res.status} ${data.message}`), { status: res.status })
  return data
}
const rest = (path: string, method = 'GET') => fetch(`${process.env.NUXT_SUPABASE_URL}/rest/v1/${path}`, { method, headers: { apikey: process.env.NUXT_SUPABASE_SECRET_KEY! } })
const status = async (shiftId: string) => (await call('/api/live')).invitations.filter((i: any) => i.shiftId === shiftId).map((i: any) => i.status).sort()

const { client, venues } = await call('/api/clients', 'POST', { name: 'Edit-Check GmbH', address: { street: 'Testweg 1', zip: '5020', city: 'Salzburg' }, venues: [{ name: 'Saal A', address: 'A-Weg 1', city: 'Salzburg' }, { name: 'Saal B', address: 'B-Weg 2', city: 'Salzburg' }] })
const people: any[] = await Promise.all(['Eva', 'Max'].map(n => call('/api/students', 'POST', { firstName: n, lastName: 'Edit', city: 'Salzburg', roles: ['service'], trainings: [] })))
const contact = { kind: 'team', memberId: 't1' }
try {
  const ev = await call('/api/events', 'POST', { name: 'Edit-Check', clientId: client.id, venueId: venues[0].id, date: '2027-03-26', dresscode: 'schwarz', meetingPoint: 'Tor 1', contact })
  const sh = await call('/api/shifts', 'POST', { eventId: ev.id, role: 'service', start: '2027-03-26T18:00', end: '2027-03-27T01:00', places: 2, hourlyPay: 16, requiredTrainings: [] })

  // Event: new date moves the shift (across the change to summer time on 28.03.), other location of the same client
  const moved = await call(`/api/events/${ev.id}`, 'PATCH', { name: 'Edit-Check neu', venueId: venues[1].id, date: '2027-04-02', dresscode: 'weiß', meetingPoint: 'Tor 2', contact })
  assert.equal(moved.event.date, '2027-04-02')
  assert.equal(moved.event.venueId, venues[1].id)
  assert.deepEqual([moved.shifts[0].start, moved.shifts[0].end], ['2027-04-02T18:00', '2027-04-03T01:00'])
  await assert.rejects(call(`/api/events/${ev.id}`, 'PATCH', { name: 'x', venueId: 'v1', date: '2027-04-02', contact }), { status: 400 }) // other client's location

  // Shift: invite, both accept, then the rules for editing
  await call('/api/invitations', 'POST', { shiftId: sh.id, studentIds: people.map(p => p.id) })
  for (const p of people) await call('/api/invitations/respond', 'POST', { shiftId: sh.id, studentId: p.id, accept: true })
  const edit = { role: 'service', start: '2027-04-02T19:00', end: '2027-04-03T01:30', places: 2, hourlyPay: 17, requiredTrainings: [] }
  const { shift: edited } = await call(`/api/shifts/${sh.id}`, 'PATCH', edit)
  assert.deepEqual([edited.start, edited.end, edited.hourlyPay], ['2027-04-02T19:00', '2027-04-03T01:30', 17])
  await assert.rejects(call(`/api/shifts/${sh.id}`, 'PATCH', { ...edit, places: 1 }), { status: 400 }) // 2 already confirmed

  // Platz frei geworden by more places: a third person who got "full" is offered the new place
  const third = await call('/api/students', 'POST', { firstName: 'Ida', lastName: 'Edit', city: 'Salzburg', roles: ['service'], trainings: [] })
  people.push(third)
  await call('/api/invitations', 'POST', { shiftId: sh.id, studentIds: [third.id] })
  await call('/api/invitations/respond', 'POST', { shiftId: sh.id, studentId: third.id, accept: true })
  assert.deepEqual(await status(sh.id), ['accepted', 'accepted', 'full'])
  const more = await call(`/api/shifts/${sh.id}`, 'PATCH', { ...edit, places: 3 })
  assert.deepEqual(more.reoffered.map((i: any) => i.studentId), [third.id])
  assert.deepEqual(await status(sh.id), ['accepted', 'accepted', 'invited'])
  await assert.rejects(call(`/api/shifts/${sh.id}`, 'PATCH', { ...edit, role: 'bar' }), { status: 400 }) // role fixed after invites
  await assert.rejects(call(`/api/shifts/${sh.id}`, 'DELETE'), { status: 409 }) // invited → cancel, not delete

  // Cancel the shift: invitations closed, answers and new invites refused
  const c = await call(`/api/shifts/${sh.id}/cancel`, 'POST', { reason: 'Kunde hat abgesagt' })
  assert.ok(c.shift.cancelledAt)
  assert.deepEqual(await status(sh.id), ['cancelled', 'cancelled', 'cancelled'])
  await call('/api/invitations/respond', 'POST', { shiftId: sh.id, studentId: people[0].id, accept: true })
  assert.deepEqual(await status(sh.id), ['cancelled', 'cancelled', 'cancelled'])
  await assert.rejects(call('/api/invitations', 'POST', { shiftId: sh.id, studentIds: [people[0].id] }), { status: 400 })
  await assert.rejects(call(`/api/shifts/${sh.id}`, 'PATCH', edit), { status: 400 })

  // A shift nobody was invited to can be deleted; the event is cancelled with what is left
  const empty = await call('/api/shifts', 'POST', { eventId: ev.id, role: 'bar', start: '2027-04-02T20:00', end: '2027-04-02T23:00', places: 1, hourlyPay: 18 })
  await call(`/api/shifts/${empty.id}`, 'DELETE')
  const cancelled = await call(`/api/events/${ev.id}/cancel`, 'POST', { reason: 'Unwetter' })
  assert.ok(cancelled.event.cancelledAt)
  await assert.rejects(call(`/api/events/${ev.id}`, 'DELETE'), { status: 409 })

  // An event without invitations can be deleted
  const typo = await call('/api/events', 'POST', { name: 'Tippfehler', clientId: client.id, venueId: venues[0].id, date: '2027-05-01', contact })
  await call(`/api/events/${typo.id}`, 'DELETE')
  assert.equal((await (await rest(`events?id=eq.${typo.id}`)).json()).length, 0)
  await rest(`events?id=eq.${ev.id}`, 'DELETE')
}
finally {
  await rest(`students?id=in.(${people.map(p => p.id).join(',')})`, 'DELETE')
  await rest(`clients?id=eq.${client.id}`, 'DELETE')
  await rest(`venues?id=in.(${venues.map((v: any) => v.id).join(',')})`, 'DELETE')
}
console.log('edit ok')
