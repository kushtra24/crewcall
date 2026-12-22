<script setup lang="ts">
import type { Role, Shift, Training } from '#shared/types/crewcall'
import type { Tone } from '~/components/StatusPill.vue'

const route = useRoute()
const { events, shifts, students, invitations, count, venue, client, createShift, busy } = useCrew()

const found = events.find(x => x.id === route.params.id)
if (!found) throw createError({ statusCode: 404, statusMessage: 'Event nicht gefunden', fatal: true })
const e = found
const v = venue(e.venueId)
const c = client(e.clientId)

const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
const filled = (s: Shift) => count(s.id, 'accepted')
const eventShifts = computed(() => shifts.filter(s => s.eventId === e.id).sort((a, b) => a.start.localeCompare(b.start)))
const total = computed(() => ({ f: sum(eventShifts.value, filled), p: sum(eventShifts.value, s => s.places) }))
const timeRange = computed(() => {
  const xs = eventShifts.value
  return xs.length ? `${fmtTime(xs[0]!.start)}–${fmtTime(xs.map(s => s.end).sort().at(-1)!)}` : ''
})

const cards = computed(() => eventShifts.value.map((s) => {
  const f = filled(s)
  const open = s.places - f
  const waiting = count(s.id, 'invited')
  const declined = count(s.id, 'declined')
  const pill: { tone: Tone, label: string }
    = open <= 0 ? { tone: 'confirmed', label: 'Voll besetzt' }
      : waiting ? { tone: 'invited', label: `${waiting} warten auf Antwort` }
        : { tone: 'cancelled', label: `${open} offen` }
  const note
    = open <= 0 ? { text: 'Vollständig besetzt', urgent: false }
      : declined && open > waiting ? { text: `${declined} ${declined === 1 ? 'Absage' : 'Absagen'} · Ersatz nötig`, urgent: true }
        : waiting ? { text: `${waiting} ${waiting === 1 ? 'Einladung' : 'Einladungen'} offen`, urgent: false }
          : { text: 'Noch niemand eingeladen', urgent: true }
  const crew = invitations.value
    .filter(i => i.shiftId === s.id && i.status === 'accepted')
    .map(i => students.find(st => st.id === i.studentId)!)
  return { s, f, open, pill, note, crew }
}))

// "Schicht hinzufügen" dialog (native <dialog>: Esc, focus trap and backdrop for free)
const dialog = ref<HTMLDialogElement>()
const blank = () => ({ role: 'service' as Role, start: '17:00', end: '23:30', places: 4, hourlyPay: 16, trainings: [] as Training[] })
const form = reactive(blank())

function openDialog() {
  Object.assign(form, blank())
  dialog.value?.showModal()
}

async function save() {
  const next = new Date(`${e.date}T00:00`)
  next.setDate(next.getDate() + 1)
  const endDate = form.end <= form.start ? next.toLocaleDateString('sv-SE') : e.date // ends after midnight
  await createShift({
    eventId: e.id,
    role: form.role,
    start: `${e.date}T${form.start}`,
    end: `${endDate}T${form.end}`,
    places: form.places,
    hourlyPay: form.hourlyPay,
    requiredTrainings: [...form.trainings],
  })
  dialog.value?.close()
}

const input = 'w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md tabular-nums focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30'
</script>

