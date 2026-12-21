<script setup lang="ts">
import { availabilityFor, weekOf } from '#shared/utils/match'
import type { DaySlot, WeekAvailability, Weekday } from '#shared/types/crewcall'

definePageMeta({ layout: 'student' })

const { me } = useMe()
const { invitations, shifts, event } = useCrew()
if (!me.value) navigateTo('/app/login', { replace: true })

const dayNames = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag']
const slots: { id: DaySlot, label: string, hint: string }[] = [
  { id: 'vormittag', label: 'Vormittag', hint: '6–12 Uhr' },
  { id: 'nachmittag', label: 'Nachmittag', hint: '12–17 Uhr' },
  { id: 'abend', label: 'Abend', hint: '17–22 Uhr' },
  { id: 'nacht', label: 'Nacht', hint: 'ab 22 Uhr' },
]
const MAX_WEEKS_AHEAD = 8

const addDays = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00`)
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('sv-SE')
}
function isoWeekNumber(iso: string) {
  const d = new Date(`${iso}T00:00Z`)
  d.setUTCDate(d.getUTCDate() + 4 - (d.getUTCDay() || 7)) // Thursday decides the year
  return Math.ceil(((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 1)) / 86_400_000 + 1) / 7)
}
const short = (iso: string) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}.`

const thisWeek = weekOf(new Date().toLocaleDateString('sv-SE'))
const offset = ref(0)
const monday = computed(() => addDays(thisWeek, offset.value * 7))
const dates = computed(() => dayNames.map((_, i) => addDays(monday.value, i)))
const range = computed(() => `${short(dates.value[0]!)} – ${short(dates.value[6]!)}${dates.value[6]!.slice(0, 4)}`)

const clone = (a: WeekAvailability): WeekAvailability => JSON.parse(JSON.stringify(a))
const draft = ref<WeekAvailability>({})
const dirty = ref(false)
const asStandard = ref(false)
const saved = ref<string>()
const isOwnWeek = computed(() => !!me.value?.availabilityByWeek?.[monday.value])

watch(monday, () => {
  if (!me.value) return
  draft.value = clone(availabilityFor(me.value, monday.value))
  dirty.value = false
  asStandard.value = false
}, { immediate: true })

function goWeek(step: number) {
  if (dirty.value && !window.confirm('Änderungen für diese Woche verwerfen?')) return
  saved.value = undefined
  offset.value += step
}

function toggle(day: Weekday, slot: DaySlot) {
  const list = draft.value[day] ?? []
  draft.value[day] = list.includes(slot) ? list.filter(x => x !== slot) : [...list, slot]
  dirty.value = true
  saved.value = undefined
}

function copyLastWeek() {
  draft.value = clone(availabilityFor(me.value!, addDays(monday.value, -7)))
  dirty.value = true
  saved.value = undefined
}

function save() {
  const s = me.value!
  const kw = `KW ${isoWeekNumber(monday.value)}`
  if (asStandard.value) {
    s.availability = clone(draft.value)
    const { [monday.value]: _, ...rest } = s.availabilityByWeek ?? {}
    s.availabilityByWeek = rest
    saved.value = `Als Standardwoche gespeichert (gilt ab ${kw} für alle Wochen ohne eigene Angabe)`
  }
  else {
    s.availabilityByWeek = { ...s.availabilityByWeek, [monday.value]: clone(draft.value) }
    saved.value = `Verfügbarkeit für ${kw} gespeichert`
  }
  dirty.value = false
  asStandard.value = false
}

// Confirmed shifts this week, so nobody marks themselves unavailable on a day they already work.
const booked = computed(() => {
  const byDate: Record<string, string[]> = {}
  for (const i of invitations.value.filter(i => i.studentId === me.value?.id && i.status === 'accepted')) {
    const sh = shifts.find(x => x.id === i.shiftId)!
    const date = sh.start.slice(0, 10)
    ;(byDate[date] ??= []).push(`${event(sh.eventId).name} · ${fmtTime(sh.start)}`)
  }
  return byDate
})

const card = 'rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest shadow-[0_2px_14px_rgba(15,23,42,0.04)]'
</script>

