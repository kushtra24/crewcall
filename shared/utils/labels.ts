// German labels, shared by the app and the matching explanations.
import type { DaySlot, Role, Training } from '../types/crewcall'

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

export const slotLabel: Record<DaySlot, string> = { vormittag: 'Vormittag', nachmittag: 'Nachmittag', abend: 'Abend', nacht: 'Nacht' }
export const weekdayLabel = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
