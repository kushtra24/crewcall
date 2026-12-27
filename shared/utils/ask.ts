import type { CrewEvent, Invitation, Shift, Student, Venue } from '../types/crewcall'
import { roleLabel } from './labels.ts'

/**
 * Demo of "KI-Suche": NOT an AI. Finds a person (full name, or last name) or an event name in the question and
 * answers from the app's data: where the person works right now, confirmed shifts, open invitations.
 * Live, a language model would answer with these same lookups as its tools.
 */
export interface AskData { students: Student[], events: CrewEvent[], shifts: Shift[], invitations: Invitation[], venues: Venue[] }
export interface AskAnswer { blocks: { title?: string, lines: string[] }[], links: { label: string, to: string }[] }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036F]/g, '').replace(/ß/g, 'ss')
const hasWord = (text: string, word: string) => new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(text)
const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00`).toLocaleDateString('de-AT', { weekday: 'short', day: '2-digit', month: '2-digit' })
const MAX_PEOPLE = 3

/** `now` as local 'YYYY-MM-DDTHH:MM', the same format as shift times. */
export function askDemo(question: string, d: AskData, now: string): AskAnswer {
  const q = norm(question)
  const shift = (id: string) => d.shifts.find(s => s.id === id)!
  const eventOf = (s: Shift) => d.events.find(e => e.id === s.eventId)!
  const line = (s: Shift) => `${day(s.start)} ${s.start.slice(11)}–${s.end.slice(11)} · ${roleLabel[s.role]} · ${eventOf(s).name}`

  const pool = d.students.filter(s => !s.erasedAt)
  let people = pool.filter(s => q.includes(norm(`${s.firstName} ${s.lastName}`)))
  if (!people.length) people = pool.filter(s => s.lastName.length > 2 && hasWord(q, norm(s.lastName)))
  if (people.length) {
    const out: AskAnswer = { blocks: [], links: [] }
    if (people.length > MAX_PEOPLE) out.blocks.push({ lines: [`${people.length} Personen passen zu dieser Frage, hier die ersten ${MAX_PEOPLE}. Mit vollem Namen wird es eindeutig.`] })
    for (const p of people.slice(0, MAX_PEOPLE)) {
      const mine = d.invitations.filter(i => i.studentId === p.id).map(i => ({ i, s: shift(i.shiftId) })).filter(x => x.s && !x.s.cancelledAt)
      const now_ = mine.find(x => x.i.status === 'accepted' && x.s.start <= now && now < x.s.end)
      const confirmed = mine.filter(x => x.i.status === 'accepted' && x.s.start > now).sort((a, b) => a.s.start.localeCompare(b.s.start))
      const waiting = mine.filter(x => x.i.status === 'invited' && x.s.start > now).sort((a, b) => a.s.start.localeCompare(b.s.start))
      const name = `${p.firstName} ${p.lastName}`
      out.blocks.push({ title: `${name} (${p.city})${p.deactivatedAt ? ', deaktiviert' : ''}`, lines: [
        now_
          ? `Arbeitet gerade als ${roleLabel[now_.s.role]} bei „${eventOf(now_.s).name}“ (${d.venues.find(v => v.id === eventOf(now_.s).venueId)?.name}), bis ${now_.s.end.slice(11)} Uhr.`
          : 'Arbeitet gerade nicht.',
        confirmed.length ? `Bestätigte Schichten: ${confirmed.map(x => line(x.s)).join('; ')}.` : 'Keine bestätigten Schichten.',
        waiting.length ? `Offene Einladungen (wartet auf Antwort): ${waiting.map(x => line(x.s)).join('; ')}.` : 'Keine offenen Einladungen.',
      ] })
      out.links.push({ label: `Profil ${name}`, to: `/personal?person=${p.id}` })
      if (now_) out.links.push({ label: `Schicht ${eventOf(now_.s).name}`, to: `/shifts/${now_.s.id}` })
    }
    return out
  }

  const events = d.events.filter(e => q.includes(norm(e.name)))
  if (events.length) {
    const out: AskAnswer = { blocks: [], links: [] }
    for (const e of events.slice(0, MAX_PEOPLE)) {
      const es = d.shifts.filter(s => s.eventId === e.id && !s.cancelledAt)
      const filled = (s: Shift) => d.invitations.filter(i => i.shiftId === s.id && i.status === 'accepted').length
      out.blocks.push({ title: `${e.name}, ${day(e.date)}, ${d.venues.find(v => v.id === e.venueId)?.name}${e.cancelledAt ? ' (abgesagt)' : ''}`, lines: [
        es.length ? es.map(s => `${roleLabel[s.role]} ${s.start.slice(11)}–${s.end.slice(11)}: ${filled(s)} von ${s.places} besetzt`).join('; ') + '.' : 'Noch keine Schichten.',
      ] })
      out.links.push({ label: `Event ${e.name}`, to: `/events/${e.id}` })
    }
    return out
  }

  return {
    blocks: [{ lines: ['Dazu habe ich in der Demo nichts gefunden. Ich verstehe bisher Fragen zu Personen (mit Namen) und zu Events, zum Beispiel: „Wo arbeitet Lena Gruber gerade?“ oder „Welche Einladungen hat Lena Gruber offen?“'] }],
    links: [],
  }
}
