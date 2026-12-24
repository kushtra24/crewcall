// Invite people to a shift. Already-invited people are skipped (unique shift + student).
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const shiftId = str(body?.shiftId, 'Schicht')
  const studentIds = list(body?.studentIds, 'Personen')
  if (!studentIds.length) return []
  if (one(await db(`shifts?id=eq.${encodeURIComponent(shiftId)}&select=cancelled_at`)).cancelled_at) {
    throw createError({ statusCode: 400, message: 'Die Schicht ist abgesagt' })
  }
  if ((await db(`students?id=in.(${studentIds.map(encodeURIComponent).join(',')})&deactivated_at=not.is.null&select=id&limit=1`)).length) {
    throw createError({ statusCode: 400, message: 'Deaktivierte Personen können nicht eingeladen werden' })
  }
  const rows = await db(`invitations?on_conflict=shift_id,student_id`, {
    method: 'POST',
    body: studentIds.map(studentId => ({ shift_id: shiftId, student_id: studentId })),
    onConflict: 'ignore',
  })
  // Telegram messages go out after the response, so the planner isn't kept waiting.
  event.waitUntil(sendInvites(rows.map(r => r.id)).catch(err => console.error('[telegram] sending invites failed', err)))
  return rows.map(toInvitation)
})
