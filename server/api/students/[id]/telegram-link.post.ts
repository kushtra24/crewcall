// Student taps "Telegram verbinden": one-time link to the bot. Pressing Start in Telegram links the chat.
export default defineEventHandler(async (event) => {
  const bot = useRuntimeConfig().public.telegramBot
  if (!telegramEnabled() || !bot) throw createError({ statusCode: 400, statusMessage: 'Telegram-Bot ist nicht eingerichtet (NUXT_TELEGRAM_BOT_TOKEN, NUXT_PUBLIC_TELEGRAM_BOT)' })
  return { url: `https://t.me/${bot}?start=${await createLinkToken(getRouterParam(event, 'id')!)}` }
})
