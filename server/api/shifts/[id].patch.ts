// Edit a shift. Confirmed people get a Telegram message when time or pay change.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const enc = encodeURIComponent(id)
  const body = await readBody(event)
  const old = toShift(one(await db(`shifts?id=eq.${enc}`)))
  if (old.cancelledAt) throw createError({ statusCode: 400, message: 'Abgesagte Schichten können nicht mehr bearbeitet werden' })

  const invs = await db(`invitations?shift_id=eq.${enc}&select=student_id,status`)
  const confirmed = invs.filter(i => i.status === 'accepted').map(i => i.student_id as string)
  const role = str(body?.role, 'Rolle')
  const places = num(body?.places, 'Plätze')
  if (role !== old.role && invs.length) throw createError({ statusCode: 400, message: 'Die Rolle lässt sich nach den ersten Einladungen nicht mehr ändern. Schicht absagen und neu anlegen.' })
  if (places < confirmed.length) throw createError({ statusCode: 400, message: `Es sind schon ${confirmed.length} Personen bestätigt. Weniger Plätze gehen erst, wenn jemand absagt.` })

  const saved = toShift(one(await db(`shifts?id=eq.${enc}`, {
    method: 'PATCH',
    body: {
      role,
      starts_at: localDateTime(body?.start, 'Beginn'),
      ends_at: localDateTime(body?.end, 'Ende'),
      places,
      hourly_pay: num(body?.hourlyPay, 'Stundenlohn'),
      required_trainings: list(body?.requiredTrainings ?? [], 'Schulungen'),
    },
  })))

  const time = (s: typeof old) => `${s.start.slice(11)}–${s.end.slice(11)}`
  const euro = (n: number) => n.toLocaleString('de-AT', { style: 'currency', currency: 'EUR' })
  const lines: string[] = []
  if (saved.start !== old.start || saved.end !== old.end) lines.push(`Neue Zeit: ${time(saved)} (vorher ${time(old)})`)
  if (saved.hourlyPay !== old.hourlyPay) lines.push(`Stundenlohn: ${euro(saved.hourlyPay)} (vorher ${euro(old.hourlyPay)})`)
  if (lines.length) {
    lines.push('', 'Passt das für dich nicht mehr? Über „Details“ kannst du absagen.')
    event.waitUntil(notifyShift(id, confirmed, '✏️ Änderung bei deiner Schicht', lines).catch(err => console.error('[telegram] change notice failed', err)))
  }
  // more places: people who got "full" get the new ones offered
  const reoffered = saved.places > old.places ? await reofferPlaces(id, p => event.waitUntil(p)) : []
  return { shift: saved, reoffered }
})
