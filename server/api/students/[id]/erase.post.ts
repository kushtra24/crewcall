// GDPR erasure of a deactivated person. Cannot be undone.
// TODO: no audit trail of who erased whom; add one with real logins (DSGVO Art. 5(2) accountability).
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  await db('rpc/erase_student', { method: 'POST', body: { p_student: id } })
  return toStudent(one(await db(`students?id=eq.${encodeURIComponent(id)}&select=${STUDENT_SELECT}`)))
})
