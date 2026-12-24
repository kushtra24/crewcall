// TODO: ponytail: demo login = a flag in localStorage. Live: Supabase Auth session, checked here the same way.
export const PLANNER_KEY = 'crewcall-planner'

export default defineNuxtRouteMiddleware((to) => {
  // Links from Telegram open the student app as that person (?als=<id>).
  // ponytail: demo login; with real logins this becomes a signed one-time link.
  if (to.path.startsWith('/app') && typeof to.query.als === 'string') {
    useMe().meId.value = to.query.als
    const { als: _, ...query } = to.query
    return navigateTo({ path: to.path, query }, { replace: true })
  }
  if (to.path === '/login' || to.path.startsWith('/app')) return // student view has its own login
  if (!localStorage.getItem(PLANNER_KEY)) return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { weiter: to.fullPath } })
})
