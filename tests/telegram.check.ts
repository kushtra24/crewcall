// Bot flow without Telegram: posts the updates Telegram would send to the webhook.
// Needs a server started with NUXT_TELEGRAM_WEBHOOK_SECRET=<secret> (and any bot token):
//   node --env-file=.env tests/telegram.check.ts http://localhost:3000 <secret>
import assert from 'node:assert/strict'

const [base = 'http://localhost:3000', secret = ''] = process.argv.slice(2)
const call = async (path: string, method = 'GET', body?: unknown, headers: Record<string, string> = {}) => {
  const res = await fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) })
  const data = await res.json()
  if (!res.ok) throw Object.assign(new Error(`${method} ${path} → ${res.status} ${data.message}`), { status: res.status })
  return data
}
const hook = (update: unknown, s = secret) => call('/api/telegram/webhook', 'POST', update, { 'x-telegram-bot-api-secret-token': s })
const rest = (path: string, method = 'GET') => fetch(`${process.env.NUXT_SUPABASE_URL}/rest/v1/${path}`, { method, headers: { apikey: process.env.NUXT_SUPABASE_SECRET_KEY! } }).then(r => r.json().catch(() => null))
const CHAT = 990_000_001
const START = { message: { chat: { id: CHAT }, from: { id: CHAT } } }

const s = await call('/api/students', 'POST', { firstName: 'Tg', lastName: 'Check', city: 'Salzburg', roles: ['service'], trainings: [] })
const { client, venues } = await call('/api/clients', 'POST', { name: 'Telegram-Check GmbH', address: { street: 'Testweg 1', zip: '5020', city: 'Salzburg' }, venues: [{ address: 'Weg 1', city: 'Salzburg' }] })
try {
  await assert.rejects(hook({ update_id: 1 }, 'wrong'), { status: 401 }) // only Telegram knows the secret

  const { url } = await call(`/api/students/${s.id}/telegram-link`, 'POST', {})
  const token = new URL(url).searchParams.get('start')!
  await hook({ update_id: 2, message: { ...START.message, text: `/start ${token}` } })
  assert.equal((await call(`/api/students/${s.id}`)).telegramLinked, true)
  const [row] = await rest(`students?id=eq.${s.id}&select=telegram_chat_id,telegram_link_token`)
  assert.equal(row.telegram_chat_id, CHAT)
  assert.equal(row.telegram_link_token, null) // one-time

  const event = await call('/api/events', 'POST', { name: 'Telegram-Check', clientId: client.id, venueId: venues[0].id, date: '2027-04-01', contact: { kind: 'team', memberId: 't1' } })
  const shift = await call('/api/shifts', 'POST', { eventId: event.id, role: 'service', start: '2027-04-01T18:00', end: '2027-04-01T23:00', places: 1, hourlyPay: 16 })
  const [inv] = await call('/api/invitations', 'POST', { shiftId: shift.id, studentIds: [s.id] })

  await hook({ update_id: 3, callback_query: { id: 'x', from: { id: 123 }, data: `r:${inv.id}:1` } }) // someone else's chat
  assert.equal((await rest(`invitations?id=eq.${inv.id}&select=status`))[0].status, 'invited')
  await hook({ update_id: 4, callback_query: { id: 'y', from: { id: CHAT }, data: `r:${inv.id}:1` } })
  assert.equal((await rest(`invitations?id=eq.${inv.id}&select=status`))[0].status, 'accepted')

  // Changed their mind: cancel, and the place is free again
  await call(`/api/invitations/${inv.id}`, 'PATCH', { withdrawnReason: 'krank' })
  assert.equal((await rest(`invitations?id=eq.${inv.id}&select=status`))[0].status, 'withdrawn')

  // Declined, then accepted after all while a place is free
  const shift2 = await call('/api/shifts', 'POST', { eventId: event.id, role: 'service', start: '2027-04-01T12:00', end: '2027-04-01T16:00', places: 1, hourlyPay: 16 })
  const [inv2] = await call('/api/invitations', 'POST', { shiftId: shift2.id, studentIds: [s.id] })
  await hook({ update_id: 5, callback_query: { id: 'z', from: { id: CHAT }, data: `r:${inv2.id}:0` } })
  assert.equal((await rest(`invitations?id=eq.${inv2.id}&select=status`))[0].status, 'declined')
  await call('/api/invitations/respond', 'POST', { shiftId: shift2.id, studentId: s.id, accept: true })
  assert.equal((await rest(`invitations?id=eq.${inv2.id}&select=status`))[0].status, 'accepted')
  await rest(`events?id=eq.${event.id}`, 'DELETE')
}
finally {
  await rest(`students?id=eq.${s.id}`, 'DELETE')
  await rest(`clients?id=eq.${client.id}`, 'DELETE')
  await rest(`venues?id=eq.${venues[0].id}`, 'DELETE')
}
console.log('telegram ok')
