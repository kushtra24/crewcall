// Telegram bot: invitations with Annehmen/Ablehnen buttons, linking a student's chat, updating messages.
// Telegram Bot API: https://core.telegram.org/bots/api
import { roleLabel } from '#shared/utils/labels'
import type { Role } from '#shared/types/crewcall'

export const telegramEnabled = () => !!useRuntimeConfig().telegramBotToken

/** Call the Bot API. Returns undefined instead of throwing: a failed message must never break saving. */
export async function tg<T = any>(method: string, body: Record<string, unknown>): Promise<T | undefined> {
  const token = useRuntimeConfig().telegramBotToken
  if (!token) return
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => undefined)
  const data = await res?.json().catch(() => undefined) as { ok: boolean, result?: T, error_code?: number, description?: string } | undefined
  if (data?.ok) return data.result
  console.warn(`[telegram] ${method} failed:`, data?.description ?? 'no response')
  // 403 = the student blocked the bot or deleted their account: stop sending to that chat.
  if (data?.error_code === 403 && body.chat_id) {
    await db(`students?telegram_chat_id=eq.${body.chat_id}`, { method: 'PATCH', body: { telegram_chat_id: null, telegram_connected: false } })
  }
}

const esc = (s: string) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const when = (iso: string, opts: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', ...opts })
const euro = (n: number) => n.toLocaleString('de-AT', { style: 'currency', currency: 'EUR' })

// Invitation with everything the message shows, in one PostgREST query.
export const INVITE_SELECT = 'id,status,shift_id,telegram_message_id,student:students(first_name,telegram_chat_id),shift:shifts(role,starts_at,ends_at,hourly_pay,event:events(name,meeting_point,dresscode,venue:venues(name,address)))'

const finalLine: Record<string, string> = {
  accepted: '✅ <b>Du bist dabei!</b> Alle Infos findest du in der Crewcall-App.',
  declined: '❌ Abgelehnt. Danke für die schnelle Rückmeldung!',
  full: '⏱ Diese Schicht ist inzwischen voll besetzt. Danke trotzdem!',
  withdrawn: 'Du hast abgesagt.',
}

/** Message text for an invitation; with a final status, the answer replaces the "first come" hint. */
export function inviteText(inv: Record<string, any>) {
  const sh = inv.shift
  const e = sh.event
  return [
    `Hallo ${esc(inv.student.first_name)}, neue Schicht für dich:`,
    '',
    `<b>${esc(roleLabel[sh.role as Role])} · ${esc(e.name)}</b>`,
    `📍 ${esc(e.venue.name)}, ${esc(e.venue.address)}`,
    `🗓 ${when(sh.starts_at, { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${when(sh.starts_at, { hour: '2-digit', minute: '2-digit' })}–${when(sh.ends_at, { hour: '2-digit', minute: '2-digit' })}`,
    `💶 ${euro(Number(sh.hourly_pay))} pro Stunde`,
    e.meeting_point ? `🚪 Treffpunkt: ${esc(e.meeting_point)}` : null,
    e.dresscode ? `👔 Dresscode: ${esc(e.dresscode)}` : null,
    '',
    finalLine[inv.status] ?? 'Wer zuerst zusagt, bekommt den Platz.',
  ].filter(x => x !== null).join('\n')
}

const buttons = (id: string) => ({
  inline_keyboard: [[{ text: '✅ Annehmen', callback_data: `r:${id}:1` }, { text: '❌ Ablehnen', callback_data: `r:${id}:0` }]],
})

/**
 * Send invitation messages to everyone with a linked chat.
 * ponytail: sequential, ~25 messages/s (Telegram allows ~30/s per bot). Plenty for 2× the places of a shift;
 * for mass messages to the whole pool, move to an outbox table + worker.
 */
export async function sendInvites(ids: string[]) {
  if (!telegramEnabled() || !ids.length) return
  const rows = await db(`invitations?id=in.(${ids.map(encodeURIComponent).join(',')})&select=${INVITE_SELECT}`)
  for (const inv of rows) {
    const chat = inv.student?.telegram_chat_id
    if (!chat) continue
    const msg = await tg<{ message_id: number }>('sendMessage', { chat_id: chat, text: inviteText(inv), parse_mode: 'HTML', reply_markup: buttons(inv.id) })
    if (msg) await db(`invitations?id=eq.${encodeURIComponent(inv.id)}`, { method: 'PATCH', body: { telegram_message_id: msg.message_id } })
    await new Promise(r => setTimeout(r, 40))
  }
}

/** After answers on a shift: replace the buttons of every answered or no-longer-open invitation with the result. */
export async function settleMessages(shiftId: string) {
  if (!telegramEnabled()) return
  const rows = await db(`invitations?shift_id=eq.${encodeURIComponent(shiftId)}&status=neq.invited&telegram_message_id=not.is.null&select=${INVITE_SELECT}`)
  for (const inv of rows) {
    await tg('editMessageText', { chat_id: inv.student.telegram_chat_id, message_id: inv.telegram_message_id, text: inviteText(inv), parse_mode: 'HTML' })
    await db(`invitations?id=eq.${encodeURIComponent(inv.id)}`, { method: 'PATCH', body: { telegram_message_id: null } })
  }
}

/** One-time link that connects a student's Telegram chat: t.me/<bot>?start=<token>, valid 1 hour. */
export async function createLinkToken(studentId: string) {
  const token = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, '0')).join('') // 36 chars, Telegram allows 64
  await db(`students?id=eq.${encodeURIComponent(studentId)}`, {
    method: 'PATCH',
    body: { telegram_link_token: token, telegram_link_expires_at: new Date(Date.now() + 3_600_000).toISOString() },
  })
  return token
}

