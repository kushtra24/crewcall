// Load the data before the first page renders, so pages can keep looking things up synchronously.
export default defineNuxtPlugin(async () => {
  await loadCrew()
  startLive()
})
