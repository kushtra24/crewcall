// Undo a deactivation (not after a GDPR erasure). Cancelled invitations stay cancelled.
export default defineEventHandler(async (event) => {
  const enc = encodeURIComponent(getRouterParam(event, 'id')!)
  await db(`students?id=eq.${enc}&erased_at=is.null`, { method: 'PATCH', body: { deactivated_at: null } })
  return toStudent(one(await db(`students?id=eq.${enc}&select=${STUDENT_SELECT}`)))
})
