// ponytail: demo login = a flag in localStorage. Live: Supabase Auth session, checked here the same way.
export const PLANNER_KEY = 'crewcall-planner'

export default defineNuxtRouteMiddleware((to) => {
  if (to.path === '/login' || to.path.startsWith('/app')) return // student view has its own login
  if (!localStorage.getItem(PLANNER_KEY)) return navigateTo({ path: '/login', query: to.fullPath === '/' ? {} : { weiter: to.fullPath } })
})
