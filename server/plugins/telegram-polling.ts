// Local development: no public URL for a webhook, so fetch updates from Telegram ourselves (long polling).
// Runs in development only, when a bot token is set but no webhook secret. Only one process may poll a bot at a time.
// Production uses the webhook (serverless hosts can't keep a polling loop running).
export default defineNitroPlugin((nitro) => {
  const { telegramBotToken, telegramWebhookSecret } = useRuntimeConfig()
  if (!import.meta.dev || !telegramBotToken || telegramWebhookSecret) return
  let running = true
  nitro.hooks.hook('close', () => { running = false })

  ;(async () => {
    await tg('deleteWebhook', {})
    console.info('[telegram] polling for updates')
    let offset = 0
    while (running) {
      const updates = await tg<{ update_id: number }[]>('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] })
      if (!updates) {
        await new Promise(r => setTimeout(r, 5000)) // network error or another poller (409): back off
        continue
      }
      for (const u of updates) {
        offset = u.update_id + 1
        await handleUpdate(u).catch(err => console.error('[telegram] update failed', err))
      }
    }
  })()
})
