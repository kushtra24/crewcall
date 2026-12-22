// Production: tell Telegram where to send updates.
//   node --env-file=.env scripts/telegram-webhook.ts https://crewcall.example.com
// Needs NUXT_TELEGRAM_BOT_TOKEN and NUXT_TELEGRAM_WEBHOOK_SECRET (any long random string, same on the server).
const base = process.argv[2]
const token = process.env.NUXT_TELEGRAM_BOT_TOKEN
const secret = process.env.NUXT_TELEGRAM_WEBHOOK_SECRET
if (!base?.startsWith('https://') || !token || !secret) throw new Error('Usage: node --env-file=.env scripts/telegram-webhook.ts https://<your-domain>  (token + secret in .env)')
const res = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ url: `${base}/api/telegram/webhook`, secret_token: secret, allowed_updates: ['message', 'callback_query'] }),
})
console.log(await res.json())
