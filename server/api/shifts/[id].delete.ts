// Delete a shift entered by mistake. Once invitations went out it has to be cancelled instead.
export default defineEventHandler(async (event) => {
  const enc = encodeURIComponent(getRouterParam(event, 'id')!)
  if ((await db(`invitations?shift_id=eq.${enc}&select=id&limit=1`)).length) {
    throw createError({ statusCode: 409, message: 'Es wurden schon Einladungen verschickt. Bitte absagen statt löschen.' })
  }
  await db(`shifts?id=eq.${enc}`, { method: 'DELETE' })
  return { ok: true }
})
