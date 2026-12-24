// Edit an event. A new date moves its shifts along; confirmed people get a Telegram message with what changed.
import type { EventContact } from '#shared/types/crewcall'

const day = (date: string) => new Date(`${date}T00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })
const contactKey = (c: EventContact) => (c.kind === 'team' ? `t:${c.memberId}` : `c:${c.text}`)

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const enc = encodeURIComponent(id)
  const body = await readBody(event)
  const old = toEvent(one(await db(`events?id=eq.${enc}`)))
  if (old.cancelledAt) throw createError({ statusCode: 400, message: 'Abgesagte Events können nicht mehr bearbeitet werden' })

  const venueId = str(body?.venueId, 'Location')
  if (!(await db(`client_venues?client_id=eq.${encodeURIComponent(old.clientId)}&venue_id=eq.${encodeURIComponent(venueId)}`)).length) {
    throw createError({ statusCode: 400, message: 'Die Location gehört nicht zu diesem Kunden' })
  }
  const team = body?.contact?.kind === 'team'
  const next = {
    name: str(body?.name, 'Name', 200),
    venue_id: venueId,
    dresscode: optStr(body?.dresscode, 'Dresscode') ?? '',
    meeting_point: optStr(body?.meetingPoint, 'Treffpunkt') ?? '',
    contact_member_id: team ? str(body.contact.memberId, 'Ansprechperson') : null,
    contact_text: team ? null : str(body?.contact?.text, 'Ansprechperson vor Ort'),
  }
  const date = str(body?.date, 'Datum', 10)
  await db(`events?id=eq.${enc}`, { method: 'PATCH', body: next })
  if (date !== old.date) await db('rpc/move_event', { method: 'POST', body: { p_event: id, p_date: date } })

  const saved = toEvent(one(await db(`events?id=eq.${enc}`)))
  const shifts = (await db(`shifts?event_id=eq.${enc}`)).map(toShift)

  // What confirmed people need to know (a new name alone only updates the original messages).
  const lines: string[] = []
  if (date !== old.date) lines.push(`Neues Datum: ${day(date)} (vorher ${day(old.date)})`)
  if (venueId !== old.venueId) {
    const [v] = await db(`venues?id=eq.${encodeURIComponent(venueId)}`)
    lines.push(`Neuer Ort: ${v!.name}, ${v!.address}`)
  }
  if (saved.meetingPoint !== old.meetingPoint) lines.push(`Treffpunkt: ${saved.meetingPoint}`)
  if (saved.dresscode !== old.dresscode) lines.push(`Dresscode: ${saved.dresscode}`)
  if (contactKey(saved.contact) !== contactKey(old.contact)) lines.push('Neue Ansprechperson vor Ort, siehe Details.')
  if (lines.length || saved.name !== old.name) {
    if (lines.length) lines.push('', 'Passt das für dich nicht mehr? Über „Details“ kannst du absagen.')
    event.waitUntil((async () => {
      for (const s of shifts.filter(s => !s.cancelledAt)) {
        const confirmed = lines.length ? (await db(`invitations?shift_id=eq.${encodeURIComponent(s.id)}&status=eq.accepted&select=student_id`)).map(r => r.student_id) : []
        await notifyShift(s.id, confirmed, '✏️ Änderung bei deiner Schicht', lines)
      }
    })().catch(err => console.error('[telegram] change notice failed', err)))
  }
  return { event: saved, shifts }
})
