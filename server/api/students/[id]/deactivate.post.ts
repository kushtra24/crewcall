// Soft delete: upcoming invitations are cancelled (places free again); confirmed shifts get a Telegram notice.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const changed = await db<{ id: string, previous: string }[]>('rpc/deactivate_student', { method: 'POST', body: { p_student: id } })
  event.waitUntil(notifyCancelled(changed, 'Dein Profil bei Gastro Exclusive wurde deaktiviert.').catch(err => console.error('[telegram] deactivate notice failed', err)))
  // freed confirmed places go to the people who got "full"
  const freed = changed.filter(c => c.previous === 'accepted').map(c => c.id)
  const shiftIds = freed.length ? [...new Set((await db(`invitations?id=in.(${freed.map(encodeURIComponent).join(',')})&select=shift_id`)).map(r => r.shift_id as string))] : []
  const reoffered = (await Promise.all(shiftIds.map(s => reofferPlaces(s, p => event.waitUntil(p))))).flat()
  return {
    reoffered,
    student: toStudent(one(await db(`students?id=eq.${encodeURIComponent(id)}&select=${STUDENT_SELECT}`))),
    invitations: changed.length ? (await db(`invitations?id=in.(${changed.map(c => encodeURIComponent(c.id)).join(',')})`)).map(toInvitation) : [],
  }
})
