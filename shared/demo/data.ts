// Fictional demo data. Students are seeded (same every load); event dates are relative to today so the demo always looks current.
import { suggestStaff } from '../utils/match.ts'
import type { City, Client, CrewEvent, TeamMember, DaySlot, Invitation, QualificationRequest, Role, Shift, Student, Training, Venue, Weekday } from '../types/crewcall'

let seed = 42
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!
const some = <T>(xs: readonly T[], p: number): T[] => xs.filter(() => rand() < p)

export const cityCenter: Record<City, { lat: number, lng: number }> = {
  Wien: { lat: 48.2082, lng: 16.3738 },
  Salzburg: { lat: 47.8095, lng: 13.055 },
  Linz: { lat: 48.3069, lng: 14.2858 },
  Graz: { lat: 47.0707, lng: 15.4395 },
}

export const clients: Client[] = [
  { id: 'c1', name: 'Grand Hotel Salzach', venueIds: ['v1', 'v4'] },
  { id: 'c2', name: 'Schlosssaal Leopold', venueIds: ['v2'] },
  { id: 'c3', name: 'Kongresszentrum Donau', venueIds: ['v3', 'v7'] },
  { id: 'c4', name: 'Murblick Catering', venueIds: ['v5', 'v8'] },
  { id: 'c5', name: 'Alpenhof Seminarhotel', venueIds: ['v6'] },
  { id: 'c6', name: 'Wiener Eventküche', venueIds: ['v4', 'v9'] },
  { id: 'c7', name: 'Festspiel Gastronomie', venueIds: ['v10', 'v2'] },
  { id: 'c8', name: 'Messe Linz Betriebs GmbH', venueIds: ['v7'] },
]

export const venues: Venue[] = [
  { id: 'v1', name: 'Grand Hotel Salzach', city: 'Salzburg', address: 'Salzachkai 12, 5020 Salzburg', lat: 47.803, lng: 13.048 },
  { id: 'v2', name: 'Schlosssaal Leopold', city: 'Salzburg', address: 'Leopoldsweg 3, 5020 Salzburg', lat: 47.79, lng: 13.03 },
  { id: 'v3', name: 'Kongresszentrum Donau', city: 'Linz', address: 'Donaulände 8, 4020 Linz', lat: 48.309, lng: 14.29 },
  { id: 'v4', name: 'Palais am Ring', city: 'Wien', address: 'Ringstraße 21, 1010 Wien', lat: 48.205, lng: 16.369 },
  { id: 'v5', name: 'Murblick Eventhalle', city: 'Graz', address: 'Lendkai 40, 8020 Graz', lat: 47.075, lng: 15.432 },
  { id: 'v6', name: 'Alpenhof Seminarhotel', city: 'Salzburg', address: 'Gaisbergstraße 5, 5026 Salzburg', lat: 47.806, lng: 13.08 },
  { id: 'v7', name: 'Stadthalle Linz', city: 'Linz', address: 'Messeweg 2, 4020 Linz', lat: 48.293, lng: 14.3 },
  { id: 'v8', name: 'Messehalle Graz Süd', city: 'Graz', address: 'Messeplatz 1, 8010 Graz', lat: 47.06, lng: 15.455 },
  { id: 'v9', name: 'Sommerpalais Hietzing', city: 'Wien', address: 'Parkallee 9, 1130 Wien', lat: 48.185, lng: 16.3 },
  { id: 'v10', name: 'Felsenkeller Altstadt', city: 'Salzburg', address: 'Felsengasse 4, 5020 Salzburg', lat: 47.799, lng: 13.042 },
]

// Fictional staff; contact details use reserved example numbers and domains.
export const team: TeamMember[] = [
  { id: 't1', name: 'Lisa Gruber', role: 'Disponentin', city: 'Salzburg', phone: '+43 662 123 401', email: 'lisa.gruber@gastro-exclusive.example' },
  { id: 't2', name: 'Daniel Hofbauer', role: 'Teamleitung Events', city: 'Salzburg', phone: '+43 662 123 402', email: 'daniel.hofbauer@gastro-exclusive.example' },
  { id: 't3', name: 'Sabine Krenn', role: 'Disponentin', city: 'Wien', phone: '+43 1 123 403', email: 'sabine.krenn@gastro-exclusive.example' },
  { id: 't4', name: 'Thomas Ebner', role: 'Teamleitung', city: 'Linz', phone: '+43 732 123 404', email: 'thomas.ebner@gastro-exclusive.example' },
  { id: 't5', name: 'Nora Fasching', role: 'Disponentin', city: 'Graz', phone: '+43 316 123 405', email: 'nora.fasching@gastro-exclusive.example' },
]

