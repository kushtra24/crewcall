<script setup lang="ts">
import type { Shift } from '#shared/types/crewcall'
import type { Tone } from '~/components/StatusPill.vue'
import { forecast } from '#shared/utils/forecast'

const { events, shifts, activeStudents: students, invitations, venues, count, venue, event, eventSummary } = useCrew()

const clientDialog = ref<{ open: () => void }>()

const now = new Date()
const within = (iso: string, days: number) => {
  const ms = new Date(iso).getTime() - now.getTime()
  return ms > 0 && ms <= days * 86_400_000
}
const sum = <T>(xs: T[], f: (x: T) => number) => xs.reduce((n, x) => n + f(x), 0)
const filled = (s: Shift) => count(s.id, 'accepted')
const byStart = (a: Shift, b: Shift) => a.start.localeCompare(b.start)

const hour = now.getHours()
const greeting = hour < 11 ? 'Guten Morgen' : hour < 18 ? 'Guten Tag' : 'Guten Abend'
const todayLabel = now.toLocaleDateString('de-AT', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })

const kpi = computed(() => {
  const week = shifts.filter(s => !s.cancelledAt && within(s.start, 7))
  const places = sum(week, s => s.places)
  const done = sum(week, filled)
  return {
    open: places - done,
    openEvents: new Set(week.filter(s => filled(s) < s.places).map(s => s.eventId)).size,
    rate: places ? Math.round((done / places) * 100) : 100,
    done,
    places,
    waiting: invitations.value.filter(i => i.status === 'invited').length,
    waitingShifts: new Set(invitations.value.filter(i => i.status === 'invited').map(i => i.shiftId)).size,
  }
})

// Prognose: days and cities in the next 14 days where too few people could still come (shared/utils/forecast.ts)
const outlook = computed(() => forecast(
  { events, shifts, students: students.value, invitations: invitations.value, venues },
  now.toLocaleString('sv-SE').replace(' ', 'T').slice(0, 16),
))
const shortages = computed(() => outlook.value.filter(f => f.level === 'engpass').length)

const upcoming = computed(() =>
  events
    .map(e => ({ e, start: eventSummary(e).start }))
    .filter(x => within(x.start, 14))
    .sort((a, b) => a.start.localeCompare(b.start))
    .map(x => x.e),
)

const attention = computed(() =>
  shifts
    .filter(s => !s.cancelledAt && within(s.start, 2) && filled(s) < s.places)
    .sort(byStart)
    .map((s) => {
      const waiting = count(s.id, 'invited')
      const declined = count(s.id, 'declined')
      const pill: { tone: Tone, label: string }
        = waiting ? { tone: 'invited', label: `${waiting} warten auf Antwort` }
          : declined ? { tone: 'cancelled', label: `${declined} ${declined === 1 ? 'Absage' : 'Absagen'}` }
            : { tone: 'pending', label: 'Niemand eingeladen' }
      const e = event(s.eventId)
      return { s, e, venue: venue(e.venueId), open: s.places - filled(s), pill }
    }),
)

const rangeEnd = new Date(now.getTime() + 14 * 86_400_000)
</script>

