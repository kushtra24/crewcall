// Cancel an event with all its shifts. Confirmed people get a Telegram message; open invitations lose their buttons.
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')!
  const reason = str((await readBody(event))?.reason, 'Grund', 500)
  const changed = await db<{ id: string, previous: string }[]>('rpc/cancel_event', { method: 'POST', body: { p_event: id, p_reason: reason } })
  const shifts = (await db(`shifts?event_id=eq.${encodeURIComponent(id)}`)).map(toShift)
  event.waitUntil(notifyCancelled(changed, reason).catch(err => console.error('[telegram] cancel notice failed', err)))
  return {
    event: toEvent(one(await db(`events?id=eq.${encodeURIComponent(id)}`))),
    shifts,
    invitations: (await db(`invitations?shift_id=in.(${shifts.map(s => encodeURIComponent(s.id)).join(',') || 'none'})`)).map(toInvitation),
  }
})