const firstNames = ['Lena', 'Jakob', 'Sophie', 'Lukas', 'Anna', 'Elias', 'Marie', 'David', 'Laura', 'Felix', 'Hannah', 'Tobias', 'Julia', 'Simon', 'Sarah', 'Paul', 'Lea', 'Maximilian', 'Katharina', 'Noah']
const lastNames = ['Gruber', 'Huber', 'Wagner', 'Pichler', 'Moser', 'Steiner', 'Mayer', 'Hofer', 'Leitner', 'Berger', 'Fuchs', 'Eder', 'Schmid', 'Winkler', 'Weber', 'Schwarz', 'Bauer', 'Lang', 'Aigner', 'Haas', 'Koller', 'Wimmer', 'Brunner', 'Lehner', 'Egger', 'Reiter', 'Baumgartner', 'Auer', 'Wallner', 'Holzer']
const cities: City[] = ['Salzburg', 'Salzburg', 'Salzburg', 'Wien', 'Wien', 'Linz', 'Graz'] // weighted: HQ is Salzburg
const roles: Role[] = ['service', 'bar', 'kueche', 'empfang', 'logistik']
const trainings: Training[] = ['hygiene', 'bar', 'wein']
const slots: DaySlot[] = ['vormittag', 'nachmittag', 'abend', 'nacht']

