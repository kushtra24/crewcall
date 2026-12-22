export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const rows = await db('shifts', {
    method: 'POST',
    body: {
      event_id: str(body?.eventId, 'Event'),
      role: str(body?.role, 'Rolle'),
      starts_at: localDateTime(body?.start, 'Beginn'),
      ends_at: localDateTime(body?.end, 'Ende'),
      places: num(body?.places, 'Plätze'),
      hourly_pay: num(body?.hourlyPay, 'Stundenlohn'),
      required_trainings: list(body?.requiredTrainings ?? [], 'Schulungen'),
    },
  })
  return toShift(one(rows))
})
