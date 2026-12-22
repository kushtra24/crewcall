<script setup lang="ts">
import type { City } from '#shared/types/crewcall'

const route = useRoute()
const router = useRouter()
const { events, clients, team, eventSummary, venue, client, createEvent, busy } = useCrew()

const cities: City[] = ['Wien', 'Salzburg', 'Linz', 'Graz']
const q = ref('')
const city = ref<City | null>(null)
const status = ref<'alle' | 'offen' | 'voll'>('alle')

const rows = computed(() => {
  const needle = q.value.trim().toLowerCase()
  return events
    .map(e => ({ e, x: eventSummary(e), v: venue(e.venueId), c: client(e.clientId) }))
    .filter(r => !city.value || r.v.city === city.value)
    .filter(r => status.value === 'alle' || (status.value === 'voll') === r.x.full)
    .filter(r => !needle || [r.e.name, r.c.name, r.v.name, r.v.city].some(t => t.toLowerCase().includes(needle)))
    .sort((a, b) => a.x.start.localeCompare(b.x.start))
})

const totals = computed(() => {
  const all = events.map(eventSummary)
  return { open: all.reduce((n, x) => n + Math.max(0, x.p - x.f), 0), openEvents: all.filter(x => !x.full).length }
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

// "Event anlegen" dialog; after saving, go straight to the event to add its shifts.
const dialog = ref<HTMLDialogElement>()
const todayIso = new Date().toLocaleDateString('sv-SE')
const CLIENT_CONTACT = 'kunde'
const ME = 't1' // ponytail: the logged-in planner; comes from auth later
const blank = () => ({ name: '', clientId: '', venueId: '', date: todayIso, dresscode: '', meetingPoint: '', contactId: ME, contactText: '' })
const form = reactive(blank())

// ponytail: clients and team come from demo data via useCrew; becomes a Supabase query, the picker stays the same.
const clientOptions = computed(() => clients.map(c => ({ id: c.id, label: c.name, sub: [...new Set(c.venueIds.map(id => venue(id).city))].join(', ') })))
const clientVenues = computed(() => form.clientId ? client(form.clientId).venueIds.map(venue) : [])
// New client → its locations; with only one, pick it.
watch(() => form.clientId, () => (form.venueId = clientVenues.value.length === 1 ? clientVenues.value[0]!.id : ''))
// "Vom Kunden": start from the contact stored on the client, if any.
watch(() => form.contactId, (id) => {
  const c = form.clientId ? client(form.clientId).contact : undefined
  if (id === CLIENT_CONTACT && !form.contactText && c) form.contactText = [`${c.name}${c.role ? `, ${c.role}` : ''}`, c.phone, c.email].filter(Boolean).join('\n')
})

function openDialog() {
  Object.assign(form, blank())
  dialog.value?.showModal()
}

async function save() {
  const { contactId, contactText, ...rest } = form
  const e = await createEvent({
    ...rest,
    name: form.name.trim(),
    contact: contactId === CLIENT_CONTACT ? { kind: 'client', text: contactText.trim() } : { kind: 'team', memberId: contactId },
  })
  dialog.value?.close()
  navigateTo(`/events/${e.id}`)
}

onMounted(() => {
  if (route.query.neu) {
    openDialog()
    // Coming from "Kunden hinzufügen": the new client is already picked.
    if (typeof route.query.kunde === 'string' && clients.some(c => c.id === route.query.kunde)) form.clientId = route.query.kunde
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

    <dialog
      ref="dialog" aria-labelledby="add-event-title"
      class="m-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
      @click="ev => ev.target === dialog && dialog?.close()"
    >
      <form class="flex flex-col gap-4 p-6" @submit.prevent="save">
        <header class="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-event-title" class="font-headline text-headline-md">Event anlegen</h2>
            <p class="text-body-sm text-light-on-surface-variant">Schichten fügst du im nächsten Schritt hinzu.</p>
          </div>
          <button type="button" aria-label="Dialog schließen" class="flex h-9 w-9 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface" @click="dialog?.close()">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Name des Events</span>
          <input v-model="form.name" required placeholder="z. B. Sommerfest Firma Huber" :class="input">
        </label>

        <div class="grid grid-cols-[1fr_auto] gap-4">
          <SearchSelect v-model="form.clientId" label="Kunde" :options="clientOptions" placeholder="Kunde suchen" required invalid-text="Bitte einen Kunden aus der Liste wählen" />
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Datum</span>
            <input v-model="form.date" type="date" :min="todayIso" required :class="input" class="tabular-nums">
          </label>
        </div>

        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Location</span>
          <select v-model="form.venueId" required :disabled="!form.clientId" :class="input" class="disabled:opacity-50">
            <option value="" disabled>{{ form.clientId ? 'Location wählen' : 'Erst Kunde wählen' }}</option>
            <option v-for="v in clientVenues" :key="v.id" :value="v.id">{{ v.name }} · {{ v.address }}</option>
          </select>
        </label>

        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Dresscode</span>
          <input v-model="form.dresscode" required placeholder="z. B. Komplett schwarz, geschlossene Schuhe" :class="input">
        </label>

        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Treffpunkt</span>
          <textarea v-model="form.meetingPoint" required rows="2" placeholder="z. B. Personaleingang Ost, 30 Min. vor Schichtbeginn" :class="input" />
        </label>

        <div class="flex flex-col gap-2">
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Ansprechperson vor Ort</span>
            <select v-model="form.contactId" :class="input">
              <option :value="CLIENT_CONTACT">Vom Kunden</option>
              <optgroup label="Team Gastro Exclusive">
                <option v-for="t in team" :key="t.id" :value="t.id">{{ t.name }} · {{ t.role }}, {{ t.city }}</option>
              </optgroup>
            </select>
          </label>
          <textarea
            v-if="form.contactId === CLIENT_CONTACT" v-model="form.contactText" required rows="2" aria-label="Ansprechperson beim Kunden"
            placeholder="Name, Funktion und Telefon, z. B. Fr. Wolf, Event-Managerin, +43 660 …" :class="input"
          />
          <div v-else class="rounded-md border border-light-outline-variant/40 bg-light-surface-container-low/50 p-3">
            <EventContactCard :contact="{ kind: 'team', memberId: form.contactId }" />
          </div>
        </div>

        <footer class="flex items-center justify-end gap-3 border-t border-light-outline-variant/30 pt-4">
          <button type="button" class="rounded-full border border-light-outline-variant px-5 py-2.5 font-label text-label-md hover:bg-light-surface-container-low" @click="dialog?.close()">Abbrechen</button>
          <button type="submit" :disabled="busy > 0" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-40">Weiter zu Schichten</button>
        </footer>
      </form>
    </dialog>
  </main>
</template>