export const students: Student[] = Array.from({ length: 200 }, (_, i) => {
  const city = pick(cities)
  const c = cityCenter[city]
  const availability: Partial<Record<Weekday, DaySlot[]>> = {}
  for (let d = 0 as Weekday; d < 7; d++) {
    const daySlots = some(slots, d >= 4 ? 0.7 : 0.5) // more availability Fri–Sun
    if (daySlots.length) availability[d] = daySlots
  }
  const ownRoles = some(roles, 0.4)
  return {
    id: `s${i + 1}`,
    // Unique for up to 200 students: the last-name offset shifts each time the first names wrap around.
    firstName: firstNames[i % firstNames.length]!,
    lastName: lastNames[(i + Math.floor(i / firstNames.length)) % lastNames.length]!,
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

// Dates relative to today, so the demo is always "this week".
const today = new Date()
today.setHours(0, 0, 0, 0)
const at = (dayOffset: number, time: string) => {
  const d = new Date(today)
  d.setDate(d.getDate() + dayOffset)
  return `${d.toLocaleDateString('sv-SE')}T${time}` // sv-SE formats as YYYY-MM-DD
}

export const events: CrewEvent[] = [
  { id: 'e1', name: 'Galadinner Winterball', clientId: 'c1', venueId: 'v1', date: at(1, '').slice(0, 10), dresscode: 'Schwarze Stoffhose oder Rock, weißes Langarmhemd, schwarze Weste, geschlossene schwarze Schuhe.', meetingPoint: 'Personaleingang Ost (Salzachkai 14), 30 Minuten vor Schichtbeginn.', contact: { kind: 'client', text: 'Hr. Berger, Bankettleitung\n+43 662 123 490' } },
  { id: 'e2', name: 'Hochzeit Familie Lechner', clientId: 'c2', venueId: 'v2', date: at(2, '').slice(0, 10), dresscode: 'Komplett schwarz, geschlossene Schuhe.', meetingPoint: 'Hintereingang Schlosssaal, 30 Minuten vor Schichtbeginn.', contact: { kind: 'team', memberId: 't2' } },
  { id: 'e3', name: 'Fachkongress Logistik', clientId: 'c3', venueId: 'v3', date: at(3, '').slice(0, 10), dresscode: 'Business: dunkler Anzug oder Hosenanzug, Namensschild wird gestellt.', meetingPoint: 'Akkreditierung am Haupteingang, danach Briefing im Foyer.', contact: { kind: 'team', memberId: 't4' } },
  { id: 'e4', name: 'Firmenempfang Palais', clientId: 'c1', venueId: 'v4', date: at(5, '').slice(0, 10), dresscode: 'Komplett schwarz, Namensschild wird gestellt.', meetingPoint: 'Lieferanteneingang Seitengasse.', contact: { kind: 'client', text: 'Fr. Wolf, Event-Managerin\n+43 1 123 491' } },
  { id: 'e5', name: 'Firmenfeier Murblick', clientId: 'c4', venueId: 'v5', date: at(6, '').slice(0, 10), dresscode: 'Schwarze Hose, Poloshirt wird gestellt.', meetingPoint: 'Eventhalle Tor 2.', contact: { kind: 'team', memberId: 't5' } },
  { id: 'e6', name: 'Ballnacht Salzach', clientId: 'c1', venueId: 'v1', date: at(12, '').slice(0, 10), dresscode: 'Schwarze Stoffhose, weißes Hemd, Smoking-Weste wird gestellt.', meetingPoint: 'Personaleingang Ost (Salzachkai 14), 18:00 Briefing im Bankettsaal.', contact: { kind: 'team', memberId: 't1' } },
]

export const shifts: Shift[] = [
  { id: 'sh1', eventId: 'e1', role: 'service', start: at(1, '17:00'), end: at(1, '23:30'), places: 6, hourlyPay: 16, requiredTrainings: [] },
  { id: 'sh2', eventId: 'e1', role: 'kueche', start: at(1, '15:00'), end: at(1, '23:00'), places: 3, hourlyPay: 15, requiredTrainings: ['hygiene'] },
  { id: 'sh3', eventId: 'e2', role: 'service', start: at(2, '14:00'), end: at(2, '23:00'), places: 8, hourlyPay: 15, requiredTrainings: [] },
  { id: 'sh4', eventId: 'e2', role: 'bar', start: at(2, '19:00'), end: at(3, '02:00'), places: 2, hourlyPay: 18, requiredTrainings: [] },
  { id: 'sh5', eventId: 'e3', role: 'empfang', start: at(3, '07:30'), end: at(3, '16:00'), places: 4, hourlyPay: 14, requiredTrainings: [] },
  { id: 'sh6', eventId: 'e3', role: 'service', start: at(3, '11:00'), end: at(3, '15:00'), places: 4, hourlyPay: 15, requiredTrainings: [] },
  { id: 'sh7', eventId: 'e4', role: 'service', start: at(5, '18:30'), end: at(5, '23:30'), places: 5, hourlyPay: 16, requiredTrainings: [] },
  { id: 'sh8', eventId: 'e5', role: 'service', start: at(6, '17:00'), end: at(7, '00:00'), places: 6, hourlyPay: 15, requiredTrainings: [] },
  { id: 'sh9', eventId: 'e5', role: 'bar', start: at(6, '17:00'), end: at(7, '01:00'), places: 2, hourlyPay: 17, requiredTrainings: ['bar'] },
  { id: 'sh10', eventId: 'e6', role: 'service', start: at(12, '18:00'), end: at(13, '01:00'), places: 10, hourlyPay: 16, requiredTrainings: [] },
  { id: 'sh11', eventId: 'e6', role: 'bar', start: at(12, '18:00'), end: at(13, '02:00'), places: 3, hourlyPay: 18, requiredTrainings: [] },
]

// Demo state per shift: [accepted, still waiting, declined]. Invitees are the shift's own top suggestions,
// so every name in the live status actually fits the shift. If fewer people fit, the shift just fills less.
const plan: Record<string, [number, number, number]> = {
  sh1: [4, 3, 1], sh2: [1, 2, 0], sh3: [8, 0, 1], sh4: [1, 1, 1], sh5: [4, 0, 0], sh6: [4, 0, 0],
  sh7: [3, 2, 0], sh8: [6, 0, 0], sh9: [2, 0, 0], sh10: [2, 6, 0], sh11: [0, 0, 0],
}
const sentAt = new Date(Date.now() - 45 * 60_000).toISOString()
export const invitations: Invitation[] = []
for (const shift of shifts) {
  const event = events.find(e => e.id === shift.eventId)!
  const venue = venues.find(v => v.id === event.venueId)!
  const [a, w, d] = plan[shift.id]!
  const statuses = [...Array(a).fill('accepted'), ...Array(w).fill('invited'), ...Array(d).fill('declined')] as Invitation['status'][]
  suggestStaff(shift, venue, event.clientId, students, invitations, shifts)
    .slice(0, statuses.length)
    .forEach((sug, i) => invitations.push({ id: `i${invitations.length + 1}`, shiftId: shift.id, studentId: sug.student.id, status: statuses[i]!, sentAt }))
}

// A few open requests so the planner sees the approval flow straight away.
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
const lacking = (f: (s: Student) => boolean, skip = 0) => students.filter(f)[skip]!
export const requests: QualificationRequest[] = [
  { id: 'q1', studentId: lacking(s => !s.roles.includes('bar')).id, qualification: { kind: 'role', value: 'bar' }, note: 'Habe 2 Sommer an einer Strandbar gearbeitet.', status: 'open', createdAt: hoursAgo(5) },
  { id: 'q2', studentId: lacking(s => !s.trainings.includes('wein')).id, qualification: { kind: 'training', value: 'wein' }, note: 'WSET Level 1 abgeschlossen, Zertifikat bringe ich mit.', status: 'open', createdAt: hoursAgo(26) },
  { id: 'q3', studentId: lacking(s => !s.roles.includes('empfang'), 3).id, qualification: { kind: 'role', value: 'empfang' }, note: '', status: 'open', createdAt: hoursAgo(50) },
]
