// Planner approves or rejects a request; approval adds the role/training to the student (decide_request).
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const body = await readBody(event)
  await db('rpc/decide_request', { method: 'POST', body: { p_id: id, p_approve: body?.approve === true } })
  const request = toRequest(one(await db(`qualification_requests?id=eq.${encodeURIComponent(id)}`)))
  const student = toStudent(one(await db(`students?id=eq.${encodeURIComponent(request.studentId)}&select=${STUDENT_SELECT}`)))
  return { request, student }
})
