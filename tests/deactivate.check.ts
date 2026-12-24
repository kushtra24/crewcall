// Deactivating, reactivating and DSGVO-erasing a person through the server routes; cleans up after itself.
//   node --env-file=.env tests/deactivate.check.ts [http://localhost:3000]
import assert from 'node:assert/strict'

const base = process.argv[2] ?? 'http://localhost:3000'
const call = async (path: string, method = 'GET', body?: unknown) => {
  const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} → ${res.status} ${data.message}`), { status: res.status })
  return data
}
const rest = async (path: string, method = 'GET') => (await fetch(`${process.env.NUXT_SUPABASE_URL}/rest/v1/${path}`, { method, headers: { apikey: process.env.NUXT_SUPABASE_SECRET_KEY! } })).text()
const status = async (shiftId: string, studentId: string) => (await call('/api/live')).invitations.find((i: any) => i.shiftId === shiftId && i.studentId === studentId)?.status

const { client, venues } = await call('/api/clients', 'POST', { name: 'Deaktiv-Check GmbH', address: { street: 'Testweg 1', zip: '5020', city: 'Salzburg' }, venues: [{ name: 'Saal', address: 'Weg 1', city: 'Linz' }] })
const p = await call('/api/students', 'POST', { firstName: 'Dora', lastName: 'Deaktiv', city: 'Linz', roles: ['service'], trainings: ['hygiene'] })
const q = await call('/api/students', 'POST', { firstName: 'Quirin', lastName: 'Wartend', city: 'Linz', roles: ['service'], trainings: [] })
try {
  const ev = await call('/api/events', 'POST', { name: 'Deaktiv-Check', clientId: client.id, venueId: venues[0].id, date: '2027-06-04', contact: { kind: 'team', memberId: 't1' } })
  const shift = (start: string) => call('/api/shifts', 'POST', { eventId: ev.id, role: 'service', start, end: '2027-06-04T23:00', places: 2, hourlyPay: 16, requiredTrainings: [] })
  const [a, b, c] = await Promise.all(['2027-06-04T17:00', '2027-06-04T18:00', '2027-06-04T19:00'].map(shift))
  await call('/api/invitations', 'POST', { shiftId: a.id, studentIds: [p.id] })
  await call('/api/invitations', 'POST', { shiftId: b.id, studentIds: [p.id] })
  await call('/api/invitations', 'POST', { shiftId: c.id, studentIds: [p.id] })
  await call('/api/invitations/respond', 'POST', { shiftId: a.id, studentId: p.id, accept: true })
  await call('/api/invitations/respond', 'POST', { shiftId: c.id, studentId: p.id, accept: false })
  // one place, Dora has it, Quirin got "full"
  const one = await call('/api/shifts', 'POST', { eventId: ev.id, role: 'service', start: '2027-06-04T20:00', end: '2027-06-04T23:00', places: 1, hourlyPay: 16, requiredTrainings: [] })
  await call('/api/invitations', 'POST', { shiftId: one.id, studentIds: [p.id, q.id] })
  await call('/api/invitations/respond', 'POST', { shiftId: one.id, studentId: p.id, accept: true })
  await call('/api/invitations/respond', 'POST', { shiftId: one.id, studentId: q.id, accept: true })
  assert.equal(await status(one.id, q.id), 'full')

  // Deactivate: confirmed and open invitations cancelled, declined one kept but can't be turned into a yes
  const d = await call(`/api/students/${p.id}/deactivate`, 'POST')
  assert.ok(d.student.deactivatedAt)
  assert.equal(d.invitations.length, 3)
  assert.deepEqual(d.reoffered.map((i: any) => [i.studentId, i.status]), [[q.id, 'invited']]) // Platz frei geworden
  assert.deepEqual([await status(a.id, p.id), await status(b.id, p.id), await status(c.id, p.id)], ['cancelled', 'cancelled', 'declined'])
  await call('/api/invitations/respond', 'POST', { shiftId: c.id, studentId: p.id, accept: true })
  assert.equal(await status(c.id, p.id), 'declined')
  await assert.rejects(call('/api/invitations', 'POST', { shiftId: c.id, studentIds: [p.id] }), { status: 400 })

  // Reactivate and deactivate again; erasing needs a deactivated person
  assert.equal((await call(`/api/students/${p.id}/reactivate`, 'POST')).deactivatedAt, undefined)
  await assert.rejects(call(`/api/students/${p.id}/erase`, 'POST'), { status: 400 })
  await call(`/api/students/${p.id}/deactivate`, 'POST')

  // Erase: personal data gone, anonymous stub and its invitations stay, no way back
  const e = await call(`/api/students/${p.id}/erase`, 'POST')
  assert.ok(e.erasedAt)
  assert.deepEqual([e.firstName, e.lastName, e.roles, e.trainings, e.availability, e.telegramLinked], ['Gelöschte', 'Person', [], [], {}, undefined])
  assert.equal(await status(a.id, p.id), 'cancelled')
  await call(`/api/students/${p.id}/reactivate`, 'POST')
  assert.ok((await call(`/api/students/${p.id}`)).deactivatedAt)
  await rest(`events?id=eq.${ev.id}`, 'DELETE')
}
finally {
  await rest(`students?id=in.(${p.id},${q.id})`, 'DELETE')
  await rest(`clients?id=eq.${client.id}`, 'DELETE')
  await rest(`venues?id=eq.${venues[0].id}`, 'DELETE')
}
console.log('deactivate ok')