<template>
  <main class="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-6 py-8 lg:px-8">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <p class="text-body-md text-light-on-surface-variant tabular-nums">{{ todayLabel }} · Wien, Salzburg, Linz, Graz</p>
        <h1 class="text-balance font-headline text-display-lg-mobile md:text-display-lg">{{ greeting }}, Lisa</h1>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <button type="button" class="inline-flex items-center gap-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-5 py-2.5 font-label text-label-lg shadow-sm transition-colors hover:bg-light-surface-container-low" @click="clientDialog?.open()">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">domain_add</span>
          Kunden hinzufügen
        </button>
        <NuxtLink to="/events?neu=1" class="inline-flex items-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm transition-colors duration-150 ease-out hover:bg-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
          Event anlegen
        </NuxtLink>
      </div>
    </header>
    <ClientDialog ref="clientDialog" />

    <section aria-label="Kennzahlen" class="grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 xl:grid-cols-4">
      <article class="flex flex-col justify-between gap-4 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
        <header class="flex items-center justify-between gap-2">
          <h2 class="font-title text-title-sm text-light-on-surface-variant">Offene Plätze · 7 Tage</h2>
          <StatusPill :tone="kpi.open ? 'invited' : 'confirmed'" :label="kpi.open ? 'Offen' : 'Alles besetzt'" />
        </header>
        <div class="flex flex-col gap-1">
          <p class="font-headline text-display-lg tabular-nums">{{ kpi.open }}</p>
          <p class="text-body-sm text-light-on-surface-variant tabular-nums">in {{ kpi.openEvents }} {{ kpi.openEvents === 1 ? 'Event' : 'Events' }}</p>
        </div>
      </article>

      <article class="flex flex-col justify-between gap-4 rounded-lg bg-gradient-to-br from-light-primary to-light-primary-container p-6 text-light-on-primary shadow-[0_10px_28px_rgba(30,58,138,0.18)]">
        <h2 class="font-title text-title-sm">Besetzungsquote · 7 Tage</h2>
        <div class="flex flex-col gap-1">
          <div class="flex items-baseline gap-1">
            <span class="font-headline text-display-lg tabular-nums">{{ kpi.rate }}</span>
            <span class="font-headline text-headline-md text-light-on-primary-container">%</span>
          </div>
          <p class="text-body-sm text-light-on-primary-container tabular-nums">{{ kpi.done }} von {{ kpi.places }} Plätzen bestätigt</p>
        </div>
      </article>

      <article class="flex flex-col justify-between gap-4 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
        <header class="flex items-center justify-between gap-2">
          <h2 class="font-title text-title-sm text-light-on-surface-variant">Warten auf Antwort</h2>
          <span class="rounded-full bg-light-surface-container-low px-2.5 py-0.5 font-label text-label-sm text-light-on-surface-variant">Live</span>
        </header>
        <div class="flex flex-col gap-1">
          <p class="font-headline text-display-lg tabular-nums">{{ kpi.waiting }}</p>
          <p class="text-body-sm text-light-on-surface-variant tabular-nums">Einladungen in {{ kpi.waitingShifts }} Schichten</p>
        </div>
      </article>

      <article class="flex flex-col justify-between gap-3 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
        <header class="flex items-center justify-between gap-2">
          <h2 class="inline-flex items-center gap-1.5 font-title text-title-sm text-light-on-surface-variant">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>Prognose · 14 Tage
          </h2>
          <span class="rounded-full bg-status-invited-bg px-2 py-0.5 font-label text-label-sm text-on-status-invited-bg" title="Demo: Regeln auf den heutigen Daten, die KI-Prognose mit Erfahrungswerten ist eine Vorschau">Demo</span>
        </header>
        <div class="flex flex-col gap-1">
          <p class="font-headline text-display-lg tabular-nums" :class="shortages ? 'text-status-cancelled' : ''">{{ shortages }}</p>
          <p class="text-body-sm text-light-on-surface-variant">{{ shortages === 1 ? 'Tag mit Engpass' : 'Tage mit Engpass' }}{{ outlook.length > shortages ? `, ${outlook.length - shortages} knapp` : '' }}</p>
        </div>
        <ul v-if="outlook.length" class="flex flex-col gap-1 border-t border-light-outline-variant/30 pt-2.5 text-body-sm">
          <li v-for="f in outlook.slice(0, 2)" :key="f.date + f.city" class="flex items-start gap-1.5" :title="`${f.open} offene Plätze, ${f.available} passende Personen noch nicht gefragt`">
            <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full" :class="f.level === 'engpass' ? 'bg-status-cancelled' : 'bg-status-invited'" aria-hidden="true" />
            <span><span class="tabular-nums">{{ fmtWeekday(f.date) }} {{ fmtDate(f.date).slice(0, 6) }}</span> · {{ f.city }}: {{ f.open }} offen, {{ f.level === 'engpass' ? 'nur ' : '' }}{{ f.available }} verfügbar</span>
          </li>
        </ul>
        <p v-else class="border-t border-light-outline-variant/30 pt-2.5 text-body-sm text-light-on-surface-variant">Keine Engpässe in Sicht.</p>
      </article>
    </section>

    <section class="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
      <article class="overflow-hidden rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest shadow-[0_2px_14px_rgba(15,23,42,0.04)] xl:col-span-8">
        <header class="flex flex-wrap items-center justify-between gap-3 border-b border-light-outline-variant/30 px-6 py-5">
          <div>
            <h2 class="font-headline text-headline-md">Nächste Events</h2>
            <p class="text-body-sm text-light-on-surface-variant tabular-nums">{{ fmtDate(now.toISOString()) }} – {{ fmtDate(rangeEnd.toISOString()) }} · {{ upcoming.length }} Events</p>
          </div>
          <NuxtLink to="/events" class="font-label text-label-md text-light-primary hover:underline">Alle Events ansehen</NuxtLink>
        </header>

        <ul class="divide-y divide-light-outline-variant/30">
          <li v-for="e in upcoming" :key="e.id">
            <EventRow :event="e" />
          </li>
        </ul>
      </article>

      <aside aria-label="Braucht Aufmerksamkeit" class="xl:col-span-4">
        <article class="flex flex-col gap-5 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
          <header class="flex items-start justify-between gap-2">
            <div>
              <h2 class="font-headline text-headline-md">Braucht Aufmerksamkeit</h2>
              <p class="text-body-sm text-light-on-surface-variant">Nicht voll besetzt, Beginn in den nächsten 48 Stunden</p>
            </div>
            <span role="status" class="inline-flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-2 font-label text-label-sm tabular-nums" :class="attention.length ? 'bg-status-cancelled-bg text-on-status-cancelled-bg' : 'bg-status-confirmed-bg text-on-status-confirmed-bg'">
              {{ attention.length }}
            </span>
          </header>

          <p v-if="!attention.length" class="text-body-md text-light-on-surface-variant">Alles besetzt. Nichts zu tun.</p>
          <ul v-else class="flex flex-col gap-3.5">
            <li v-for="a in attention" :key="a.s.id" class="flex flex-col gap-3 rounded-md border border-light-outline-variant/40 bg-light-surface-container-low/60 p-4">
              <div class="flex items-start justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="font-title text-title-sm">{{ roleLabel[a.s.role] }} · {{ a.open }} {{ a.open === 1 ? 'Platz' : 'Plätze' }} offen</h3>
                  <p class="text-body-sm text-light-on-surface-variant">{{ a.e.name }} · {{ a.venue.city }}</p>
                </div>
                <StatusPill :tone="a.pill.tone" :label="a.pill.label" />
              </div>
              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="text-body-sm text-light-on-surface-variant tabular-nums">{{ fmtWeekday(a.s.start) }} {{ fmtTime(a.s.start) }} · in {{ hoursUntil(a.s.start) }} Std.</span>
                <NuxtLink :to="`/shifts/${a.s.id}`" class="inline-flex items-center whitespace-nowrap rounded-full bg-ink-navy px-3.5 py-1.5 font-label text-label-sm text-on-ink-navy transition-colors duration-150 ease-out hover:bg-light-primary">
                  Jetzt besetzen
                </NuxtLink>
              </div>
            </li>
          </ul>
        </article>
      </aside>
    </section>
  </main>
</template>
