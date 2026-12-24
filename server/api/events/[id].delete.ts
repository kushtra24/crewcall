// Delete an event entered by mistake. Once invitations went out it has to be cancelled instead (people were told).
export default defineEventHandler(async (event) => {
  const enc = encodeURIComponent(getRouterParam(event, 'id')!)
  const shifts = await db(`shifts?event_id=eq.${enc}&select=id`)
  if (shifts.length && (await db(`invitations?shift_id=in.(${shifts.map(s => encodeURIComponent(s.id)).join(',')})&select=id&limit=1`)).length) {
    throw createError({ statusCode: 409, message: 'Es wurden schon Einladungen verschickt. Bitte absagen statt löschen.' })
  }
  await db(`events?id=eq.${enc}`, { method: 'DELETE' })
  return { ok: true }
})
