// Student asks for a role or training; matching ignores it until a planner approves.
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const kind = body?.kind === 'role' ? 'role' : body?.kind === 'training' ? 'training' : null
  if (!kind) throw createError({ statusCode: 400, statusMessage: 'Art ist ungültig' })
  const rows = await db('qualification_requests', {
    method: 'POST',
    body: { student_id: str(body.studentId, 'Person'), [kind]: str(body.value, 'Wert'), note: optStr(body.note, 'Notiz', 1000) ?? '' },
  })
  return toRequest(one(rows))
})
