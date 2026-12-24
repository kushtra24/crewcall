// Soft delete: upcoming invitations are cancelled (places free again); confirmed shifts get a Telegram notice.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const changed = await db<{ id: string, previous: string }[]>('rpc/deactivate_student', { method: 'POST', body: { p_student: id } })
  event.waitUntil(notifyCancelled(changed, 'Dein Profil bei Gastro Exclusive wurde deaktiviert.').catch(err => console.error('[telegram] deactivate notice failed', err)))
  return {
    student: toStudent(one(await db(`students?id=eq.${encodeURIComponent(id)}&select=${STUDENT_SELECT}`))),
    invitations: changed.length ? (await db(`invitations?id=in.(${changed.map(c => encodeURIComponent(c.id)).join(',')})`)).map(toInvitation) : [],
  }
})
