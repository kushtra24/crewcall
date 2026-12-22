// Invite people to a shift. Already-invited people are skipped (unique shift + student).
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const shiftId = str(body?.shiftId, 'Schicht')
  const studentIds = list(body?.studentIds, 'Personen')
  if (!studentIds.length) return []
  const rows = await db(`invitations?on_conflict=shift_id,student_id`, {
    method: 'POST',
    body: studentIds.map(studentId => ({ shift_id: shiftId, student_id: studentId })),
    onConflict: 'ignore',
  })
  // Telegram messages go out after the response, so the planner isn't kept waiting.
  event.waitUntil(sendInvites(rows.map(r => r.id)).catch(err => console.error('[telegram] sending invites failed', err)))
  return rows.map(toInvitation)
})
