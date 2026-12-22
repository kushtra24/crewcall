// New person in the pool. They fill in availability and connect Telegram themselves.
import type { City } from '#shared/types/crewcall'
import { cityCenter } from '#shared/utils/match'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const city = str(body?.city, 'Stadt') as City
  if (!cityCenter[city]) throw createError({ statusCode: 400, statusMessage: 'Stadt ist ungültig' })
  const [row] = await db('students', {
    method: 'POST',
    body: {
      first_name: str(body?.firstName, 'Vorname', 100),
      last_name: str(body?.lastName, 'Nachname', 100),
      city,
      ...cityCenter[city], // ponytail: city centre until the home address is geocoded
      roles: list(body?.roles ?? [], 'Rollen'),
      trainings: list(body?.trainings ?? [], 'Schulungen'),
      rating: 0,
      reliability: 1,
    },
  })
  return toStudent({ ...row, student_client_shifts: [], client_blocks: [], student_week_availability: [] })
})
