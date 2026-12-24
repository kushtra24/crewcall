// Cancel one shift. Confirmed people get a Telegram message; open invitations lose their buttons.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const reason = str((await readBody(event))?.reason, 'Grund', 500)
  const changed = await db<{ id: string, previous: string }[]>('rpc/cancel_shift', { method: 'POST', body: { p_shift: id, p_reason: reason } })
  event.waitUntil(notifyCancelled(changed, reason).catch(err => console.error('[telegram] cancel notice failed', err)))
  return {
    shift: toShift(one(await db(`shifts?id=eq.${encodeURIComponent(id)}`))),
    invitations: (await db(`invitations?shift_id=eq.${encodeURIComponent(id)}`)).map(toInvitation),
  }
})
