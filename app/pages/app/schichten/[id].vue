<script setup lang="ts">
definePageMeta({ layout: 'student', hideNav: true })

const route = useRoute()
const { me } = useMe()
const { invitations, shifts, event, venue, filled, respond, withdraw, busy } = useCrew()
if (!me.value) navigateTo('/app/login', { replace: true })

const found = shifts.find(s => s.id === route.params.id)
if (!found) throw createError({ statusCode: 404, statusMessage: 'Schicht nicht gefunden', fatal: true })
const shift = found
const e = event(shift.eventId)
const v = venue(e.venueId)

// Students only see shifts they were invited to.
const inv = computed(() => invitations.value.find(i => i.shiftId === shift.id && i.studentId === me.value?.id))
// Answer, then scroll up so the result banner is in view.
async function answer(accept: boolean) {
  await respond(shift, me.value!.id, accept)
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
const free = computed(() => shift.places - filled(shift))

// Changed their mind: cancel a confirmed shift (the planner sees it at once and looks for a replacement).
const cancelling = ref(false)
const reason = ref('')
async function cancel() {
  await withdraw(inv.value!, reason.value.trim())
  cancelling.value = false
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
const hours = (new Date(shift.end).getTime() - new Date(shift.start).getTime()) / 3_600_000
const fmtH = hours.toLocaleString('de-AT', { maximumFractionDigits: 1 })
const weekday = new Date(shift.start).toLocaleDateString('de-AT', { weekday: 'long' })

const badge = computed(() => {
  switch (inv.value?.status) {
    case 'accepted': return { tone: 'confirmed', label: 'Bestätigt' } as const
    case 'declined': return { tone: 'pending', label: 'Abgelehnt' } as const
    case 'withdrawn': return { tone: 'cancelled', label: 'Abgesagt' } as const
    case 'full': return { tone: 'cancelled', label: 'Voll' } as const
    case 'cancelled': return { tone: 'pending', label: 'Abgesagt' } as const
    default: return { tone: 'invited', label: free.value === 1 ? 'noch 1 Platz frei' : `noch ${free.value} Plätze frei` } as const
  }
})
const banner = computed(() => {
  switch (inv.value?.status) {
    case 'accepted': return { icon: 'check_circle', text: 'Du bist dabei. Die Bestätigung kommt auch per Telegram.', cls: 'bg-status-confirmed-bg text-on-status-confirmed-bg border-status-confirmed/20' }
    case 'withdrawn': return { icon: 'event_busy', text: 'Du hast diese Schicht abgesagt. Die Disposition sucht Ersatz.', cls: 'bg-status-cancelled-bg text-on-status-cancelled-bg border-status-cancelled/20' }
    case 'declined': return { icon: 'info', text: 'Du hast diese Schicht abgelehnt.', cls: 'bg-status-pending-bg text-on-status-pending-bg border-status-pending/20' }
    case 'cancelled': return { icon: 'event_busy', text: `Gastro Exclusive hat diese Schicht abgesagt${shift.cancelReason ? `: ${shift.cancelReason}` : ''}. Du musst nichts tun.`, cls: 'bg-status-pending-bg text-on-status-pending-bg border-status-pending/20' }
    case 'full': return { icon: 'event_busy', text: 'Diese Schicht ist leider bereits voll.', cls: 'bg-status-cancelled-bg text-on-status-cancelled-bg border-status-cancelled/20' }
    default: return undefined
  }
})

const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${v.lng - 0.008},${v.lat - 0.004},${v.lng + 0.008},${v.lat + 0.004}&layer=mapnik&marker=${v.lat},${v.lng}`
const routeUrl = `https://www.openstreetmap.org/directions?to=${v.lat},${v.lng}`

// Calendar file for confirmed shifts; floating local times are fine for one-off events.
const icsTime = (iso: string) => `${iso.replace(/[-:]/g, '')}00`
const ics = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Crewcall//DE', 'BEGIN:VEVENT',
  `UID:${shift.id}@crewcall`, `DTSTART:${icsTime(shift.start)}`, `DTEND:${icsTime(shift.end)}`,
  `SUMMARY:${e.name} (${roleLabel[shift.role]})`, `LOCATION:${v.name}, ${v.address}`,
  `DESCRIPTION:Treffpunkt: ${e.meetingPoint}\\nDresscode: ${e.dresscode}`,
  'END:VEVENT', 'END:VCALENDAR',
].join('\r\n')
const icsHref = `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`


const card = 'flex flex-col rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 shadow-[0_2px_14px_rgba(15,23,42,0.04)]'
const tile = 'flex flex-col gap-0.5 rounded-md bg-light-surface-container-low p-3'
</script>

<template>
  <template v-if="me">
    <header class="px-5 pb-3 pt-5">
      <NuxtLink to="/app" class="inline-flex items-center gap-1.5 rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest px-3.5 py-1.5 font-label text-label-md shadow-sm hover:bg-light-surface-container-low">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>Schichten
      </NuxtLink>
    </header>

    <main v-if="!inv" class="px-5">
      <p class="rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 text-body-md text-light-on-surface-variant">Zu dieser Schicht hast du keine Einladung.</p>
    </main>

    <main v-else class="flex flex-1 flex-col gap-5 px-5">
      <div v-if="banner" role="status" class="flex items-center gap-2.5 rounded-md border px-4 py-3" :class="banner.cls">
        <span class="material-symbols-outlined shrink-0 text-[20px]" aria-hidden="true">{{ banner.icon }}</span>
        <p class="font-label text-label-md">{{ banner.text }}</p>
      </div>

      <section aria-labelledby="event-title" :class="card" class="gap-4">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-1.5 rounded-full bg-light-secondary-container px-3 py-1 font-label text-label-sm text-light-on-secondary-container">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">{{ roleIcon[shift.role] }}</span>{{ roleLabel[shift.role] }}
          </span>
          <StatusPill :tone="badge.tone" :label="badge.label" />
        </div>
        <div class="flex flex-col gap-1">
          <h1 id="event-title" class="text-balance font-headline text-[26px] leading-8">{{ e.name }}</h1>
          <p class="flex items-center gap-1.5 text-body-md text-light-on-surface-variant">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">location_on</span>{{ v.name }} · {{ v.city }}
          </p>
        </div>
        <div class="grid grid-cols-2 gap-2.5">
          <div :class="tile">
            <span class="font-label text-label-sm text-light-on-surface-variant">Datum</span>
            <span class="font-title text-title-sm tabular-nums">{{ fmtDate(shift.start) }}</span>
            <span class="text-body-sm text-light-on-surface-variant">{{ weekday }}</span>
          </div>
          <div :class="tile">
            <span class="font-label text-label-sm text-light-on-surface-variant">Uhrzeit</span>
            <span class="pt-0.5 font-mono text-label-md tabular-nums">{{ fmtTime(shift.start) }}–{{ fmtTime(shift.end) }}</span>
            <span class="text-body-sm text-light-on-surface-variant tabular-nums">{{ fmtH }} Stunden</span>
          </div>
          <div :class="tile">
            <span class="font-label text-label-sm text-light-on-surface-variant">Stundenlohn</span>
            <span class="font-title text-title-sm tabular-nums">{{ fmtEuro(shift.hourlyPay) }} / Std.</span>
            <span class="text-body-sm text-light-on-surface-variant">brutto</span>
          </div>
          <div class="flex flex-col gap-0.5 rounded-md bg-light-primary-container p-3 text-light-on-primary">
            <span class="font-label text-label-sm text-light-on-primary-container">Geschätzt gesamt</span>
            <span class="font-title text-title-md tabular-nums">{{ fmtEuro(hours * shift.hourlyPay) }}</span>
            <span class="text-body-sm text-light-on-primary-container tabular-nums">für {{ fmtH }} Std.</span>
          </div>
        </div>
        <p v-if="shift.requiredTrainings.length" class="text-body-sm text-light-on-surface-variant">
          Voraussetzung: {{ shift.requiredTrainings.map(t => trainingLabel[t]).join(', ') }}
        </p>
      </section>

      <section aria-labelledby="h-meet" :class="card" class="gap-3">
        <h2 id="h-meet" class="flex items-center gap-2 font-title text-title-md">
          <span class="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">pin_drop</span>Treffpunkt
        </h2>
        <div class="flex flex-col gap-1">
          <p class="text-body-md">{{ e.meetingPoint }}</p>
          <p class="text-body-sm text-light-on-surface-variant">{{ v.address }}</p>
        </div>
        <div class="overflow-hidden rounded-md border border-light-outline-variant/40">
          <iframe :src="mapSrc" :title="`Karte: ${v.name}`" loading="lazy" class="block h-32 w-full border-0" />
        </div>
        <a :href="routeUrl" target="_blank" rel="noopener" class="inline-flex items-center gap-1.5 self-start font-label text-label-md text-light-primary hover:underline">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">directions</span>Route planen
        </a>
      </section>

      <section aria-labelledby="h-dress" :class="card" class="gap-2.5">
        <h2 id="h-dress" class="flex items-center gap-2 font-title text-title-md">
          <span class="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">checkroom</span>Dresscode
        </h2>
        <p class="text-pretty text-body-md text-light-on-surface-variant">{{ e.dresscode }}</p>
      </section>

      <section aria-labelledby="h-contact" :class="card" class="gap-3">
        <h2 id="h-contact" class="flex items-center gap-2 font-title text-title-md">
          <span class="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">support_agent</span>Ansprechperson
        </h2>
        <EventContactCard :contact="e.contact" />
        <template v-if="inv.status === 'accepted'">
          <p class="text-body-sm text-light-on-surface-variant">Du kannst doch nicht? Sag so früh wie möglich ab, damit wir Ersatz finden.</p>
          <button v-if="!cancelling" type="button" class="self-start font-label text-label-md text-status-cancelled underline" @click="cancelling = true">Schicht absagen</button>
          <form v-else class="flex flex-col gap-2" @submit.prevent="cancel">
            <label class="flex flex-col gap-1.5">
              <span class="font-label text-label-md">Warum kannst du nicht?</span>
              <input v-model="reason" required maxlength="300" placeholder="z. B. krank, Prüfung verschoben" class="rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary/30">
            </label>
            <div class="flex gap-2">
              <button type="button" class="flex-1 rounded-full border border-light-outline-variant px-4 py-2 font-label text-label-md" @click="cancelling = false">Doch nicht</button>
              <button type="submit" :disabled="busy > 0" class="flex-1 rounded-full bg-status-cancelled px-4 py-2 font-label text-label-md text-white disabled:opacity-40">Verbindlich absagen</button>
            </div>
          </form>
        </template>
      </section>
    </main>

    <!-- Action bar: answer while invited, calendar and route once confirmed. -->
    <footer v-if="inv?.status === 'invited' || inv?.status === 'accepted' || (inv?.status === 'declined' && free > 0)" class="fixed inset-x-0 bottom-0 z-30 border-t border-light-outline-variant/40 bg-light-surface-container-lowest px-5 py-3.5 shadow-[0_-4px_20px_rgba(15,23,42,0.05)]">
      <div class="mx-auto grid max-w-md grid-cols-2 gap-3">
        <button v-if="inv.status === 'declined'" type="button" class="col-span-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary" @click="answer(true)">
          Doch annehmen · {{ free === 1 ? 'noch 1 Platz frei' : `noch ${free} Plätze frei` }}
        </button>
        <template v-else-if="inv.status === 'invited'">
          <button type="button" class="rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-5 py-2.5 font-label text-label-lg shadow-sm hover:bg-light-surface-container-low" @click="answer(false)">Ablehnen</button>
          <button type="button" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary active:scale-[0.98]" @click="answer(true)">Annehmen</button>
        </template>
        <template v-else>
          <a :href="icsHref" :download="`${e.name}.ics`" class="inline-flex items-center justify-center gap-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-4 py-2.5 font-label text-label-lg shadow-sm hover:bg-light-surface-container-low">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">calendar_add_on</span>Kalender
          </a>
          <a :href="routeUrl" target="_blank" rel="noopener" class="inline-flex items-center justify-center gap-1.5 rounded-full bg-ink-navy px-4 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">directions</span>Route
          </a>
        </template>
      </div>
    </footer>
  </template>
</template>
