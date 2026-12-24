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
export const INVITE_SELECT = 'id,status,shift_id,student_id,telegram_message_id,telegram_shown_status,student:students(first_name,telegram_chat_id),shift:shifts(role,starts_at,ends_at,hourly_pay,cancel_reason,event:events(name,meeting_point,dresscode,venue:venues(name,address)))'

const finalLine: Record<string, string> = {
  accepted: '✅ <b>Du bist dabei!</b> Kannst du doch nicht? Über „Details“ kannst du absagen.',
  declined: '❌ Abgelehnt. Doch Zeit? Über „Details“ kannst du noch zusagen, solange Plätze frei sind.',
  full: '⏱ Diese Schicht ist inzwischen voll besetzt. Danke trotzdem!',
  withdrawn: '🚫 Du hast abgesagt. Danke, dass du Bescheid gegeben hast.',
}

/**
 * Link into the student app, logged in as that person.
 * ponytail: ?als=<id> is the demo login; with real logins this becomes a signed one-time link.
 */
let linksRejected = false // Telegram refused our link once (e.g. a local address): keep messages working without it
let warnedNoUrl = false
const appLink = (studentId: string, path: string) => {
  const base = useRuntimeConfig().public.appUrl
  if (!base && !warnedNoUrl) {
    warnedNoUrl = true
    console.warn('[telegram] NUXT_PUBLIC_APP_URL is not set: messages go out without links to the app (see .env.example)')
  }
  return base && !linksRejected ? `${base.replace(/\/$/, '')}${path}?als=${encodeURIComponent(studentId)}` : undefined
}
// Telegram only allows https addresses in buttons; a local http address goes into the text as a link instead.
const linkParts = (url: string | undefined, label: string) =>
  !url ? {} : url.startsWith('https://') ? { button: [{ text: label, url }] } : { line: `\n🔗 <a href="${url}">${label}</a>` }
/** Links under a shift message: its details in the app, and the person's profile. */
const shiftLinks = (studentId: string, shiftId: string) => {
  const parts = [linkParts(appLink(studentId, `/app/schichten/${shiftId}`), '📄 Details ansehen'), linkParts(appLink(studentId, '/app/profil'), '👤 Mein Profil')]
  return { line: parts.map(p => p.line ?? '').join('') || undefined, button: parts.flatMap(p => p.button ?? []) }
}

/** Message text for an invitation; with a final status, the answer replaces the "first come" hint. */
export function inviteText(inv: Record<string, any>, intro?: string) {
  const link = shiftLinks(inv.student_id, inv.shift_id)
  const sh = inv.shift
  const e = sh.event
  return [
    intro ?? `Hallo ${esc(inv.student.first_name)}, neue Schicht für dich:`,
    '',
    `<b>${esc(roleLabel[sh.role as Role])} · ${esc(e.name)}</b>`,
    `📍 ${esc(e.venue.name)}, ${esc(e.venue.address)}`,
    `🗓 ${when(sh.starts_at, { weekday: 'short', day: '2-digit', month: '2-digit' })} · ${when(sh.starts_at, { hour: '2-digit', minute: '2-digit' })}–${when(sh.ends_at, { hour: '2-digit', minute: '2-digit' })}`,
    `💶 ${euro(Number(sh.hourly_pay))} pro Stunde`,
    e.meeting_point ? `🚪 Treffpunkt: ${esc(e.meeting_point)}` : null,
    e.dresscode ? `👔 Dresscode: ${esc(e.dresscode)}` : null,
    '',
    inv.status === 'cancelled'
      ? `🚫 <b>Abgesagt von Gastro Exclusive.</b>${sh.cancel_reason ? ` Grund: ${esc(sh.cancel_reason)}` : ''} Du musst nichts tun.`
      : finalLine[inv.status] ?? 'Wer zuerst zusagt, bekommt den Platz.',
    link.line ?? null,
  ].filter(x => x !== null).join('\n')
}

