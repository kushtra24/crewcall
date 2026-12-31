// Telegram messages are sent with event.waitUntil, after the response. Nitro's Netlify function
// drops waitUntil, so the function stopped before they went out. Waiting for them here (h3 awaits
// this hook) keeps the function alive; on a normal Node server the response is already sent by then.
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('afterResponse', async (event) => {
    await Promise.allSettled(event.context.nitro?._waitUntilPromises ?? [])
  })
})
