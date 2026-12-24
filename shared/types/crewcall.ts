export type City = 'Wien' | 'Salzburg' | 'Linz' | 'Graz'
export type Role = 'service' | 'bar' | 'kueche' | 'empfang' | 'logistik'
export type Training = 'hygiene' | 'bar' | 'wein'
export type DaySlot = 'vormittag' | 'nachmittag' | 'abend' | 'nacht'
/** 0 = Montag … 6 = Sonntag */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6
export type WeekAvailability = Partial<Record<Weekday, DaySlot[]>>

export type ClientType = 'hotel' | 'catering' | 'location' | 'kongress' | 'firma' | 'privat'

/** Street with number, postcode and place, stored separately so lists can filter and sort by city. */
export interface PostalAddress {
  street: string
  zip: string
  city: string
}

export interface Client {
  id: string
  name: string
  venueIds: string[] // locations this client books us for
  // Filled when added in Crewcall; CRM import will map onto the same fields.
  type?: ClientType
  uid?: string // Austrian VAT id, ATU…
  address?: PostalAddress // Firmenadresse
  billingAddress?: PostalAddress // Rechnungsadresse, only set when it differs from the company address
  contact?: { name: string, role: string, phone: string, email: string }
  source?: 'manual' | 'crm'
}

/** Gastro Exclusive staff (planners, team leads). */
export interface TeamMember {
  id: string
  name: string
  role: string
  city: City
  phone: string
  email: string
}

/** Who students report to on site: someone from our team, or a person on the client's side. */
export type EventContact = { kind: 'team', memberId: string } | { kind: 'client', text: string }

export interface Venue {
  id: string
  name: string
  city: City
  address: string
  lat: number
  lng: number
}

export interface Student {
  id: string
  firstName: string
  lastName: string
  city: City
  lat: number
  lng: number
  roles: Role[]
  trainings: Training[]
  rating: number // 1–5
  reliability: number // 0–1, share of shifts worked as agreed
  hoursThisMonth: number
  telegramConnected: boolean
  telegramLinked?: boolean // a real Telegram chat is linked (seeded people only pretend to be connected)
  availability: WeekAvailability // standard week
  availabilityByWeek?: Record<string, WeekAvailability> // Monday 'YYYY-MM-DD' -> that week only, overrides the standard
  shiftsByClient: Record<string, number> // clientId -> shifts worked there
  blockedByClients: string[]
  /** Soft delete: no longer suggested, invitable or listed in the pool. */
  deactivatedAt?: string
  /** GDPR erasure done: personal data gone, only an anonymous stub for past head counts. */
  erasedAt?: string
}

export interface CrewEvent {
  id: string
  name: string
  clientId: string
  venueId: string
  date: string // YYYY-MM-DD
  dresscode: string
  meetingPoint: string // where and when to report
  contact: EventContact
  demo?: boolean // seeded test event: replies and check-ins are simulated
  cancelledAt?: string
  cancelReason?: string
}

export interface Shift {
  id: string
  eventId: string
  role: Role
  start: string // local time, YYYY-MM-DDTHH:mm
  end: string
  places: number
  hourlyPay: number
  requiredTrainings: Training[]
  cancelledAt?: string
  cancelReason?: string
}

/** A student asks to have a role or training added; a planner approves it before matching uses it. */
export type Qualification = { kind: 'role', value: Role } | { kind: 'training', value: Training }
export interface QualificationRequest {
  id: string
  studentId: string
  qualification: Qualification
  note: string
  status: 'open' | 'approved' | 'rejected'
  createdAt: string
  decidedAt?: string
}

// withdrawn = said yes, then cancelled (last minute); the place opens up again.
// cancelled = the agency cancelled the shift or event.
export type InvitationStatus = 'invited' | 'accepted' | 'declined' | 'full' | 'withdrawn' | 'cancelled'

/** Shift day: what a confirmed student reported (Telegram buttons) or what the planner set after a call. */
export type OnSiteStatus = 'unterwegs' | 'verspaetet' | 'angekommen' | 'arbeitet'

export interface Invitation {
  id: string
  shiftId: string
  studentId: string
  status: InvitationStatus
  sentAt: string
  respondedAt?: string
  onSite?: { status: OnSiteStatus, at: string, lateMinutes?: number }
  withdrawnReason?: string
}

export interface Suggestion {
  student: Student
  score: number // 0–100
  reasons: string[]
}
