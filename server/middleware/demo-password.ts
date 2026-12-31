// Public demo: one shared password for the whole app (HTTP Basic auth), set with NUXT_DEMO_PASSWORD.
// Off when empty (local development). Telegram's webhook has its own secret and must get through.
// ponytail: one password for everyone; replaced by real logins (see docs/ARCHITECTURE.md §11).
export default defineEventHandler((event) => {
  const password = useRuntimeConfig().demoPassword
  if (!password || event.path.startsWith('/api/telegram/webhook')) return
  const [scheme, encoded] = (getHeader(event, 'authorization') ?? '').split(' ')
  const given = scheme === 'Basic' && encoded ? new TextDecoder().decode(Uint8Array.from(atob(encoded), c => c.charCodeAt(0))).split(':').slice(1).join(':') : ''
  if (given === password) return
  setHeader(event, 'www-authenticate', 'Basic realm="Crewcall Demo", charset="UTF-8"')
  throw createError({ statusCode: 401, message: 'Passwort erforderlich' })
})
