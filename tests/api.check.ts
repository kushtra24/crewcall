// End-to-end check of the real flow through the server routes, against the local database.
// Needs the dev server and Supabase running:  node --env-file=.env tests/api.check.ts [http://localhost:3000]
// Everything it creates is deleted again at the end.
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://localhost:3000'
const call = async (path: string, method = 'GET', body?: unknown) => {
  const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} → ${res.status} ${data.message}`), { status: res.status })
  return data
}
const rest = (path: string, method = 'GET') => fetch(`${process.env.NUXT_SUPABASE_URL}/rest/v1/${path}`, { method, headers: { apikey: process.env.NUXT_SUPABASE_SECRET_KEY! } })

const { client, venues } = await call('/api/clients', 'POST', {
  name: 'Testkunde API-Check GmbH', type: 'firma', uid: 'ATU12345678',
  address: { street: 'Teststraße 1', zip: '5020', city: 'Salzburg' },
  billingAddress: { street: 'Postfach 7', zip: '1010', city: 'Wien' },
  contact: { name: 'Max Test', role: 'Leitung', phone: '+43 1 000', email: 'max@test.example' },
  venues: [{ name: 'Testsaal', address: 'Teststraße 1, 5020 Salzburg', city: 'Salzburg' }],
})
try {
  assert.equal(client.venueIds.length, 1)
  assert.deepEqual([client.address.city, client.billingAddress.city], ['Salzburg', 'Wien'])
  await assert.rejects(call('/api/clients', 'POST', { name: 'X', venues: [{ address: 'a', city: 'Salzburg' }] }), { status: 400 }) // company address required
  await assert.rejects(call('/api/clients', 'POST', { name: 'X', address: { street: 'a', zip: '50', city: 'b' }, venues: [{ address: 'a', city: 'Salzburg' }] }), { status: 400 }) // PLZ
  await assert.rejects(call('/api/clients', 'POST', { name: 'X', address: { street: 'Testweg 1', zip: '5020', city: 'Salzburg' }, uid: 'ATU1', venues: [{ address: 'a', city: 'Salzburg' }] }), { status: 400 }) // UID format, checked by the DB

  const event = await call('/api/events', 'POST', {
    name: 'API-Check Event', clientId: client.id, venueId: venues[0].id, date: '2027-03-05', dresscode: 'schwarz', meetingPoint: 'Tor 1', contact: { kind: 'team', memberId: 't1' },
  })
  assert.equal(event.demo, false)
  const shift = await call('/api/shifts', 'POST', { eventId: event.id, role: 'service', start: '2027-03-05T18:00', end: '2027-03-06T01:00', places: 1, hourlyPay: 16, requiredTrainings: [] })
  assert.equal(shift.start, '2027-03-05T18:00') // Vienna local time survives the round trip
  assert.equal(shift.end, '2027-03-06T01:00')

  const a = await call('/api/students', 'POST', { firstName: 'Anna', lastName: 'Check', city: 'Salzburg', roles: ['service'], trainings: [] })
  const b = await call('/api/students', 'POST', { firstName: 'Ben', lastName: 'Check', city: 'Salzburg', roles: ['service'], trainings: [] })
  try {
    const sent = await call('/api/invitations', 'POST', { shiftId: shift.id, studentIds: [a.id, b.id] })
    assert.equal(sent.length, 2)
    assert.equal((await call('/api/invitations', 'POST', { shiftId: shift.id, studentIds: [a.id] })).length, 0) // no double invite

    // Both accept the single place at the same moment: exactly one gets it.
    const [ra, rb] = await Promise.all([
      call('/api/invitations/respond', 'POST', { shiftId: shift.id, studentId: a.id, accept: true }),
      call('/api/invitations/respond', 'POST', { shiftId: shift.id, studentId: b.id, accept: true }),
    ])
    const final = [...ra, ...rb].filter((i: any) => i.shiftId === shift.id)
    const statuses = [a.id, b.id].map(id => final.filter((i: any) => i.studentId === id).at(-1).status).sort()
    const live = (await call('/api/live')).invitations.filter((i: any) => i.shiftId === shift.id).map((i: any) => i.status).sort()
    assert.deepEqual(live, ['accepted', 'full'], `got ${statuses}`)

    const accepted = (await call('/api/live')).invitations.find((i: any) => i.shiftId === shift.id && i.status === 'accepted')
    assert.equal((await call(`/api/invitations/${accepted.id}`, 'PATCH', { onSiteStatus: 'verspaetet', lateMinutes: 10 })).onSite.lateMinutes, 10)
    const gone = await call(`/api/invitations/${accepted.id}`, 'PATCH', { withdrawnReason: 'krank' })
    assert.equal(gone.invitation.status, 'withdrawn')
    assert.equal(gone.invitation.onSite, undefined)
    // Platz frei geworden: the person who got "full" is invited again, and can take the place
    assert.deepEqual(gone.reoffered.map((i: any) => i.status), ['invited'])
    const again = await call('/api/invitations/respond', 'POST', { shiftId: shift.id, studentId: gone.reoffered[0].studentId, accept: true })
    assert.deepEqual(again.map((i: any) => i.status).sort(), ['accepted', 'withdrawn'])

    const req = await call('/api/requests', 'POST', { studentId: a.id, kind: 'role', value: 'bar', note: 'Test' })
    const decided = await call(`/api/requests/${req.id}`, 'POST', { approve: true })
    assert.equal(decided.request.status, 'approved')
    assert.ok(decided.student.roles.includes('bar'))

    const week = await call(`/api/students/${a.id}`, 'PATCH', { availability: { 4: ['abend'] }, week: '2027-03-01' })
    assert.deepEqual(week.availabilityByWeek, { '2027-03-01': { 4: ['abend'] } })
    const std = await call(`/api/students/${a.id}`, 'PATCH', { availability: { 5: ['abend', 'nacht'] }, dropWeek: '2027-03-01' })
    assert.deepEqual(std.availability, { 5: ['abend', 'nacht'] })
    assert.equal(std.availabilityByWeek, undefined)
    await assert.rejects(call(`/api/students/${a.id}`, 'PATCH', { availability: { 9: ['abend'] } }), { status: 400 })
  }
  finally {
    await rest(`students?id=in.(${a.id},${b.id})`, 'DELETE')
  }
  await rest(`events?id=eq.${event.id}`, 'DELETE')
}
finally {
  await rest(`clients?id=eq.${client.id}`, 'DELETE')
  await rest(`venues?id=eq.${venues[0].id}`, 'DELETE')
}
console.log('api ok')
