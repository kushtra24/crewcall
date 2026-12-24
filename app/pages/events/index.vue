<script setup lang="ts">
import type { City, CrewEvent } from '#shared/types/crewcall'

const route = useRoute()
const router = useRouter()
const { events, clients, eventSummary, venue, client } = useCrew()

const cities: City[] = ['Wien', 'Salzburg', 'Linz', 'Graz']
const q = ref('')
const city = ref<City | null>(null)
const status = ref<'alle' | 'offen' | 'voll'>('alle')

const rows = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return events
    .map(e => ({ e, x: eventSummary(e), v: venue(e.venueId), c: client(e.clientId) }))
    .filter(r => !city.value || r.v.city === city.value)
    .filter(r => status.value === 'alle' || (status.value === 'voll' ? r.x.full : !r.x.full && !r.x.cancelled))
    .filter(r => !needle || [r.e.name, r.c.name, r.v.name, r.v.city].some(t => t.toLowerCase().includes(needle)))
    .sort((a, b) => a.x.start.localeCompare(b.x.start))
})

const totals = computed(() => {
  const all = events.map(eventSummary)
  return { open: all.reduce((n, x) => n + Math.max(0, x.p - x.f), 0), openEvents: all.filter(x => !x.full && !x.cancelled).length }
})

const dayLabel = (date: string) => {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Math.round((new Date(`${date}T00:00`).getTime() - today.getTime()) / 86_400_000)
  const prefix = days === 0 ? 'Heute · ' : days === 1 ? 'Morgen · ' : days < 0 ? 'Vergangen · ' : ''
  return `${prefix}${new Date(`${date}T00:00`).toLocaleDateString('de-AT', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })}`
}

// Rows are sorted by date, so a group starts wherever the date changes.
const groups = computed(() => {
  const out: { date: string, rows: typeof rows.value }[] = []
  for (const r of rows.value) {
    if (out.at(-1)?.date !== r.e.date) out.push({ date: r.e.date, rows: [] })
    out.at(-1)!.rows.push(r)
  }
  return out
})

// "Event anlegen": the dialog is shared with editing on the event page.
const eventDialog = ref<{ open: (e?: CrewEvent, clientId?: string) => void }>()
const openDialog = () => eventDialog.value?.open()

onMounted(() => {
  if (route.query.neu) {
    // Coming from "Kunden hinzufügen": the new client is already picked.
    const kunde = typeof route.query.kunde === 'string' && clients.some(c => c.id === route.query.kunde) ? route.query.kunde : undefined
    eventDialog.value?.open(undefined, kunde)
    router.replace({ query: {} })
  }
})

const input = 'w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30'
const chip = (active: boolean) => active
  ? 'bg-ink-navy text-on-ink-navy border-ink-navy'
  : 'bg-light-surface-container-lowest text-light-on-surface-variant border-light-outline-variant/60 hover:text-light-on-surface'
</script>

<template>
  <main class="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-6 py-8 lg:px-8">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="font-headline text-display-lg-mobile md:text-display-lg">Events</h1>
        <p class="text-body-md text-light-on-surface-variant tabular-nums">
          {{ events.length }} Events · {{ totals.open }} offene Plätze in {{ totals.openEvents }} Events
        </p>
      </div>
      <button type="button" class="inline-flex items-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm transition-colors duration-150 ease-out hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2" @click="openDialog">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
        Event anlegen
      </button>
    </header>

    <section aria-label="Filter" class="flex flex-wrap items-center gap-3">
      <label class="relative min-w-64 flex-1 sm:max-w-sm">
        <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[20px] text-light-on-surface-variant" aria-hidden="true">search</span>
        <span class="sr-only">Suchen</span>
        <input v-model="q" type="search" placeholder="Event, Kunde oder Ort suchen" :class="input" class="rounded-full pl-10">
      </label>

      <div class="flex flex-wrap gap-1.5" role="group" aria-label="Stadt">
        <button type="button" :aria-pressed="!city" class="rounded-full border px-3.5 py-1.5 font-label text-label-md transition-colors" :class="chip(!city)" @click="city = null">Alle Städte</button>
        <button v-for="c in cities" :key="c" type="button" :aria-pressed="city === c" class="rounded-full border px-3.5 py-1.5 font-label text-label-md transition-colors" :class="chip(city === c)" @click="city = c">{{ c }}</button>
      </div>

      <div class="ml-auto flex rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest p-1" role="group" aria-label="Besetzung">
        <button
          v-for="s in [{ k: 'alle', l: 'Alle' }, { k: 'offen', l: 'Offen' }, { k: 'voll', l: 'Voll besetzt' }] as const" :key="s.k"
          type="button" :aria-pressed="status === s.k"
          class="rounded-full px-3.5 py-1.5 font-label text-label-md transition-colors"
          :class="status === s.k ? 'bg-ink-navy text-on-ink-navy' : 'text-light-on-surface-variant hover:text-light-on-surface'"
          @click="status = s.k"
        >
          {{ s.l }}
        </button>
      </div>
    </section>

    <article class="overflow-hidden rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
      <p v-if="!groups.length" class="px-6 py-12 text-center text-body-md text-light-on-surface-variant">Keine Events für diese Filter.</p>
      <section v-for="g in groups" :key="g.date" :aria-label="dayLabel(g.date)">
        <h2 class="border-y border-light-outline-variant/30 bg-light-surface-container-low/60 px-6 py-2 font-label text-label-md text-light-on-surface-variant first:border-t-0">
          {{ dayLabel(g.date) }}
        </h2>
        <ul class="divide-y divide-light-outline-variant/30">
          <li v-for="r in g.rows" :key="r.e.id">
            <EventRow :event="r.e" />
          </li>
        </ul>
      </section>
    </article>

    <EventDialog ref="eventDialog" />
  </main>
</template>
