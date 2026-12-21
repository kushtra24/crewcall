// Fictional demo data. Deterministic (seeded) so server and client render the same thing.
import { suggestStaff } from '../utils/match.ts'
import type { City, Client, CrewEvent, DaySlot, Invitation, Role, Shift, Student, Training, Venue, Weekday } from '../types/crewcall'

let seed = 42
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
const some = <T>(xs: readonly T[], p: number): T[] => xs.filter(() => rand() < p)

const cityCenter: Record<City, { lat: number, lng: number }> = {
  Wien: { lat: 48.2082, lng: 16.3738 },
  Salzburg: { lat: 47.8095, lng: 13.055 },
  Linz: { lat: 48.3069, lng: 14.2858 },
  Graz: { lat: 47.0707, lng: 15.4395 },
}

export const clients: Client[] = [
  { id: 'c1', name: 'Grand Hotel Salzach' },
  { id: 'c2', name: 'Schlosssaal Leopold' },
  { id: 'c3', name: 'Kongresszentrum Donau' },
  { id: 'c4', name: 'Murblick Catering' },
]

export const venues: Venue[] = [
  { id: 'v1', name: 'Grand Hotel Salzach', city: 'Salzburg', address: 'Salzachkai 12, 5020 Salzburg', lat: 47.803, lng: 13.048 },
  { id: 'v2', name: 'Schlosssaal Leopold', city: 'Salzburg', address: 'Leopoldsweg 3, 5020 Salzburg', lat: 47.79, lng: 13.03 },
  { id: 'v3', name: 'Kongresszentrum Donau', city: 'Linz', address: 'Donaulände 8, 4020 Linz', lat: 48.309, lng: 14.29 },
  { id: 'v4', name: 'Palais am Ring', city: 'Wien', address: 'Ringstraße 21, 1010 Wien', lat: 48.205, lng: 16.369 },
  { id: 'v5', name: 'Murblick Eventhalle', city: 'Graz', address: 'Lendkai 40, 8020 Graz', lat: 47.075, lng: 15.432 },
]

const firstNames = ['Lena', 'Jakob', 'Sophie', 'Lukas', 'Anna', 'Elias', 'Marie', 'David', 'Laura', 'Felix', 'Hannah', 'Tobias', 'Julia', 'Simon', 'Sarah', 'Paul', 'Lea', 'Maximilian', 'Katharina', 'Noah']
const lastNames = ['Gruber', 'Huber', 'Wagner', 'Pichler', 'Moser', 'Steiner', 'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder', 'Schmid', 'Winkler', 'Weber', 'Schwarz', 'Bauer', 'Lang']
const cities: City[] = ['Salzburg', 'Salzburg', 'Salzburg', 'Wien', 'Wien', 'Linz', 'Graz'] // weighted: HQ is Salzburg
const roles: Role[] = ['service', 'bar', 'kueche', 'empfang', 'logistik']
const trainings: Training[] = ['hygiene', 'bar', 'wein']
const slots: DaySlot[] = ['vormittag', 'nachmittag', 'abend', 'nacht']

export const students: Student[] = Array.from({ length: 120 }, (_, i) => {
  const city = pick(cities)
  const c = cityCenter[city]
  const availability: Partial<Record<Weekday, DaySlot[]>> = {}
  for (let d = 0 as Weekday; d < 7; d++) {
    const daySlots = some(slots, d >= 4 ? 0.7 : 0.35) // more availability Fri–Sun
    if (daySlots.length) availability[d] = daySlots
  }
  const ownRoles = some(roles, 0.4)
  return {
    id: `s${i + 1}`,
    firstName: pick(firstNames),
    lastName: pick(lastNames),
    city,
    lat: c.lat + (rand() - 0.5) * 0.1,
    lng: c.lng + (rand() - 0.5) * 0.1,
    roles: ownRoles.length ? ownRoles : ['service'],
    trainings: some(trainings, 0.45),
    rating: Math.round((3.5 + rand() * 1.5) * 10) / 10,
    reliability: Math.round((0.75 + rand() * 0.25) * 100) / 100,
    hoursThisMonth: Math.floor(rand() * 120),
    telegramConnected: rand() < 0.85,
    availability,
    shiftsByClient: Object.fromEntries(some(clients, 0.3).map(cl => [cl.id, 1 + Math.floor(rand() * 8)])),
    blockedByClients: rand() < 0.05 ? [pick(clients).id] : [],
  }
})

