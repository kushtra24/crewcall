import type { ClientType, Qualification, Role, Student, Training } from '#shared/types/crewcall'

export const roleLabel: Record<Role, string> = {
  service: 'Service',
  bar: 'Bar',
  kueche: 'Küche',
  empfang: 'Empfang',
  logistik: 'Logistik',
}

export const roleIcon: Record<Role, string> = {
  service: 'restaurant',
  bar: 'local_bar',
  kueche: 'skillet',
  empfang: 'badge',
  logistik: 'local_shipping',
}

export const trainingLabel: Record<Training, string> = {
  hygiene: 'Hygieneschulung',
  bar: 'Barschulung',
  wein: 'Weinkunde',
}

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

export const qualLabel = (q: Qualification) => q.kind === 'role' ? `Rolle: ${roleLabel[q.value]}` : trainingLabel[q.value]

export const clientTypeLabel: Record<ClientType, string> = {
  hotel: 'Hotel',
  catering: 'Catering',
  location: 'Eventlocation',
  kongress: 'Kongress & Messe',
  firma: 'Unternehmen',
  privat: 'Privatkunde',
}
