<script setup lang="ts">
import { MAX_KM, busyStudents, fitProblems, suggestStaff } from '#shared/utils/match'
import type { InvitationStatus } from '#shared/types/crewcall'
import type { Tone } from '~/components/StatusPill.vue'
import { fmtAgo } from '~/utils/format'

const route = useRoute()
const { shifts, students, activeStudents, invitations, event, venue, client, filled, invite } = useCrew()

const found = shifts.find(s => s.id === route.params.id)
if (!found) throw createError({ statusCode: 404, statusMessage: 'Schicht nicht gefunden', fatal: true })
const shift = found
const e = event(shift.eventId)
const v = venue(e.venueId)
const c = client(e.clientId)

const done = computed(() => filled(shift))
const open = computed(() => Math.max(0, shift.places - done.value))
const isFull = computed(() => open.value === 0)
const headerTone = computed<Tone>(() => (isFull.value ? 'confirmed' : done.value / shift.places < 0.5 ? 'cancelled' : 'invited'))

// Everyone already asked for this shift is in the live column, not in the lists.
const asked = computed(() => new Set(invitations.value.filter(i => i.shiftId === shift.id).map(i => i.studentId)))
const suggestions = computed(() =>
  suggestStaff(shift, v, e.clientId, activeStudents.value, invitations.value, shifts).filter(sug => !asked.value.has(sug.student.id)),
)

// Default: invite about twice as many as places are open (not everyone answers), Telegram users first.
const selected = ref<string[]>([])
const preselect = () => {
  selected.value = suggestions.value.filter(sug => sug.student.telegramConnected).slice(0, open.value * 2).map(sug => sug.student.id)
}
preselect()

const mode = ref<'smart' | 'manual' | 'team'>(isFull.value ? 'team' : 'smart')
const teamOpenId = ref<string>()
const teamCount = computed(() => invitations.value.filter(i => i.shiftId === shift.id && i.status === 'accepted').length)
// Click a confirmed name in the live column → its details in the team tab.
function showInTeam(id: string) {
  mode.value = 'team'
  teamOpenId.value = id
}
function findReplacement() {
  mode.value = 'smart'
  preselect()
}

// "Warum?" panel per row, built only when opened.
const busy = computed(() => busyStudents(shift, invitations.value, shifts))
const explained = ref<string>()
const toggleWhy = (id: string) => (explained.value = explained.value === id ? undefined : id)
const q = ref('')
const PAGE_SIZE = 10
const page = ref(1)
watch(q, () => (page.value = 1))

// Manual tab: the whole pool, searchable by name, city and role. People already asked for this
// shift stay findable but show their status instead of a checkbox, and sort to the end.
const statusOf = computed(() => new Map(invitations.value.filter(i => i.shiftId === shift.id).map(i => [i.studentId, i.status])))
const manualAll = computed(() => {
  const terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return activeStudents.value
    .filter((s) => {
      const text = `${s.firstName} ${s.lastName} ${s.city} ${s.roles.map(r => roleLabel[r]).join(' ')}`.toLowerCase()
      return terms.every(t => text.includes(t))
    })
    .map(s => ({ s, status: statusOf.value.get(s.id), problems: fitProblems(shift, v, e.clientId, s, busy.value) }))
    .sort((a, b) =>
      Number(!!a.status) - Number(!!b.status)
      || a.problems.length - b.problems.length
      || a.s.lastName.localeCompare(b.s.lastName))
})
const pages = computed(() => Math.max(1, Math.ceil(manualAll.value.length / PAGE_SIZE)))
const manual = computed(() => {
  const start = (Math.min(page.value, pages.value) - 1) * PAGE_SIZE
  return manualAll.value.slice(start, start + PAGE_SIZE)
})

async function send() {
  await invite(shift, selected.value)
  selected.value = []
}

// Live column; "vor 3 Min." labels tick every 15 s.
const now = ref(Date.now())
const timer = setInterval(() => (now.value = Date.now()), 15_000)
onBeforeUnmount(() => clearInterval(timer))