/** Handle one update from Telegram (webhook or polling). */
export async function handleUpdate(update: Record<string, any>) {
  const msg = update.message
  if (msg?.text?.startsWith('/start')) {
    const token = msg.text.split(' ')[1]
    const chat = msg.chat.id
    if (!token) return void tg('sendMessage', { chat_id: chat, text: 'Hallo! Verbinde dein Konto über „Telegram verbinden“ in deinem Crewcall-Profil.' })
    const [student] = await db(`students?telegram_link_token=eq.${encodeURIComponent(token)}&telegram_link_expires_at=gt.${new Date().toISOString()}&select=id,first_name`)
    if (!student) return void tg('sendMessage', { chat_id: chat, text: 'Dieser Link ist abgelaufen. Bitte im Crewcall-Profil neu auf „Telegram verbinden“ tippen.' })
    // A chat belongs to one person: unlink it from anyone else first (e.g. a shared test phone).
    await db(`students?telegram_chat_id=eq.${chat}&id=neq.${encodeURIComponent(student.id)}`, { method: 'PATCH', body: { telegram_chat_id: null, telegram_connected: false } })
    await db(`students?id=eq.${encodeURIComponent(student.id)}`, {
      method: 'PATCH',
      body: { telegram_chat_id: chat, telegram_connected: true, telegram_link_token: null, telegram_link_expires_at: null },
    })
    return void tg('sendMessage', { chat_id: chat, text: `Verbunden, ${student.first_name}! Ab jetzt bekommst du Einladungen zu passenden Schichten hier. Antworte mit den Knöpfen unter der Nachricht.` })
  }

  const cb = update.callback_query
  const m = /^r:(.+):([01])$/.exec(cb?.data ?? '')
  if (!cb || !m) return
  const [inv] = await db(`invitations?id=eq.${encodeURIComponent(m[1]!)}&select=id,shift_id,student_id,status,student:students(telegram_chat_id)`)
  // Only the invited person's own chat may answer.
  if (!inv || inv.student?.telegram_chat_id !== cb.from.id) return void tg('answerCallbackQuery', { callback_query_id: cb.id, text: 'Diese Einladung gehört nicht zu deinem Konto.' })
  const rows = await db('rpc/respond_invitation', { method: 'POST', body: { p_shift: inv.shift_id, p_student: inv.student_id, p_accept: m[2] === '1' } })
  const status = rows.find(r => r.id === inv.id)?.status
  await tg('answerCallbackQuery', { callback_query_id: cb.id, text: status === 'accepted' ? 'Du bist dabei!' : status === 'full' ? 'Leider schon voll.' : 'Abgelehnt.' })
  await settleMessages(inv.shift_id)
}
