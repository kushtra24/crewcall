// What changes while a page is open (replies, check-ins, requests, who linked Telegram); polled by the app every few seconds.
// TODO: ponytail: polling; switch to Supabase Realtime once there are real logins and row-level security policies.
export default defineEventHandler(async () => {
  const [invitations, requests, linked] = await Promise.all([
    db('invitations?select=*&order=sent_at'),
    db('qualification_requests?select=*&order=created_at.desc'),
    db<{ id: string }[]>('students?telegram_chat_id=not.is.null&select=id'),
  ])
  return { invitations: invitations.map(toInvitation), requests: requests.map(toRequest), linked: linked.map(s => s.id) }
})
