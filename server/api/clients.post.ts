// New client with its locations.
// ponytail: three inserts, not one transaction; if a later one fails the client exists without (some) locations.
// TODO: Move into a database function if that ever bites. Coordinates are the city centre until addresses are geocoded.
import type { City } from '#shared/types/crewcall'
import { cityCenter } from '#shared/utils/match'

export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const venuesIn = Array.isArray(body?.venues) ? body.venues : []
  if (!venuesIn.length) throw createError({ statusCode: 400, message: 'Mindestens ein Einsatzort' })
  const name = str(body?.name, 'Firmenname', 200)
  const venueRows = venuesIn.map((v: any) => {
    const city = str(v?.city, 'Stadt') as City
    if (!cityCenter[city]) throw createError({ statusCode: 400, message: 'Stadt ist ungültig' })
    return { name: optStr(v?.name, 'Name des Einsatzorts', 200) ?? name, address: str(v?.address, 'Adresse', 300), city, ...cityCenter[city] }
  })
  const c = body?.contact ?? {}
  const postal = (a: any, what: string) => ({
    street: str(a?.street, `${what}: Straße`, 200),
    zip: /^[0-9]{4,5}$/.test(a?.zip ?? '') ? a.zip as string : (() => { throw createError({ statusCode: 400, message: `${what}: PLZ hat 4 oder 5 Ziffern` }) })(),
    city: str(a?.city, `${what}: Ort`, 100),
  })
  const address = postal(body?.address, 'Firmenadresse')
  const billing = body?.billingAddress ? postal(body.billingAddress, 'Rechnungsadresse') : undefined

  const [client] = await db('clients', {
    method: 'POST',
    body: {
      name,
      type: optStr(body?.type, 'Art'),
      uid: optStr(body?.uid, 'UID', 11),
      company_street: address.street,
      company_zip: address.zip,
      company_city: address.city,
      billing_same_as_company: !billing,
      billing_street: billing?.street ?? null,
      billing_zip: billing?.zip ?? null,
      billing_city: billing?.city ?? null,
      contact_name: optStr(c.name, 'Ansprechperson', 200),
      contact_role: optStr(c.role, 'Funktion', 200),
      contact_phone: optStr(c.phone, 'Telefon', 50),
      contact_email: optStr(c.email, 'E-Mail', 200),
      source: 'manual',
    },
  })
  const venues = await db('venues', { method: 'POST', body: venueRows })
  await db('client_venues', { method: 'POST', body: venues.map(v => ({ client_id: client!.id, venue_id: v.id })) })
  return { client: { ...toClient({ ...client, client_venues: venues.map(v => ({ venue_id: v.id })) }) }, venues }
})