/** Answer buttons while open, plus the details button if the app has an https address. */
function keyboard(inv: Record<string, any>) {
  const link = shiftLinks(inv.student_id, inv.shift_id)
  const rows: object[][] = []
  if (inv.status === 'invited') rows.push([{ text: '✅ Annehmen', callback_data: `r:${inv.id}:1` }, { text: '❌ Ablehnen', callback_data: `r:${inv.id}:0` }])
  if (link.button.length) rows.push(link.button)
  return { inline_keyboard: rows }
}

/**
 * Send invitation messages to everyone with a linked chat.
 * ponytail: sequential, ~25 messages/s (Telegram allows ~30/s per bot). Plenty for 2× the places of a shift;
 * for mass messages to the whole pool, move to an outbox table + worker.
 */
export async function sendInvites(ids: string[], intro?: (firstName: string) => string) {
  if (!telegramEnabled() || !ids.length) return
  const rows = await db(`invitations?id=in.(${ids.map(encodeURIComponent).join(',')})&select=${INVITE_SELECT}`)
  for (const inv of rows) {
    const chat = inv.student?.telegram_chat_id
    if (!chat) continue
    const send = () => tg<{ message_id: number }>('sendMessage', { chat_id: chat, text: inviteText(inv, intro?.(esc(inv.student.first_name))), parse_mode: 'HTML', reply_markup: keyboard(inv) })
    let msg = await send()
    if (!msg && useRuntimeConfig().public.appUrl && !linksRejected) {
      linksRejected = true // retry once without the app link
      if ((msg = await send())) console.warn('[telegram] links to NUXT_PUBLIC_APP_URL are rejected by Telegram, sending without them')
      else linksRejected = false
    }
    if (msg) await db(`invitations?id=eq.${encodeURIComponent(inv.id)}`, { method: 'PATCH', body: { telegram_message_id: msg.message_id, telegram_shown_status: inv.status } })
    await new Promise(r => setTimeout(r, 40))
  }
}

/**
 * Update Telegram messages of a shift: after an answer only those whose shown answer is out of date;
 * with force (the shift itself was edited) all of them.
 */