<template>
  <main class="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-6 py-8 lg:px-8">
    <header class="flex flex-col gap-5">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div class="flex flex-col gap-2">
          <NuxtLink to="/events" class="inline-flex w-fit items-center gap-1.5 font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
            Zurück zu Events
          </NuxtLink>
          <h1 class="text-balance font-headline text-display-lg-mobile md:text-display-lg">{{ e.name }}</h1>
          <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-body-md text-light-on-surface-variant">
            <span class="inline-flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">apartment</span>
              Kunde: <strong class="font-medium text-light-on-surface">{{ c.name }}</strong>
            </span>
            <span class="inline-flex items-center gap-1.5">
              <span class="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">location_on</span>
              {{ v.name }}, {{ v.address }}
            </span>
            <span class="inline-flex items-center gap-1.5 tabular-nums">
              <span class="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">calendar_today</span>
              {{ fmtWeekday(e.date) }}, {{ fmtDate(e.date) }} · {{ timeRange }}
            </span>
          </div>
        </div>

        <button type="button" class="inline-flex items-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm transition-colors duration-150 ease-out hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2" @click="openDialog">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
          Schicht hinzufügen
        </button>
      </div>

      <article class="grid grid-cols-1 gap-5 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 shadow-[0_2px_14px_rgba(15,23,42,0.04)] md:grid-cols-3">
        <div v-for="b in [{ icon: 'checkroom', title: 'Dresscode', text: e.dresscode }, { icon: 'pin_drop', title: 'Treffpunkt', text: e.meetingPoint }]" :key="b.title" class="flex items-start gap-3">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-light-surface-container-low text-light-primary">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{ b.icon }}</span>
          </span>
          <div>
            <h2 class="font-title text-title-sm">{{ b.title }}</h2>
            <p class="text-body-sm text-light-on-surface-variant">{{ b.text }}</p>
          </div>
        </div>
        <div class="flex flex-col gap-2">
          <h2 class="font-title text-title-sm">Ansprechperson vor Ort</h2>
          <EventContactCard :contact="e.contact" />
        </div>
      </article>
    </header>

    <section aria-label="Schichten dieses Events" class="flex flex-col gap-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="font-headline text-headline-md">Schichten ({{ cards.length }})</h2>
        <p class="text-body-sm text-light-on-surface-variant tabular-nums">Gesamt: {{ total.f }} / {{ total.p }} Plätze bestätigt</p>
      </div>

      <div v-if="!cards.length" class="flex flex-col items-center gap-3 rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest/60 px-6 py-12 text-center">
        <span class="material-symbols-outlined text-[32px] text-light-on-surface-variant" aria-hidden="true">event_available</span>
        <p class="text-body-md text-light-on-surface-variant">Noch keine Schichten. Lege fest, welche Rollen du für dieses Event brauchst.</p>
        <button type="button" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy hover:bg-light-primary" @click="openDialog">Erste Schicht hinzufügen</button>
      </div>
      <div v-else class="grid grid-cols-1 items-stretch gap-5 md:grid-cols-2">
        <article v-for="x in cards" :key="x.s.id" class="flex flex-col justify-between gap-5 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
          <header class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-light-on-primary-container text-light-primary-container">
                <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{ roleIcon[x.s.role] }}</span>
              </span>
              <div>
                <h3 class="font-title text-title-md">{{ roleLabel[x.s.role] }}</h3>
                <p class="text-body-sm text-light-on-surface-variant tabular-nums">{{ fmtTime(x.s.start) }}–{{ fmtTime(x.s.end) }} · {{ fmtEuro(x.s.hourlyPay) }} / Std.</p>
              </div>
            </div>
            <StatusPill :tone="x.pill.tone" :label="x.pill.label" />
          </header>

          <div class="flex flex-col gap-3">
            <FillBar :filled="x.f" :total="x.s.places" />
            <p class="text-body-sm text-light-on-surface-variant">
              {{ x.s.requiredTrainings.length ? `Anforderung: ${x.s.requiredTrainings.map(t => trainingLabel[t]).join(', ')}` : 'Keine Schulung erforderlich' }}
            </p>
            <div v-if="x.crew.length" class="flex items-center gap-2">
              <div class="flex -space-x-2">
                <span
                  v-for="st in x.crew.slice(0, 6)" :key="st.id" :title="`${st.firstName} ${st.lastName}`"
                  class="flex h-7 w-7 items-center justify-center rounded-full border-2 border-light-surface-container-lowest bg-status-confirmed-bg font-label text-[10px] text-on-status-confirmed-bg"
                >{{ st.firstName[0] }}{{ st.lastName[0] }}</span>
              </div>
              <span class="text-body-sm text-light-on-surface-variant">
                {{ x.crew.slice(0, 2).map(st => st.firstName).join(', ') }}{{ x.crew.length > 2 ? ` +${x.crew.length - 2}` : '' }} bestätigt
              </span>
            </div>
          </div>

          <footer class="flex items-center justify-between gap-3 border-t border-light-outline-variant/30 pt-3">
            <span class="text-body-sm tabular-nums" :class="x.note.urgent ? 'text-status-cancelled' : 'text-light-on-surface-variant'">{{ x.note.text }}</span>
            <NuxtLink
              :to="`/shifts/${x.s.id}`"
              class="inline-flex items-center whitespace-nowrap rounded-full px-4 py-2 font-label text-label-md transition-colors duration-150 ease-out"
              :class="x.open > 0 ? 'bg-ink-navy text-on-ink-navy hover:bg-light-primary' : 'border border-light-outline-variant/60 bg-light-surface-container-low hover:bg-light-surface-container'"
            >
              {{ x.open > 0 ? 'Personal vorschlagen' : 'Team ansehen' }}
            </NuxtLink>
          </footer>
        </article>
      </div>
    </section>

    <dialog
      ref="dialog" aria-labelledby="add-shift-title"
      class="m-auto w-full max-w-lg rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
      @click="ev => ev.target === dialog && dialog?.close()"
    >
      <form class="flex flex-col gap-5 p-6" @submit.prevent="save">
        <header class="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-shift-title" class="font-headline text-headline-md">Schicht hinzufügen</h2>
            <p class="text-body-sm text-light-on-surface-variant">{{ e.name }} · {{ fmtDate(e.date) }}</p>
          </div>
          <button type="button" aria-label="Dialog schließen" class="flex h-9 w-9 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface" @click="dialog?.close()">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Rolle</span>
          <select v-model="form.role" :class="input">
            <option v-for="(label, key) in roleLabel" :key="key" :value="key">{{ label }}</option>
          </select>
        </label>

        <div class="grid grid-cols-2 gap-4">
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Beginn</span>
            <input v-model="form.start" type="time" required :class="input">
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Ende</span>
            <input v-model="form.end" type="time" required :class="input">
          </label>
        </div>

        <div class="grid grid-cols-2 gap-4">
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Anzahl Personen</span>
            <input v-model.number="form.places" type="number" min="1" max="50" required :class="input">
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Stundenlohn (€)</span>
            <input v-model.number="form.hourlyPay" type="number" min="1" step="0.5" required :class="input">
          </label>
        </div>

        <fieldset class="flex flex-col gap-2.5">
          <legend class="mb-1 font-label text-label-md">Erforderliche Schulung</legend>
          <label v-for="(label, key) in trainingLabel" :key="key" class="inline-flex cursor-pointer items-center gap-2.5">
            <input v-model="form.trainings" type="checkbox" :value="key" class="h-4 w-4 accent-ink-navy">
            <span class="text-body-md">{{ label }}</span>
          </label>
        </fieldset>

        <p v-if="form.end <= form.start" class="text-body-sm text-light-on-surface-variant">Endet nach Mitternacht (am Folgetag).</p>

        <footer class="flex items-center justify-end gap-3 border-t border-light-outline-variant/30 pt-4">
          <button type="button" class="rounded-full border border-light-outline-variant px-5 py-2.5 font-label text-label-md hover:bg-light-surface-container-low" @click="dialog?.close()">Abbrechen</button>
          <button type="submit" :disabled="busy > 0" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-40">Schicht speichern</button>
        </footer>
      </form>
    </dialog>
  </main>
</template>
