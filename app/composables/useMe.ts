// ponytail: demo "login" = pick a student, remembered in localStorage. Live: Telegram Login / magic link via Supabase Auth.
const KEY = 'crewcall-me'
const meId = ref<string | null>(import.meta.client ? localStorage.getItem(KEY) : null)
watch(meId, id => (id ? localStorage.setItem(KEY, id) : localStorage.removeItem(KEY)))

export function useMe() {
  const { students } = useCrew()
  const me = computed(() => students.find(s => s.id === meId.value))
  return { meId, me }
}
