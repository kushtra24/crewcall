import type { ClientType, OnSiteStatus, Qualification, Student } from '#shared/types/crewcall'
import { roleLabel, trainingLabel } from '#shared/utils/labels'

export const fmtEuro = (n: number) => n.toLocaleString('de-AT', { style: 'currency', currency: 'EUR' })

// 'YYYY-MM-DD' alone would parse as UTC, so pin it to local midnight.
const toDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00` : iso)

export const fmtDate = (iso: string) => toDate(iso).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' })
export const fmtWeekday = (iso: string) => toDate(iso).toLocaleDateString('de-AT', { weekday: 'short' })
export const fmtTime = (iso: string) => iso.slice(11, 16)
export function fmtAgo(iso: string, now = Date.now()) {
  const min = Math.round((now - new Date(iso).getTime()) / 60_000)
  if (min < 1) return 'gerade eben'
  if (min < 60) return `vor ${min} Min.`
  if (min < 24 * 60) return `vor ${Math.round(min / 60)} Std.`
  return fmtDate(iso)
}

export const hoursUntil = (iso: string) => Math.round((toDate(iso).getTime() - Date.now()) / 3_600_000)

// ponytail: fake contact details derived from the id and name; real ones come from the student's sign-up.
export const fakePhone = (s: Student) => {
  const n = Number(s.id.replace(/\D/g, '').slice(-6)) || 1
  return `+43 6${n * 7919 % 90 + 10} ${String(n * 104729 % 9000000 + 1000000).replace(/(\d{3})(\d{2})(\d{2})/, '$1 $2 $3')}`
}
export const fakeEmail = (s: Student) => `${s.firstName}.${s.lastName}@studierende.example`.toLowerCase()

const zip: Record<Student['city'], string> = { Wien: '1070', Salzburg: '5020', Linz: '4020', Graz: '8010' }
const dayISO = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
/** Onboarding papers. ponytail: derived from the id like fakePhone; real ones come from sign-up and the HR system. */
export const fakePapers = (s: Student) => {
  const n = Number(s.id.replace(/\D/g, '')) || 1
  return {
    street: `${['Lindengasse', 'Bahnhofstraße', 'Gartenweg', 'Schulgasse', 'Feldstraße'][n % 5]} ${n % 40 + 1}`,
    zip: zip[s.city],
    ibanLast4: String(n * 7919 % 9000 + 1000),
    contractSigned: dayISO(-(n * 37 % 700) - 20),
    idType: n % 3 ? 'Reisepass' : 'Personalausweis',
    idVerified: n % 11 !== 0, // every 11th still waiting for the check
    // mostly years ahead; every 13th expires within weeks, every 17th already expired
    idValidUntil: dayISO(n % 17 === 0 ? -(n % 60) - 5 : n % 13 === 0 ? n % 40 + 10 : n * 53 % 2500 + 200),
  }
}

export const qualLabel = (q: Qualification) => q.kind === 'role' ? `Rolle: ${roleLabel[q.value]}` : trainingLabel[q.value]

export const clientTypeLabel: Record<ClientType, string> = {
  hotel: 'Hotel',
  catering: 'Catering',
  location: 'Eventlocation',
  kongress: 'Kongress & Messe',
  firma: 'Unternehmen',
  privat: 'Privatkunde',
}

export const onSiteLabel: Record<OnSiteStatus | 'zugesagt', { label: string, icon: string, tone: 'confirmed' | 'invited' | 'cancelled' | 'pending' }> = {
  zugesagt: { label: 'Zugesagt', icon: 'schedule', tone: 'pending' },
  unterwegs: { label: 'Unterwegs', icon: 'directions_walk', tone: 'invited' },
  verspaetet: { label: 'Verspätet', icon: 'running_with_errors', tone: 'cancelled' },
  angekommen: { label: 'Am Treffpunkt', icon: 'pin_drop', tone: 'confirmed' },
  arbeitet: { label: 'Im Einsatz', icon: 'work', tone: 'confirmed' },
}
