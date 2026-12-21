import * as demo from '#shared/demo/data'
import type { Invitation, InvitationStatus, Shift } from '#shared/types/crewcall'

// ponytail: module-level state on demo data; becomes Supabase queries + realtime later, the pages keep this API.
const invitations = ref<Invitation[]>(demo.invitations)
const shifts = reactive<Shift[]>([...demo.shifts]) // reactive array: pages can keep using shifts.filter(...)

export function useCrew() {
  const count = (shiftId: string, status: InvitationStatus) =>
    invitations.value.filter(i => i.shiftId === shiftId && i.status === status).length

  return {
    ...demo,
    invitations,
    shifts,
    count,
    event: (id: string) => demo.events.find(e => e.id === id)!,
    venue: (id: string) => demo.venues.find(v => v.id === id)!,
    client: (id: string) => demo.clients.find(c => c.id === id)!,
  }
}
