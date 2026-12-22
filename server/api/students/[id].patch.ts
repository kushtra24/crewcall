// A student updates their own data: availability (standard week or one week) or the Telegram connection.
// ponytail: no check that it's really them until students log in for real.
const SLOTS = ['vormittag', 'nachmittag', 'abend', 'nacht']
const week = (v: unknown) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw createError({ statusCode: 400, statusMessage: 'Verfügbarkeit ist ungültig' })
  for (const [day, slots] of Object.entries(v)) {
    if (!/^[0-6]$/.test(day) || !Array.isArray(slots) || slots.some(x => !SLOTS.includes(x))) throw createError({ statusCode: 400, statusMessage: 'Verfügbarkeit ist ungültig' })
  }
  return v
}

export default defineEventHandler(async (event) => {
  const raw = getRouterParam(event, 'id')!
  const id = encodeURIComponent(raw)
  const body = await readBody(event)

  if (body?.availability !== undefined) {
    const availability = week(body.availability)
    const monday = optStr(body.week, 'Woche', 10)
    if (monday) {
      await db('student_week_availability?on_conflict=student_id,week_start', { method: 'POST', body: { student_id: raw, week_start: monday, availability }, onConflict: 'merge' })
    }
    else {
      // New standard week; an own entry for the week it was saved from is dropped so the standard applies there too.
      await db(`students?id=eq.${id}`, { method: 'PATCH', body: { availability } })
      if (body.dropWeek) await db(`student_week_availability?student_id=eq.${id}&week_start=eq.${encodeURIComponent(str(body.dropWeek, 'Woche', 10))}`, { method: 'DELETE' })
    }
  }
  // ponytail: demo connect. With the bot, the webhook sets this after /start with a one-time token.
  if (body?.telegramConnected === true) await db(`students?id=eq.${id}`, { method: 'PATCH', body: { telegram_connected: true } })

  return toStudent(one(await db(`students?id=eq.${id}&select=${STUDENT_SELECT}`)))
})