const groups: { status: InvitationStatus, label: string, tone: Tone }[] = [
  { status: 'accepted', label: 'Bestätigt', tone: 'confirmed' },
  { status: 'invited', label: 'Eingeladen', tone: 'invited' },
  { status: 'declined', label: 'Abgelehnt', tone: 'cancelled' },
  { status: 'withdrawn', label: 'Abgesagt nach Zusage', tone: 'cancelled' },
  { status: 'cancelled', label: 'Schicht abgesagt', tone: 'pending' },
  { status: 'full', label: 'Zu spät (voll)', tone: 'pending' },
]
const live = computed(() => groups.map(g => ({
  ...g,
  items: invitations.value
    .filter(i => i.shiftId === shift.id && i.status === g.status)
    .map(i => ({ i, s: students.find(st => st.id === i.studentId)! }))
    .sort((a, b) => (b.i.respondedAt ?? b.i.sentAt).localeCompare(a.i.respondedAt ?? a.i.sentAt)),
})))

const initials = (s: { firstName: string, lastName: string }) => `${s.firstName[0]}${s.lastName[0]}`
const mapSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${v.lng - 0.012},${v.lat - 0.006},${v.lng + 0.012},${v.lat + 0.006}&layer=mapnik&marker=${v.lat},${v.lng}`
const card = 'rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest shadow-[0_2px_14px_rgba(15,23,42,0.04)]'
const chipGrey = 'rounded-full bg-light-surface-container-low px-2.5 py-0.5 font-label text-label-sm text-light-on-surface-variant'
</script>

<template>
  <main class="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-6 py-8 lg:px-8">
    <header class="flex flex-wrap items-center justify-between gap-4">
      <div class="flex items-center gap-4">
        <NuxtLink :to="`/events/${e.id}`" class="inline-flex items-center gap-1.5 rounded-full bg-light-surface-container-low px-3.5 py-2 font-label text-label-md text-light-on-surface-variant transition-colors hover:bg-light-surface-container hover:text-light-on-surface">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_back</span>
          Zurück zum Event
        </NuxtLink>
        <div>
          <p class="text-body-sm text-light-on-surface-variant">{{ e.name }} · {{ c.name }}</p>
          <h1 class="font-headline text-headline-md">{{ isFull ? 'Team' : 'Personal vorschlagen' }} · {{ roleLabel[shift.role] }}</h1>
        </div>
      </div>
      <StatusPill :tone="headerTone" :label="`${done} / ${shift.places} Plätze besetzt`" />
    </header>

    <div class="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <!-- Left: shift summary -->
      <aside aria-label="Schichtübersicht" class="flex flex-col gap-5 p-5 lg:col-span-3" :class="card">
        <div>
          <span class="mb-2 inline-flex items-center gap-1.5 rounded-full bg-light-on-primary-container px-2.5 py-0.5 font-label text-label-sm text-light-primary-container">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">{{ roleIcon[shift.role] }}</span>
            {{ roleLabel[shift.role] }}
          </span>
          <h2 class="font-title text-title-md">{{ e.name }}</h2>
          <p class="text-body-sm text-light-on-surface-variant">{{ v.name }}</p>
        </div>

        <dl class="flex flex-col gap-2.5 border-t border-light-outline-variant/30 pt-3 text-body-sm">
          <div v-for="row in [
            ['Datum', `${fmtWeekday(shift.start)}, ${fmtDate(shift.start)}`],
            ['Schichtzeit', `${fmtTime(shift.start)}–${fmtTime(shift.end)}`],
            ['Stundenlohn', `${fmtEuro(shift.hourlyPay)} / Std.`],
            ['Schulung', shift.requiredTrainings.map(t => trainingLabel[t]).join(', ') || 'Keine'],
          ]" :key="row[0]" class="flex items-center justify-between gap-2"
          >
            <dt class="text-light-on-surface-variant">{{ row[0] }}</dt>
            <dd class="text-right font-label text-label-md tabular-nums">{{ row[1] }}</dd>
          </div>
        </dl>

        <div class="flex flex-col gap-2 border-t border-light-outline-variant/30 pt-3">
          <FillBar :filled="done" :total="shift.places" />
          <p class="text-body-sm text-light-on-surface-variant tabular-nums">{{ isFull ? 'Alle Plätze besetzt' : `Noch ${open} ${open === 1 ? 'Platz' : 'Plätze'} offen` }}</p>
        </div>

        <div class="flex flex-col gap-2 border-t border-light-outline-variant/30 pt-3">
          <span class="font-label text-label-sm text-light-on-surface-variant">Einsatzort</span>
          <div class="overflow-hidden rounded-md border border-light-outline-variant/40">
            <iframe :src="mapSrc" :title="`Karte: ${v.name}`" loading="lazy" class="block h-36 w-full border-0" />
            <p class="truncate border-t border-light-outline-variant/30 px-3 py-2 text-body-sm">{{ v.address }}</p>
          </div>
        </div>
      </aside>

      <!-- Center: suggestions / manual -->
      <section aria-label="Personal auswählen" class="flex flex-col overflow-hidden lg:col-span-6" :class="card">
        <div class="flex flex-col gap-4 border-b border-light-outline-variant/30 p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 class="font-headline text-headline-md">{{ mode === 'team' ? 'Team am Einsatztag' : mode === 'smart' ? 'Vorgeschlagenes Personal' : 'Personalpool durchsuchen' }}</h2>
              <p class="text-body-sm text-light-on-surface-variant">
                {{ mode === 'team' ? 'Status, Kontakt und Absagen der bestätigten Personen' : mode === 'smart' ? `${suggestions.length} ${suggestions.length === 1 ? 'passende Person' : 'passende Personen'}, beste zuerst` : 'Auch Personen außerhalb der Vorschläge einladen' }}
              </p>
            </div>
            <div class="inline-flex items-center rounded-full border border-light-outline-variant/40 bg-light-surface-container p-1" role="tablist" aria-label="Auswahlmodus">
              <button
                v-for="t in [{ k: 'smart', icon: 'auto_awesome', l: 'Vorschläge' }, { k: 'manual', icon: 'person_search', l: 'Manuell' }, { k: 'team', icon: 'groups', l: `Team (${teamCount})` }] as const" :key="t.k"
                role="tab" type="button" :aria-selected="mode === t.k"
                class="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 font-label text-label-sm transition-colors"
                :class="mode === t.k ? 'bg-ink-navy text-on-ink-navy' : 'text-light-on-surface-variant hover:text-light-on-surface'"
                @click="mode = t.k"
              >
                <span class="material-symbols-outlined text-[15px]" aria-hidden="true">{{ t.icon }}</span>{{ t.l }}
              </button>
            </div>
          </div>

          <div v-if="mode === 'smart'" class="flex items-start gap-2.5 rounded-md border border-light-outline-variant/40 bg-light-surface-container-low/80 px-3.5 py-2.5">
            <span class="material-symbols-outlined shrink-0 text-[18px] text-light-primary" aria-hidden="true">auto_awesome</span>
            <p class="text-pretty text-body-sm text-light-on-surface-variant">
              Nur wer Rolle und Schulung hat, an dem Tag verfügbar ist und höchstens {{ MAX_KM }} km entfernt wohnt. Gereiht nach Distanz, Erfahrung beim Kunden, Bewertung, Zuverlässigkeit und Stunden diesen Monat (faire Verteilung).
            </p>
          </div>
          <label v-else-if="mode === 'manual'" class="relative">
            <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[18px] text-light-on-surface-variant" aria-hidden="true">search</span>
            <span class="sr-only">Personalpool durchsuchen</span>
            <input v-model="q" type="search" placeholder="Name, Stadt oder Rolle suchen" class="w-full rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest py-2 pl-10 pr-4 text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary/30">
          </label>
        </div>

        <p v-if="shift.cancelledAt" role="status" class="flex items-start gap-2.5 border-b border-status-cancelled/30 bg-status-cancelled-bg px-5 py-3 text-body-md text-on-status-cancelled-bg">
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">event_busy</span>
          <span>Diese Schicht wurde am {{ fmtDate(shift.cancelledAt) }} abgesagt<template v-if="shift.cancelReason">: {{ shift.cancelReason }}</template>. Einladen ist nicht mehr möglich.</span>
        </p>
        <TeamBoard v-if="mode === 'team'" v-model:open-id="teamOpenId" :shift="shift" :now="now" @replace="findReplacement" />

        <div v-else-if="isFull" class="px-5 py-12 text-center text-body-md text-light-on-surface-variant">
          Diese Schicht ist voll besetzt. Keine weiteren Einladungen nötig.
        </div>

        <ul v-else-if="mode === 'smart'" class="divide-y divide-light-outline-variant/30">
          <li v-if="!suggestions.length" class="px-5 py-10 text-center text-body-md text-light-on-surface-variant">
            Niemand mehr, der alle Kriterien erfüllt. Unter „Manuell“ findest du den restlichen Pool.
          </li>
          <li v-for="(sug, i) in suggestions" :key="sug.student.id" class="flex flex-col gap-2.5 px-5 py-4 transition-colors hover:bg-light-surface-container-low/50">
            <div class="flex items-center justify-between gap-3">
              <label class="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                <input v-model="selected" type="checkbox" :value="sug.student.id" class="h-4 w-4 shrink-0 accent-ink-navy">
                <span class="w-7 shrink-0 font-mono text-[12px] text-light-on-surface-variant tabular-nums">#{{ i + 1 }}</span>
                <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-on-primary-container font-label text-label-md text-light-primary-container">{{ initials(sug.student) }}</span>
                <span class="min-w-0">
                  <span class="block truncate font-title text-title-sm">{{ sug.student.firstName }} {{ sug.student.lastName }}</span>
                  <span class="block text-body-sm text-light-on-surface-variant">{{ sug.student.city }} · {{ Math.round(sug.student.reliability * 100) }}% zuverlässig</span>
                </span>
              </label>
              <div class="flex shrink-0 items-center gap-2.5">
                <div class="hidden h-1.5 w-16 overflow-hidden rounded-full bg-light-surface-container-high sm:block">
                  <div class="h-full rounded-full" :class="sug.score >= 85 ? 'bg-status-confirmed' : 'bg-light-primary-container'" :style="{ width: `${sug.score}%` }" />
                </div>
                <button
                  type="button" :aria-expanded="explained === sug.student.id" :aria-controls="`why-${sug.student.id}`"
                  :aria-label="`Warum ${sug.score} %? Erklärung für ${sug.student.firstName} ${sug.student.lastName}`"
                  class="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-title text-title-sm text-light-primary tabular-nums hover:bg-light-surface-container-low"
                  @click="toggleWhy(sug.student.id)"
                >
                  {{ sug.score }}%<span class="material-symbols-outlined text-[16px]" aria-hidden="true">{{ explained === sug.student.id ? 'expand_less' : 'info' }}</span>
                </button>
              </div>
            </div>
            <div class="flex flex-wrap items-center gap-1.5 pl-[4.75rem]">
              <span v-for="r in sug.reasons" :key="r" :class="r === 'Verfügbar' ? 'rounded-full bg-status-confirmed-bg px-2.5 py-0.5 font-label text-label-sm text-on-status-confirmed-bg' : chipGrey">{{ r }}</span>
              <span v-if="!sug.student.telegramConnected" class="rounded-full bg-status-invited-bg px-2.5 py-0.5 font-label text-label-sm text-on-status-invited-bg">Kein Telegram</span>
            </div>
            <FitExplanation v-if="explained === sug.student.id" :id="`why-${sug.student.id}`" class="ml-[4.75rem]" :shift="shift" :venue="v" :client-id="e.clientId" :student="sug.student" :busy="busy" />
          </li>
        </ul>

        <div v-else>
          <p v-if="!manualAll.length" class="px-5 py-10 text-center text-body-md text-light-on-surface-variant">Niemand gefunden für „{{ q }}“.</p>
          <ul class="divide-y divide-light-outline-variant/30">
            <li v-for="m in manual" :key="m.s.id" class="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-light-surface-container-low/50">
              <div class="flex items-center justify-between gap-3">
                <label class="flex min-w-0 flex-1 items-center gap-3" :class="m.status ? 'cursor-default' : 'cursor-pointer'">
                  <input v-model="selected" type="checkbox" :value="m.s.id" :disabled="!!m.status" class="h-4 w-4 shrink-0 accent-ink-navy disabled:opacity-30">
                  <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-surface-container font-label text-label-md text-light-on-surface-variant">{{ initials(m.s) }}</span>
                  <span class="min-w-0">
                    <span class="block truncate font-title text-title-sm">{{ m.s.firstName }} {{ m.s.lastName }}</span>
                    <span class="block text-body-sm text-light-on-surface-variant">{{ m.s.city }} · {{ m.s.roles.map(r => roleLabel[r]).join(', ') }}</span>
                  </span>
                </label>
                <div class="flex flex-wrap justify-end gap-1.5">
                  <StatusPill v-if="m.status" :tone="groups.find(g => g.status === m.status)!.tone" :label="groups.find(g => g.status === m.status)!.label" />
                  <button
                    v-else type="button" :aria-expanded="explained === m.s.id" :aria-controls="`why-${m.s.id}`"
                    :aria-label="`${m.problems.length ? m.problems.join(', ') : 'Passt'}. Erklärung für ${m.s.firstName} ${m.s.lastName} anzeigen`"
                    class="flex flex-wrap justify-end gap-1.5 rounded-full hover:opacity-80" @click="toggleWhy(m.s.id)"
                  >
                    <span v-if="!m.problems.length" class="rounded-full bg-status-confirmed-bg px-2.5 py-0.5 font-label text-label-sm text-on-status-confirmed-bg">Passt</span>
                    <span v-for="p in m.problems" :key="p" class="rounded-full bg-status-cancelled-bg px-2.5 py-0.5 font-label text-label-sm text-on-status-cancelled-bg">{{ p }}</span>
                    <span class="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">{{ explained === m.s.id ? 'expand_less' : 'info' }}</span>
                  </button>
                </div>
              </div>
              <FitExplanation v-if="explained === m.s.id && !m.status" :id="`why-${m.s.id}`" class="ml-[3.25rem]" :shift="shift" :venue="v" :client-id="e.clientId" :student="m.s" :busy="busy" />
            </li>
          </ul>
          <nav v-if="manualAll.length > PAGE_SIZE" aria-label="Seiten" class="flex items-center justify-between gap-3 border-t border-light-outline-variant/30 px-5 py-3">
            <span class="text-body-sm text-light-on-surface-variant tabular-nums">
              {{ (Math.min(page, pages) - 1) * PAGE_SIZE + 1 }}–{{ Math.min(Math.min(page, pages) * PAGE_SIZE, manualAll.length) }} von {{ manualAll.length }}
            </span>
            <div class="flex items-center gap-2">
              <button type="button" :disabled="page <= 1" aria-label="Vorherige Seite" class="flex h-8 w-8 items-center justify-center rounded-full border border-light-outline-variant/60 hover:bg-light-surface-container-low disabled:opacity-30" @click="page--">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
              </button>
              <span class="font-label text-label-md tabular-nums">{{ Math.min(page, pages) }} / {{ pages }}</span>
              <button type="button" :disabled="page >= pages" aria-label="Nächste Seite" class="flex h-8 w-8 items-center justify-center rounded-full border border-light-outline-variant/60 hover:bg-light-surface-container-low disabled:opacity-30" @click="page++">
                <span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
              </button>
            </div>
          </nav>
        </div>

        <footer v-if="!isFull && !shift.cancelledAt && mode !== 'team'" class="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-light-outline-variant/40 bg-light-surface-container-lowest px-5 py-4">
          <div>
            <p class="font-title text-title-sm tabular-nums">{{ selected.length }} ausgewählt</p>
            <p v-if="selected.length && selected.length < open" class="text-body-sm text-status-invited">Weniger als offene Plätze. Nicht alle sagen zu.</p>
          </div>
          <button type="button" :disabled="!selected.length" class="inline-flex items-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy shadow-sm transition-colors hover:bg-light-primary disabled:cursor-not-allowed disabled:opacity-40" @click="send">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>
            {{ selected.length }} per Telegram einladen
          </button>
        </footer>
      </section>

      <!-- Right: live status -->
      <aside aria-label="Live-Status" class="flex flex-col gap-5 p-5 lg:col-span-3" :class="card">
        <header class="flex items-center justify-between gap-2">
          <h2 class="font-headline text-headline-md">Live-Status</h2>
          <span class="inline-flex items-center gap-1.5 font-label text-label-sm text-status-confirmed">
            <span class="h-2 w-2 animate-pulse rounded-full bg-status-confirmed" aria-hidden="true" />
            Live
          </span>
        </header>

        <p v-if="!live.some(g => g.items.length)" class="text-body-sm text-light-on-surface-variant">Noch niemand eingeladen. Wähle Personen aus und sende die Einladungen.</p>

        <div v-for="g in live.filter(g => g.items.length)" :key="g.status" class="flex flex-col gap-2.5 border-t border-light-outline-variant/30 pt-3 first-of-type:border-t-0 first-of-type:pt-0">
          <StatusPill :tone="g.tone" :label="`${g.label} (${g.items.length})`" class="self-start" />
          <TransitionGroup tag="ul" name="live" class="flex flex-col gap-2" aria-live="polite">
            <li v-for="x in g.items" :key="x.i.id">
              <button
                v-if="g.status === 'accepted'" type="button" :title="`${x.s.firstName}: Status und Kontakt anzeigen`"
                class="flex w-full items-center justify-between gap-2 rounded-md bg-light-surface-container-low/60 px-3 py-2 text-left hover:bg-light-surface-container"
                @click="showInTeam(x.i.id)"
              >
                <span class="truncate text-body-sm">{{ x.s.firstName }} {{ x.s.lastName }}</span>
                <span v-if="x.i.onSite" class="inline-flex shrink-0 items-center gap-1 font-label text-label-sm" :class="onSiteLabel[x.i.onSite.status].tone === 'cancelled' ? 'text-status-cancelled' : onSiteLabel[x.i.onSite.status].tone === 'confirmed' ? 'text-status-confirmed' : 'text-status-invited'">
                  <span class="material-symbols-outlined text-[15px]" aria-hidden="true">{{ onSiteLabel[x.i.onSite.status].icon }}</span>{{ onSiteLabel[x.i.onSite.status].label }}
                </span>
                <span v-else class="shrink-0 font-label text-label-sm text-light-on-surface-variant tabular-nums">{{ fmtAgo(x.i.respondedAt ?? x.i.sentAt, now) }}</span>
              </button>
              <div v-else class="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-low/60 px-3 py-2">
                <span class="truncate text-body-sm">{{ x.s.firstName }} {{ x.s.lastName }}</span>
                <span class="shrink-0 font-label text-label-sm text-light-on-surface-variant tabular-nums">{{ fmtAgo(x.i.respondedAt ?? x.i.sentAt, now) }}</span>
              </div>
            </li>
          </TransitionGroup>
        </div>
      </aside>
    </div>
  </main>
</template>

<style scoped>
.live-enter-active { transition: all 0.4s ease-out; }
.live-enter-from { opacity: 0; transform: translateX(12px); background-color: var(--color-status-confirmed-bg); }
</style>
