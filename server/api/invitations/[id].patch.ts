// Shift day: set the on-site status, or record a last-minute cancellation of a confirmed person.
const STATUS = ['unterwegs', 'verspaetet', 'angekommen', 'arbeitet']

export default defineEventHandler(async (event) => {
  const id = encodeURIComponent(getRouterParam(event, 'id')!)
  const body = await readBody(event)
  if (body?.withdrawnReason !== undefined) {
    const rows = await db(`invitations?id=eq.${id}&status=eq.accepted`, {
      method: 'PATCH',
      body: { status: 'withdrawn', withdrawn_reason: str(body.withdrawnReason, 'Grund', 500), responded_at: new Date().toISOString(), on_site_status: null, on_site_at: null, late_minutes: null },
    })
    const shiftId = one(rows).shift_id
    event.waitUntil(settleMessages(shiftId).catch(err => console.error('[telegram] updating messages failed', err)))
    return { invitation: toInvitation(one(rows)), reoffered: await reofferPlaces(shiftId, p => event.waitUntil(p)) }
  }
  if (!STATUS.includes(body?.onSiteStatus)) throw createError({ statusCode: 400, message: 'Status ist ungültig' })
  const rows = await db(`invitations?id=eq.${id}&status=eq.accepted`, {
    method: 'PATCH',
    body: { on_site_status: body.onSiteStatus, on_site_at: new Date().toISOString(), late_minutes: body.lateMinutes ? num(body.lateMinutes, 'Verspätung') : null },
  })
  return toInvitation(one(rows))
})