<template>
  <template v-if="me">
    <StudentHeader title="Meine Verfügbarkeit" />

    <main class="flex flex-1 flex-col gap-4 px-5">
      <div class="flex items-start gap-2.5 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest/90 px-4 py-3">
        <span class="material-symbols-outlined mt-0.5 shrink-0 text-[18px] text-light-primary" aria-hidden="true">info</span>
        <p class="text-pretty text-body-sm text-light-on-surface-variant">Du erhältst nur Einladungen für Tage und Zeiten, an denen du hier als verfügbar markiert bist.</p>
      </div>

      <section aria-label="Wochenauswahl" :class="card" class="flex items-center justify-between gap-2 p-3">
        <button type="button" aria-label="Vorherige Woche" :disabled="offset <= 0" class="inline-flex h-10 w-10 items-center justify-center rounded-full bg-light-surface-container-low hover:bg-light-surface-container disabled:opacity-30" @click="goWeek(-1)">
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_left</span>
        </button>
        <div class="flex flex-col items-center text-center">
          <span class="font-title text-title-md tabular-nums">KW {{ isoWeekNumber(monday) }}{{ offset === 0 ? ' · diese Woche' : '' }}</span>
          <span class="text-body-sm text-light-on-surface-variant tabular-nums">{{ range }}</span>
          <span class="font-label text-label-sm" :class="isOwnWeek ? 'text-light-primary' : 'text-light-on-surface-variant'">{{ isOwnWeek ? 'Eigene Angabe für diese Woche' : 'Standardwoche' }}</span>
        </div>
        <button type="button" aria-label="Nächste Woche" :disabled="offset >= MAX_WEEKS_AHEAD" class="inline-flex h-10 w-10 items-center justify-center rounded-full bg-light-surface-container-low hover:bg-light-surface-container disabled:opacity-30" @click="goWeek(1)">
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_right</span>
        </button>
      </section>

      <button type="button" class="inline-flex w-full items-center justify-center gap-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-4 py-2.5 font-label text-label-md shadow-sm hover:bg-light-surface-container-low" @click="copyLastWeek">
        <span class="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">content_copy</span>
        Wie letzte Woche übernehmen
      </button>

      <section aria-label="Wochentage" class="flex flex-col gap-3">
        <article v-for="(name, i) in dayNames" :key="name" :class="card" class="flex flex-col gap-3 p-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-baseline gap-2">
              <h2 class="font-title text-title-sm">{{ name }}</h2>
              <span class="font-mono text-label-md text-light-on-surface-variant tabular-nums">{{ short(dates[i]!) }}</span>
            </div>
            <span
              class="rounded-full px-2.5 py-0.5 font-label text-label-sm tabular-nums"
              :class="draft[i as Weekday]?.length ? 'bg-status-confirmed-bg text-on-status-confirmed-bg' : 'bg-status-pending-bg text-on-status-pending-bg'"
            >
              {{ draft[i as Weekday]?.length ? `${draft[i as Weekday]!.length} ausgewählt` : 'Nicht verfügbar' }}
            </span>
          </div>
          <div class="grid grid-cols-4 gap-1.5" role="group" :aria-label="`${name}: Tageszeiten`">
            <button
              v-for="sl in slots" :key="sl.id" type="button" :title="sl.hint"
              :aria-pressed="!!draft[i as Weekday]?.includes(sl.id)"
              class="flex flex-col items-center rounded-full border px-1 py-1.5 font-label text-label-sm transition-colors"
              :class="draft[i as Weekday]?.includes(sl.id) ? 'border-ink-navy bg-ink-navy text-on-ink-navy' : 'border-light-outline-variant/50 bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'"
              @click="toggle(i as Weekday, sl.id)"
            >
              {{ sl.label }}
            </button>
          </div>
          <p v-for="b in booked[dates[i]!]" :key="b" class="flex items-center gap-1.5 text-body-sm text-status-confirmed">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">event_available</span>Gebucht: {{ b }}
          </p>
        </article>
      </section>

      <div v-if="saved" role="status" class="flex items-center gap-2.5 rounded-md border border-status-confirmed/20 bg-status-confirmed-bg px-4 py-3 text-on-status-confirmed-bg">
        <span class="material-symbols-outlined shrink-0 text-[20px]" aria-hidden="true">check_circle</span>
        <p class="font-label text-label-md">{{ saved }}</p>
      </div>

      <div class="flex flex-col gap-3 pb-4 pt-1">
        <label class="flex items-center gap-2.5 text-body-md">
          <input v-model="asStandard" type="checkbox" class="h-4 w-4 accent-ink-navy">
          Als Standard für alle Wochen übernehmen
        </label>
        <button type="button" :disabled="!dirty && !asStandard" class="inline-flex w-full items-center justify-center gap-2 rounded-full bg-ink-navy px-5 py-3 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary active:scale-[0.98] disabled:opacity-40" @click="save">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">check</span>
          Verfügbarkeit speichern
        </button>
      </div>
    </main>
  </template>
</template>