export async function settleMessages(shiftId: string, force = false) {
  if (!telegramEnabled()) return
  const rows = await db(`invitations?shift_id=eq.${encodeURIComponent(shiftId)}&telegram_message_id=not.is.null&select=${INVITE_SELECT}`)
  for (const inv of rows.filter(r => (force || r.status !== r.telegram_shown_status) && r.student?.telegram_chat_id)) {
    await tg('editMessageText', { chat_id: inv.student.telegram_chat_id, message_id: inv.telegram_message_id, text: inviteText(inv), parse_mode: 'HTML', reply_markup: keyboard(inv) })
    await db(`invitations?id=eq.${encodeURIComponent(inv.id)}`, { method: 'PATCH', body: { telegram_shown_status: inv.status } })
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
    if (!token) {
      // Already linked: /start (or the menu button) brings the profile link back.
      const [me] = await db(`students?telegram_chat_id=eq.${chat}&select=id,first_name`)
      const profile = me && linkParts(appLink(me.id, '/app/profil'), '👤 Mein Profil')
      return void tg('sendMessage', {
        chat_id: chat,
        parse_mode: 'HTML',
        text: me ? `Hallo ${esc(me.first_name)}! Neue Einladungen kommen automatisch hier an.${profile?.line ?? ''}` : 'Hallo! Verbinde dein Konto über „Telegram verbinden“ in deinem Crewcall-Profil.',
        reply_markup: profile?.button ? { inline_keyboard: [profile.button] } : undefined,
      })
    }
    const [student] = await db(`students?telegram_link_token=eq.${encodeURIComponent(token)}&telegram_link_expires_at=gt.${new Date().toISOString()}&select=id,first_name`)
    if (!student) return void tg('sendMessage', { chat_id: chat, text: 'Dieser Link ist abgelaufen. Bitte im Crewcall-Profil neu auf „Telegram verbinden“ tippen.' })
    // A chat belongs to one person: unlink it from anyone else first (e.g. a shared test phone).
    await db(`students?telegram_chat_id=eq.${chat}&id=neq.${encodeURIComponent(student.id)}`, { method: 'PATCH', body: { telegram_chat_id: null, telegram_connected: false } })
    await db(`students?id=eq.${encodeURIComponent(student.id)}`, {
      method: 'PATCH',
      body: { telegram_chat_id: chat, telegram_connected: true, telegram_link_token: null, telegram_link_expires_at: null },
    })
    const profile = linkParts(appLink(student.id, '/app/profil'), '👤 Mein Profil')
    return void tg('sendMessage', {
      chat_id: chat,
      parse_mode: 'HTML',
      text: `Verbunden, ${esc(student.first_name)}! Ab jetzt bekommst du Einladungen zu passenden Schichten hier. Antworte mit den Knöpfen unter der Nachricht.${profile.line ?? ''}`,
      reply_markup: profile.button ? { inline_keyboard: [profile.button] } : undefined,
    })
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

/**
 * Tell people about a change or cancellation of their shift with a new message (edits don't notify),
 * then bring the original invitation messages up to date.
 */
export async function notifyShift(shiftId: string, studentIds: string[], title: string, lines: string[]) {
  if (!telegramEnabled()) return
  if (studentIds.length) {
    const rows = await db(`invitations?shift_id=eq.${encodeURIComponent(shiftId)}&student_id=in.(${studentIds.map(encodeURIComponent).join(',')})&select=${INVITE_SELECT}`)
    for (const inv of rows) {
      const chat = inv.student?.telegram_chat_id
      if (!chat) continue
      const sh = inv.shift
      const link = shiftLinks(inv.student_id, inv.shift_id)
      await tg('sendMessage', {
        chat_id: chat,
        parse_mode: 'HTML',
        text: [
          title,
          `<b>${esc(roleLabel[sh.role as Role])} · ${esc(sh.event.name)}</b>, ${when(sh.starts_at, { weekday: 'short', day: '2-digit', month: '2-digit' })}`,
          '',
          ...lines.map(esc),
          link.line ?? null,
        ].filter(x => x !== null).join('\n'),
        reply_markup: link.button.length ? { inline_keyboard: [link.button] } : undefined,
      })
      await new Promise(r => setTimeout(r, 40))
    }
  }
  await settleMessages(shiftId, true)
}

/** After cancel_shift / cancel_event: confirmed people get a message, everyone's invitation message is updated. */
export async function notifyCancelled(changed: { id: string, previous: string }[], reason: string) {
  if (!telegramEnabled() || !changed.length) return
  const rows = await db(`invitations?id=in.(${changed.map(c => encodeURIComponent(c.id)).join(',')})&select=id,shift_id,student_id`)
  const wasConfirmed = new Set(changed.filter(c => c.previous === 'accepted').map(c => c.id))
  for (const shiftId of new Set(rows.map(r => r.shift_id as string))) {
    const confirmed = rows.filter(r => r.shift_id === shiftId && wasConfirmed.has(r.id)).map(r => r.student_id)
    await notifyShift(shiftId, confirmed, '❗ Schicht abgesagt', [`Grund: ${reason}`, 'Du musst nichts tun. Danke für deine Zusage!'])
  }
}

/**
 * "Platz frei geworden": people who got "full" on this shift are invited again (database decides), and get a
 * new Telegram message with answer buttons. Returns the re-opened invitations right away; messages go out in the background.
 */
export async function reofferPlaces(shiftId: string, waitUntil: (p: Promise<unknown>) => void) {
  const ids = await db<string[]>('rpc/reoffer_places', { method: 'POST', body: { p_shift: shiftId } })
  if (!ids.length) return []
  waitUntil(sendInvites(ids, name => `🔔 <b>Platz frei geworden!</b> Hallo ${name}, bei dieser Schicht ist wieder ein Platz frei:`)
    .catch(err => console.error('[telegram] re-offer failed', err)))
  return (await db(`invitations?id=in.(${ids.map(encodeURIComponent).join(',')})`)).map(toInvitation)
}