export const events: CrewEvent[] = [
  { id: 'e1', name: 'Galadinner Frühlingsball', clientId: 'c1', venueId: 'v1', date: '2027-01-09', briefing: 'Dresscode: schwarze Hose, weißes Hemd. Treffpunkt 17:30 Personaleingang Ost.' },
  { id: 'e2', name: 'Hochzeit Familie Lechner', clientId: 'c2', venueId: 'v2', date: '2027-01-16', briefing: 'Dresscode: komplett schwarz. Treffpunkt 13:30 beim Hintereingang.' },
  { id: 'e3', name: 'Fachkongress Logistik', clientId: 'c3', venueId: 'v3', date: '2027-01-14', briefing: 'Dresscode: Business. Akkreditierung am Empfang abholen.' },
  { id: 'e4', name: 'Neujahrsempfang Palais', clientId: 'c1', venueId: 'v4', date: '2027-01-08', briefing: 'Dresscode: schwarz, Namensschild wird gestellt.' },
  { id: 'e5', name: 'Firmenfeier Murblick', clientId: 'c4', venueId: 'v5', date: '2027-01-23', briefing: 'Dresscode: schwarze Hose, Poloshirt wird gestellt.' },
]

export const shifts: Shift[] = [
  { id: 'sh1', eventId: 'e1', role: 'service', start: '2027-01-09T18:00', end: '2027-01-10T01:00', places: 6, hourlyPay: 16, requiredTrainings: [] },
  { id: 'sh2', eventId: 'e1', role: 'bar', start: '2027-01-09T18:00', end: '2027-01-10T02:00', places: 2, hourlyPay: 18, requiredTrainings: [] },
  { id: 'sh3', eventId: 'e2', role: 'service', start: '2027-01-16T14:00', end: '2027-01-16T23:00', places: 8, hourlyPay: 15, requiredTrainings: [] },
  { id: 'sh4', eventId: 'e2', role: 'kueche', start: '2027-01-16T12:00', end: '2027-01-16T22:00', places: 3, hourlyPay: 15, requiredTrainings: ['hygiene'] },
  { id: 'sh5', eventId: 'e3', role: 'empfang', start: '2027-01-14T07:30', end: '2027-01-14T16:00', places: 4, hourlyPay: 14, requiredTrainings: [] },
  { id: 'sh6', eventId: 'e4', role: 'service', start: '2027-01-08T18:30', end: '2027-01-08T23:30', places: 5, hourlyPay: 16, requiredTrainings: [] },
  { id: 'sh7', eventId: 'e5', role: 'service', start: '2027-01-23T17:00', end: '2027-01-24T00:00', places: 6, hourlyPay: 15, requiredTrainings: [] },
  { id: 'sh8', eventId: 'e5', role: 'bar', start: '2027-01-23T17:00', end: '2027-01-24T01:00', places: 2, hourlyPay: 17, requiredTrainings: ['bar'] },
]

// Invitations for the demo shift sh1, taken from its own top suggestions so the live-status column makes sense.
const statuses = ['accepted', 'accepted', 'accepted', 'invited', 'invited', 'declined'] as const
const top = suggestStaff(shifts[0]!, venues[0]!, 'c1', students, [], shifts)
export const invitations: Invitation[] = statuses.map((status, i) => ({
  id: `i${i + 1}`,
  shiftId: 'sh1',
  studentId: top[i]!.student.id,
  status,
  sentAt: '2026-12-21T10:00',
}))
