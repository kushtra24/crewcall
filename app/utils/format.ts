import type { Role, Training } from '#shared/types/crewcall'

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
export const hoursUntil = (iso: string) => Math.round((toDate(iso).getTime() - Date.now()) / 3_600_000)
