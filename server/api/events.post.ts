export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const team = body?.contact?.kind === 'team'
  const rows = await db('events', {
    method: 'POST',
    body: {
      name: str(body?.name, 'Name', 200),
      client_id: str(body?.clientId, 'Kunde'),
      venue_id: str(body?.venueId, 'Location'),
      date: str(body?.date, 'Datum', 10),
      dresscode: optStr(body?.dresscode, 'Dresscode') ?? '',
      meeting_point: optStr(body?.meetingPoint, 'Treffpunkt') ?? '',
      contact_member_id: team ? str(body.contact.memberId, 'Ansprechperson') : null,
      contact_text: team ? null : str(body?.contact?.text, 'Ansprechperson vor Ort'),
    },
  })
  return toEvent(one(rows))
})
