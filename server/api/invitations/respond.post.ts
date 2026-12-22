// A student accepts or declines. First come, first served is decided in the database (respond_invitation).
// ponytail: anyone can answer for anyone until students log in for real (Telegram login / magic link).
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const rows = await db('rpc/respond_invitation', {
    method: 'POST',
    body: { p_shift: str(body?.shiftId, 'Schicht'), p_student: str(body?.studentId, 'Person'), p_accept: body?.accept === true },
  })
  return rows.map(toInvitation) // every invitation of the shift, since others may have turned 'full'
})
