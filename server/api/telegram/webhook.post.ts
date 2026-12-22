// Production: Telegram posts every update here (set up with scripts/telegram-webhook.ts).
// The secret header proves the request comes from Telegram.
export default defineEventHandler(async (event) => {
  const secret = useRuntimeConfig().telegramWebhookSecret
  if (!secret || getHeader(event, 'x-telegram-bot-api-secret-token') !== secret) throw createError({ statusCode: 401 })
  await handleUpdate(await readBody(event))
  return { ok: true }
})
