<script setup lang="ts">
import type { City, Role, Student, Training, Weekday } from '#shared/types/crewcall'

const { meId } = useMe()
// Demo: open the student app as this person (e.g. to link your own Telegram to a test person).
function viewAsStudent(id: string) {
  meId.value = id
  navigateTo('/app/profil')
}
const { students, activeStudents, invitations, shifts, event, client, requests, decide, createStudent, deactivateStudent, reactivateStudent, eraseStudent, busy } = useCrew()

const cities: City[] = ['Wien', 'Salzburg', 'Linz', 'Graz']
const roles = Object.keys(roleLabel) as Role[]
const trainings = Object.keys(trainingLabel) as Training[]
const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

// Filters
const q = ref('')
const city = ref<City | ''>('')
const role = ref<Role | ''>('')
const training = ref<Training | ''>('')
const day = ref<Weekday | ''>('')
const onlyRequests = ref(false)
// Soft-deleted people live in their own list; erased ones (DSGVO) appear nowhere.
const showDeactivated = ref(false)
const deactivated = computed(() => students.filter(s => s.deactivatedAt && !s.erasedAt))
const openRequests = computed(() => requests.value.filter(r => r.status === 'open' && !students.find(s => s.id === r.studentId)?.deactivatedAt))
const openFor = (id: string) => openRequests.value.filter(r => r.studentId === id)

type SortKey = 'name' | 'city' | 'rating' | 'reliability' | 'hours'
const sort = ref<{ key: SortKey, dir: 1 | -1 }>({ key: 'name', dir: 1 })
const sortBy = (key: SortKey) => (sort.value = { key, dir: sort.value.key === key ? (-sort.value.dir as 1 | -1) : key === 'name' || key === 'city' ? 1 : -1 })
const sortIcon = (key: SortKey) => sort.value.key !== key ? 'unfold_more' : sort.value.dir === 1 ? 'arrow_upward' : 'arrow_downward'
const sortValue: Record<SortKey, (s: Student) => string | number> = {
  name: s => `${s.lastName} ${s.firstName}`,
  city: s => s.city,
  rating: s => s.rating,
  reliability: s => s.reliability,
  hours: s => s.hoursThisMonth,
}

const rows = computed(() => {
  const terms = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const val = sortValue[sort.value.key]
  return (showDeactivated.value ? deactivated.value : activeStudents.value)
    .filter(s => !city.value || s.city === city.value)
    .filter(s => !role.value || s.roles.includes(role.value))
    .filter(s => !training.value || s.trainings.includes(training.value))
    .filter(s => day.value === '' || !!s.availability[day.value]?.length)
    .filter(s => !onlyRequests.value || openFor(s.id).length > 0)
    .filter((s) => {
      const text = `${s.firstName} ${s.lastName} ${s.city} ${s.roles.map(r => roleLabel[r]).join(' ')}`.toLowerCase()
      return terms.every(t => text.includes(t))
    })
    .sort((a, b) => {
      const x = val(a)
      const y = val(b)
      return (typeof x === 'number' ? x - (y as number) : x.localeCompare(y as string)) * sort.value.dir
    })
})

// Pagination, 10 per page
const PAGE_SIZE = 10
const page = ref(1)
watch([q, city, role, training, day, sort, onlyRequests, showDeactivated], () => (page.value = 1))
const pages = computed(() => Math.max(1, Math.ceil(rows.value.length / PAGE_SIZE)))
const current = computed(() => Math.min(page.value, pages.value))
const pageRows = computed(() => rows.value.slice((current.value - 1) * PAGE_SIZE, current.value * PAGE_SIZE))
// Page buttons around the current page, so 20 pages don't become 20 buttons.
const pageNumbers = computed(() => {
  const from = Math.max(1, Math.min(current.value - 2, pages.value - 4))
  return Array.from({ length: Math.min(5, pages.value) }, (_, i) => from + i)
})

// Profile drawer
const selectedId = ref<string>()
// Deep link from other pages: /personal?person=s12 opens that profile on its page.
const route = useRoute()
onMounted(() => {
  const id = route.query.person
  const s = students.find(s => s.id === id)
  if (!s || s.erasedAt) return
  showDeactivated.value = !!s.deactivatedAt
  selectedId.value = s.id
  nextTick(() => (page.value = Math.floor(rows.value.findIndex(s => s.id === id) / PAGE_SIZE) + 1))
})
const selected = computed(() => students.find(s => s.id === selectedId.value && !s.erasedAt))
const papers = computed(() => selected.value && fakePapers(selected.value))
// Street stays hidden until asked for, and hides again when another person is opened.
// ponytail: client-side only; live, the API returns the full address only to permitted roles and logs the access.
const showStreet = ref(false)
watch(selectedId, () => (showStreet.value = false))
const idTone = computed(() => {
  if (!papers.value) return
  const days = (new Date(papers.value.idValidUntil).getTime() - Date.now()) / 86_400_000
  return !papers.value.idVerified ? { tone: 'invited', label: 'Nicht geprüft' } as const
    : days < 0 ? { tone: 'cancelled', label: 'Abgelaufen' } as const
      : days < 60 ? { tone: 'invited', label: 'Läuft bald ab' } as const
        : { tone: 'confirmed', label: 'Geprüft' } as const
})
const initials = (s: Student) => `${s.firstName[0]}${s.lastName[0]}`
const upcoming = computed(() => {
  if (!selected.value) return []
  return invitations.value
    .filter(i => i.studentId === selected.value!.id && (i.status === 'accepted' || i.status === 'invited'))
    .map((i) => {
      const sh = shifts.find(x => x.id === i.shiftId)!
      return { i, sh, e: event(sh.eventId) }
    })
    .sort((a, b) => a.sh.start.localeCompare(b.sh.start))
})
const experience = computed(() => selected.value
  ? Object.entries(selected.value.shiftsByClient).map(([id, n]) => ({ name: client(id).name, n })).sort((a, b) => b.n - a.n)
  : [])
const reliabilityClass = (r: number) => r >= 0.9 ? 'text-status-confirmed' : r >= 0.8 ? 'text-status-invited' : 'text-status-cancelled'

// Deactivate (soft delete) and DSGVO erasure, each behind a confirmation.
const confirmDialog = ref<HTMLDialogElement>()
const confirmMode = ref<'deactivate' | 'erase'>('deactivate')
const eraseName = ref('')
const fullName = (s: Student) => `${s.firstName} ${s.lastName}`
function ask(mode: 'deactivate' | 'erase') {
  confirmMode.value = mode
  eraseName.value = ''
  confirmDialog.value?.showModal()
}
async function confirmAction() {
  const id = selected.value!.id
  if (confirmMode.value === 'deactivate') await deactivateStudent(id)
  else await eraseStudent(id)
  confirmDialog.value?.close()
  selectedId.value = undefined
}
async function reactivate() {
  await reactivateStudent(selected.value!.id)
  selectedId.value = undefined
}

// "Mitarbeiter:in anlegen"
const dialog = ref<HTMLDialogElement>()
const blank = () => ({ firstName: '', lastName: '', city: 'Salzburg' as City, roles: ['service'] as Role[], trainings: [] as Training[] })
const form = reactive(blank())
function openDialog() {
  Object.assign(form, blank())
  dialog.value?.showModal()
}
async function save() {
  const { id } = await createStudent({ ...form, roles: [...form.roles], trainings: [...form.trainings] })
  dialog.value?.close()
  q.value = ''
  city.value = role.value = training.value = day.value = ''
  sort.value = { key: 'name', dir: 1 }
  selectedId.value = id
  // after the filter watcher has reset to page 1, jump to the page with the new person
  nextTick(() => (page.value = Math.floor(rows.value.findIndex(s => s.id === id) / PAGE_SIZE) + 1))
}

const input = 'w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30'
const select = 'rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest py-2 pl-3.5 pr-8 font-label text-label-md shadow-sm focus:outline-none focus:ring-2 focus:ring-light-primary/30'
const th = 'px-3 py-3 font-label text-label-md text-light-on-surface-variant'
</script>

<template>
  <div class="flex min-h-screen">
    <main class="mx-auto flex w-full min-w-0 max-w-[1440px] flex-col gap-6 px-6 py-8 lg:px-8">
      <header class="flex flex-wrap items-end justify-between gap-4">
        <div class="flex flex-col gap-1">
          <h1 class="font-headline text-display-lg-mobile md:text-display-lg">Personalpool</h1>
          <p class="text-body-md text-light-on-surface-variant tabular-nums">
            {{ activeStudents.length }} Mitarbeiter:innen · {{ activeStudents.filter(s => s.telegramConnected).length }} per Telegram erreichbar
          </p>
          <button
            v-if="!showDeactivated && (openRequests.length || onlyRequests)" type="button" :aria-pressed="onlyRequests"
            class="inline-flex items-center gap-1.5 self-start rounded-full px-3 py-1 font-label text-label-md transition-colors"
            :class="onlyRequests ? 'bg-ink-navy text-on-ink-navy' : 'bg-status-invited-bg text-on-status-invited-bg hover:brightness-95'"
            @click="onlyRequests = !onlyRequests"
          >
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">{{ onlyRequests ? 'close' : 'pending_actions' }}</span>
            {{ onlyRequests ? 'Alle anzeigen' : `${openRequests.length} ${openRequests.length === 1 ? 'offene Anfrage' : 'offene Anfragen'}` }}
          </button>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button" :aria-pressed="showDeactivated"
            class="inline-flex items-center gap-2 rounded-full border px-4 py-2.5 font-label text-label-md transition-colors"
            :class="showDeactivated ? 'border-ink-navy bg-ink-navy text-on-ink-navy' : 'border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container-low'"
            @click="showDeactivated = !showDeactivated; onlyRequests = false; selectedId = undefined"
          >
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">{{ showDeactivated ? 'arrow_back' : 'person_off' }}</span>
            {{ showDeactivated ? 'Zurück zum Pool' : `Deaktivierte (${deactivated.length})` }}
          </button>
          <button type="button" class="inline-flex items-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm transition-colors hover:bg-light-primary" @click="openDialog">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person_add</span>
            Mitarbeiter:in anlegen
          </button>
        </div>
      </header>

      <p v-if="showDeactivated" role="status" class="flex items-start gap-2.5 rounded-md border border-light-outline-variant/50 bg-light-surface-container-low px-4 py-3 text-body-md text-light-on-surface-variant">
        <span class="material-symbols-outlined text-[20px]" aria-hidden="true">person_off</span>
        <span>Deaktivierte Personen werden nirgends vorgeschlagen und können nicht eingeladen werden. Öffne eine Person, um sie zu reaktivieren oder ihre Daten nach DSGVO endgültig zu löschen.</span>
      </p>

      <section aria-label="Suche und Filter" class="flex flex-wrap items-center gap-3">
        <label class="relative min-w-60 flex-1 sm:max-w-sm">
          <span class="material-symbols-outlined pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[20px] text-light-on-surface-variant" aria-hidden="true">search</span>
          <span class="sr-only">Personalpool durchsuchen</span>
          <input v-model="q" type="search" placeholder="Name, Stadt oder Rolle suchen" :class="input" class="rounded-full pl-10">
        </label>
        <select v-model="city" aria-label="Stadt filtern" :class="select">
          <option value="">Alle Städte</option>
          <option v-for="c in cities" :key="c" :value="c">{{ c }}</option>
        </select>
        <select v-model="role" aria-label="Rolle filtern" :class="select">
          <option value="">Alle Rollen</option>
          <option v-for="r in roles" :key="r" :value="r">{{ roleLabel[r] }}</option>
        </select>
        <select v-model="training" aria-label="Schulung filtern" :class="select">
          <option value="">Alle Schulungen</option>
          <option v-for="t in trainings" :key="t" :value="t">{{ trainingLabel[t] }}</option>
        </select>
        <select v-model="day" aria-label="Verfügbarkeit filtern" :class="select">
          <option value="">Jeder Tag</option>
          <option v-for="(d, i) in days" :key="d" :value="i">Verfügbar {{ d }}</option>
        </select>
      </section>

      <article class="overflow-hidden rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
        <div class="overflow-x-auto">
          <table class="w-full border-collapse text-left">
            <thead>
              <tr class="border-b border-light-outline-variant/40 bg-light-surface-container-low/40">
                <th v-for="c in ([['name', 'Mitarbeiter:in'], ['city', 'Stadt']] as const)" :key="c[0]" scope="col" :class="th" :aria-sort="sort.key === c[0] ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'" class="first:pl-5">
                  <button type="button" class="inline-flex items-center gap-1 hover:text-light-on-surface" @click="sortBy(c[0])">
                    {{ c[1] }}<span class="material-symbols-outlined text-[15px]" aria-hidden="true">{{ sortIcon(c[0]) }}</span>
                  </button>
                </th>
                <th scope="col" :class="th">Rollen</th>
                <th scope="col" :class="th">Schulungen</th>
                <th v-for="c in ([['rating', 'Bewertung'], ['reliability', 'Zuverlässigkeit'], ['hours', 'Std. / Monat']] as const)" :key="c[0]" scope="col" :class="th" :aria-sort="sort.key === c[0] ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'">
                  <button type="button" class="inline-flex items-center gap-1 whitespace-nowrap hover:text-light-on-surface" @click="sortBy(c[0])">
                    {{ c[1] }}<span class="material-symbols-outlined text-[15px]" aria-hidden="true">{{ sortIcon(c[0]) }}</span>
                  </button>
                </th>
                <th scope="col" :class="th" class="pr-5 text-center">Telegram</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-light-outline-variant/30">
              <tr v-if="!rows.length">
                <td colspan="8" class="px-5 py-10 text-center">
                  <p class="font-title text-title-sm">{{ showDeactivated && !deactivated.length ? 'Keine deaktivierten Personen' : 'Keine passenden Mitarbeiter:innen gefunden' }}</p>
                  <p v-if="!showDeactivated || deactivated.length" class="mt-1 text-body-sm text-light-on-surface-variant">Passe Suche oder Filter an.</p>
                </td>
              </tr>
              <tr
                v-for="s in pageRows" :key="s.id" tabindex="0" :aria-selected="s.id === selectedId"
                class="cursor-pointer transition-colors hover:bg-light-surface-container-low/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-light-primary"
                :class="{ 'bg-light-surface-container-low': s.id === selectedId }"
                @click="selectedId = s.id" @keydown.enter="selectedId = s.id"
              >
                <td class="py-3 pl-5 pr-3">
                  <div class="flex items-center gap-3">
                    <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-label text-label-sm" :class="s.id === selectedId ? 'bg-light-primary-container text-light-on-primary' : 'bg-light-secondary-container text-light-on-secondary-container'">{{ initials(s) }}</span>
                    <span class="whitespace-nowrap font-title text-title-sm">{{ s.firstName }} {{ s.lastName }}</span>
                    <span v-if="openFor(s.id).length" class="rounded-full bg-status-invited-bg px-2 py-0.5 font-label text-label-sm text-on-status-invited-bg">Anfrage</span>
                  </div>
                </td>
                <td class="px-3 py-3 text-body-sm text-light-on-surface-variant">{{ s.city }}</td>
                <td class="px-3 py-3">
                  <div class="flex flex-wrap gap-1">
                    <span v-for="(r, i) in s.roles" :key="r" class="rounded-full px-2.5 py-0.5 font-label text-label-sm" :class="i === 0 ? 'bg-light-secondary-container text-light-on-secondary-container' : 'bg-light-surface-container-low text-light-on-surface-variant'">{{ roleLabel[r] }}</span>
                  </div>
                </td>
                <td class="px-3 py-3 text-body-sm text-light-on-surface-variant">
                  {{ s.trainings.map(t => trainingLabel[t]).join(', ') || '–' }}
                </td>
                <td class="whitespace-nowrap px-3 py-3 font-label text-label-md tabular-nums">{{ s.rating ? `★ ${s.rating.toFixed(1)}` : 'Neu' }}</td>
                <td class="px-3 py-3 font-label text-label-md tabular-nums" :class="reliabilityClass(s.reliability)">{{ Math.round(s.reliability * 100) }}%</td>
                <td class="whitespace-nowrap px-3 py-3 text-body-sm text-light-on-surface-variant tabular-nums">{{ s.hoursThisMonth }} Std.</td>
                <td class="py-3 pl-3 pr-5 text-center">
                  <span
                    class="inline-flex h-7 w-7 items-center justify-center rounded-full"
                    :class="s.telegramConnected ? 'bg-status-confirmed-bg text-on-status-confirmed-bg' : 'bg-status-pending-bg text-on-status-pending-bg'"
                    :title="s.telegramConnected ? 'Telegram verbunden' : 'Telegram nicht verbunden'"
                  >
                    <span class="material-symbols-outlined text-[16px]" aria-hidden="true">{{ s.telegramConnected ? 'check' : 'close' }}</span>
                    <span class="sr-only">{{ s.telegramConnected ? 'Telegram verbunden' : 'Telegram nicht verbunden' }}</span>
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <nav v-if="rows.length" aria-label="Seiten" class="flex flex-wrap items-center justify-between gap-3 border-t border-light-outline-variant/40 bg-light-surface-container-low/30 px-5 py-3">
          <p class="text-body-sm text-light-on-surface-variant tabular-nums">
            Zeige {{ (current - 1) * PAGE_SIZE + 1 }}–{{ Math.min(current * PAGE_SIZE, rows.length) }} von {{ rows.length }}
          </p>
          <div class="flex items-center gap-1.5">
            <button type="button" aria-label="Vorherige Seite" :disabled="current <= 1" class="flex h-8 w-8 items-center justify-center rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest hover:bg-light-surface-container-low disabled:opacity-40" @click="page = current - 1">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_left</span>
            </button>
            <button
              v-for="n in pageNumbers" :key="n" type="button" :aria-label="`Seite ${n}`" :aria-current="n === current ? 'page' : undefined"
              class="h-8 min-w-8 rounded-full px-2 font-label text-label-sm tabular-nums"
              :class="n === current ? 'bg-ink-navy text-on-ink-navy' : 'border border-light-outline-variant/50 bg-light-surface-container-lowest hover:bg-light-surface-container-low'"
              @click="page = n"
            >
              {{ n }}
            </button>
            <button type="button" aria-label="Nächste Seite" :disabled="current >= pages" class="flex h-8 w-8 items-center justify-center rounded-full border border-light-outline-variant/50 bg-light-surface-container-lowest hover:bg-light-surface-container-low disabled:opacity-40" @click="page = current + 1">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">chevron_right</span>
            </button>
          </div>
        </nav>
      </article>
    </main>

    <!-- Profile drawer -->
    <aside v-if="selected" aria-label="Mitarbeiterprofil" class="sticky top-0 flex h-screen w-80 shrink-0 flex-col gap-5 overflow-y-auto border-l border-light-outline-variant/40 bg-light-surface-container-lowest p-5 shadow-[-4px_0_24px_rgba(15,23,42,0.04)]">
      <header class="flex items-start justify-between gap-3 border-b border-light-outline-variant/30 pb-4">
        <div class="flex items-center gap-3">
          <span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-lg text-light-on-primary">{{ initials(selected) }}</span>
          <div>
            <h2 class="font-headline text-headline-md">{{ selected.firstName }} {{ selected.lastName }}</h2>
            <p class="text-body-sm text-light-on-surface-variant">
              {{ selected.city }} · {{ selected.rating ? `★ ${selected.rating.toFixed(1)} · ${Math.round(selected.reliability * 100)}% zuverlässig` : 'Neu im Pool' }}
            </p>
          </div>
        </div>
        <button type="button" aria-label="Profil schließen" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container" @click="selectedId = undefined">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
        </button>
      </header>

      <p v-if="selected.deactivatedAt" class="flex items-start gap-2 rounded-md bg-light-surface-container-low p-3 text-body-sm text-light-on-surface-variant">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person_off</span>
        Deaktiviert am {{ fmtDate(selected.deactivatedAt) }}. Wird nicht vorgeschlagen und kann nicht eingeladen werden.
      </p>

      <p v-if="selected.blockedByClients.length" class="flex items-start gap-2 rounded-md bg-status-cancelled-bg p-3 text-body-sm text-on-status-cancelled-bg">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">block</span>
        Gesperrt bei {{ selected.blockedByClients.map(id => client(id).name).join(', ') }}. Wird dort nicht vorgeschlagen.
      </p>

      <button type="button" class="inline-flex items-center justify-center gap-1.5 rounded-full border border-dashed border-light-outline px-3 py-1.5 font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container-low" @click="viewAsStudent(selected.id)">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">smartphone</span>Demo: Als diese Person in der App ansehen
      </button>

      <section class="flex flex-col gap-2">
        <h3 class="font-title text-title-sm">Kontakt</h3>
        <div class="flex flex-col gap-1.5 text-body-sm text-light-on-surface-variant">
          <span class="inline-flex items-center gap-2 tabular-nums"><span class="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">call</span>{{ fakePhone(selected) }}</span>
          <span class="inline-flex items-center gap-2 truncate"><span class="material-symbols-outlined text-[16px] text-light-primary" aria-hidden="true">mail</span>{{ fakeEmail(selected) }}</span>
          <span class="inline-flex items-center gap-2" :class="selected.telegramConnected ? 'text-status-confirmed' : 'text-status-invited'">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">send</span>
            {{ selected.telegramConnected ? 'Telegram verbunden' : 'Telegram nicht verbunden: bekommt keine Einladungen' }}
          </span>
        </div>
      </section>

      <section v-if="papers && idTone" class="flex flex-col gap-2">
        <h3 class="font-title text-title-sm">Unterlagen</h3>
        <dl class="flex flex-col gap-2.5 text-body-sm">
          <div class="flex flex-col gap-0.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Adresse</dt>
            <dd class="flex flex-col items-start">
              <span>{{ showStreet ? papers.street : '•••••••• ••' }}, {{ papers.zip }} {{ selected.city }}</span>
              <button type="button" class="font-label text-label-sm text-light-primary hover:underline" :aria-pressed="showStreet" @click="showStreet = !showStreet">
                {{ showStreet ? 'Verbergen' : 'Straße anzeigen' }}
              </button>
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Bankverbindung</dt>
            <dd class="flex flex-col items-start">
              <span class="whitespace-nowrap font-mono tabular-nums" :aria-label="`IBAN endet auf ${papers.ibanLast4}`">AT•• •••• •••• •••• {{ papers.ibanLast4 }}</span>
              <span class="text-light-on-surface-variant">Voll nur für die Lohnverrechnung sichtbar</span>
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Ausweis</dt>
            <dd class="flex flex-wrap items-center gap-2">
              <StatusPill :tone="idTone.tone" :label="idTone.label" />
              <span>{{ papers.idType }} · gültig bis <span class="tabular-nums">{{ fmtDate(papers.idValidUntil) }}</span></span>
            </dd>
          </div>
          <div class="flex flex-col gap-0.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Rahmenvertrag</dt>
            <dd class="flex flex-col items-start">
              <a
                href="/demo/rahmenvertrag.html"
                target="_blank" rel="noopener" class="inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline"
              >
                Vertrag öffnen<span class="material-symbols-outlined text-[16px]" aria-hidden="true">open_in_new</span>
              </a>
              <span class="text-light-on-surface-variant">unterschrieben am <span class="tabular-nums">{{ fmtDate(papers.contractSigned) }}</span></span>
            </dd>
          </div>
        </dl>
      </section>

      <section v-if="openFor(selected.id).length" class="flex flex-col gap-2.5 rounded-md border border-status-invited/30 bg-status-invited-bg/60 p-3">
        <h3 class="font-title text-title-sm">Offene Anfragen</h3>
        <div v-for="r in openFor(selected.id)" :key="r.id" class="flex flex-col gap-2">
          <p class="flex items-baseline justify-between gap-2">
            <span class="font-label text-label-lg">{{ qualLabel(r.qualification) }}</span>
            <span class="shrink-0 text-body-sm text-light-on-surface-variant">{{ fmtAgo(r.createdAt) }}</span>
          </p>
          <p v-if="r.note" class="text-body-sm text-light-on-surface-variant">„{{ r.note }}“</p>
          <div class="flex gap-2">
            <button type="button" class="flex-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-3 py-1.5 font-label text-label-md hover:bg-light-surface-container-low" @click="decide(r, false)">Ablehnen</button>
            <button type="button" class="flex-1 rounded-full bg-ink-navy px-3 py-1.5 font-label text-label-md text-on-ink-navy hover:bg-light-primary" @click="decide(r, true)">Freigeben</button>
          </div>
        </div>
      </section>

      <section class="flex flex-col gap-2.5 border-t border-light-outline-variant/30 pt-3">
        <h3 class="font-title text-title-sm">Rollen &amp; Schulungen</h3>
        <div class="flex flex-wrap gap-1.5">
          <span v-for="r in selected.roles" :key="r" class="rounded-full bg-light-secondary-container px-2.5 py-0.5 font-label text-label-sm text-light-on-secondary-container">{{ roleLabel[r] }}</span>
          <span v-for="t in selected.trainings" :key="t" class="rounded-full bg-light-surface-container-low px-2.5 py-0.5 font-label text-label-sm text-light-on-surface-variant">{{ trainingLabel[t] }}</span>
        </div>
      </section>

      <section class="flex flex-col gap-2.5 border-t border-light-outline-variant/30 pt-3">
        <h3 class="font-title text-title-sm">Verfügbarkeit · Standardwoche</h3>
        <p v-if="!Object.keys(selected.availability).length" class="text-body-sm text-light-on-surface-variant">Noch nicht eingetragen. Die Person trägt sie selbst ein, sobald sie mit dem Bot verbunden ist.</p>
        <div v-else class="grid grid-cols-7 gap-1.5 text-center">
          <div
            v-for="(d, i) in days" :key="d"
            class="flex flex-col items-center gap-1 rounded-sm p-1.5"
            :class="selected.availability[i as Weekday]?.length ? 'bg-status-confirmed-bg text-on-status-confirmed-bg' : 'bg-status-pending-bg text-on-status-pending-bg'"
            :title="selected.availability[i as Weekday]?.map(x => slotLabel[x]).join(', ') || 'Nicht verfügbar'"
          >
            <span class="font-label text-label-sm">{{ d }}</span>
            <span class="font-label text-[10px] tabular-nums">{{ selected.availability[i as Weekday]?.length ?? '–' }}</span>
          </div>
        </div>
        <p v-if="Object.keys(selected.availability).length" class="text-body-sm text-light-on-surface-variant">Zahl = Tageszeiten verfügbar (Hover für Details).</p>
      </section>

      <section class="flex flex-col gap-2.5 border-t border-light-outline-variant/30 pt-3">
        <h3 class="font-title text-title-sm">Kommende Einsätze</h3>
        <p v-if="!upcoming.length" class="text-body-sm text-light-on-surface-variant">Keine.</p>
        <ul class="flex flex-col gap-2">
          <li v-for="u in upcoming" :key="u.i.id">
            <NuxtLink :to="`/shifts/${u.sh.id}`" class="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-low/60 p-2.5 hover:bg-light-surface-container-low">
              <span class="min-w-0">
                <span class="block truncate font-title text-title-sm">{{ u.e.name }}</span>
                <span class="block text-body-sm text-light-on-surface-variant tabular-nums">{{ roleLabel[u.sh.role] }} · {{ fmtDate(u.sh.start) }} · {{ fmtTime(u.sh.start) }}</span>
              </span>
              <StatusPill :tone="u.i.status === 'accepted' ? 'confirmed' : 'invited'" :label="u.i.status === 'accepted' ? 'Bestätigt' : 'Eingeladen'" />
            </NuxtLink>
          </li>
        </ul>
      </section>

      <section class="flex flex-col gap-2.5 border-t border-light-outline-variant/30 pt-3">
        <h3 class="font-title text-title-sm">Erfahrung bei Kunden</h3>
        <p v-if="!experience.length" class="text-body-sm text-light-on-surface-variant">Noch bei keinem Kunden im Einsatz.</p>
        <ul class="flex flex-col gap-1.5">
          <li v-for="x in experience" :key="x.name" class="flex justify-between gap-2 text-body-sm">
            <span class="truncate">{{ x.name }}</span>
            <span class="shrink-0 font-label text-label-md tabular-nums">{{ x.n }}× </span>
          </li>
        </ul>
      </section>

      <footer class="mt-auto flex flex-col gap-2 border-t border-light-outline-variant/30 pt-4">
        <template v-if="selected.deactivatedAt">
          <button type="button" :disabled="busy > 0" class="inline-flex items-center justify-center gap-1.5 rounded-full border border-light-outline-variant px-4 py-2.5 font-label text-label-md hover:bg-light-surface-container-low disabled:opacity-40" @click="reactivate">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person_check</span>Reaktivieren
          </button>
          <button type="button" class="inline-flex items-center justify-center gap-1.5 rounded-full bg-status-cancelled px-4 py-2.5 font-label text-label-md text-white hover:brightness-95" @click="ask('erase')">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete_forever</span>DSGVO: Personendaten löschen
          </button>
        </template>
        <button v-else type="button" class="inline-flex items-center justify-center gap-1.5 rounded-full border border-status-cancelled/40 px-4 py-2.5 font-label text-label-md text-status-cancelled hover:bg-status-cancelled-bg" @click="ask('deactivate')">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person_off</span>Mitarbeiter:in deaktivieren
        </button>
      </footer>
    </aside>

    <dialog
      ref="confirmDialog" aria-labelledby="confirm-student-title"
      class="m-auto w-full max-w-md rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
      @click="ev => ev.target === confirmDialog && confirmDialog?.close()"
    >
      <form v-if="selected" class="flex flex-col gap-4 p-6" @submit.prevent="confirmAction">
        <template v-if="confirmMode === 'deactivate'">
          <h2 id="confirm-student-title" class="font-headline text-headline-md">{{ fullName(selected) }} deaktivieren?</h2>
          <p class="text-body-md text-light-on-surface-variant">
            Ist diese Person deaktiviert, wird sie nicht mehr vorgeschlagen und erscheint in keinem Formular für Einsätze mehr.
          </p>
          <p v-if="upcoming.length" class="rounded-md bg-status-invited-bg p-3 text-body-sm text-on-status-invited-bg">
            {{ upcoming.length }} kommende {{ upcoming.length === 1 ? 'Einladung wird' : 'Einladungen werden' }} zurückgezogen<template v-if="upcoming.some(u => u.i.status === 'accepted')">, davon {{ upcoming.filter(u => u.i.status === 'accepted').length }} bestätigt: diese Plätze werden wieder frei und die Person bekommt eine Telegram-Nachricht</template>.
          </p>
          <p class="text-body-sm text-light-on-surface-variant">Die Daten bleiben erhalten. Unter „Deaktivierte“ kannst du die Person jederzeit reaktivieren.</p>
        </template>
        <template v-else>
          <h2 id="confirm-student-title" class="font-headline text-headline-md">Personendaten endgültig löschen?</h2>
          <p class="text-body-md text-light-on-surface-variant">
            Löscht nach DSGVO (Recht auf Löschung) alle personenbezogenen Daten von <strong class="font-medium text-light-on-surface">{{ fullName(selected) }}</strong>:
            Name, Kontakt, Adresse, Bankverbindung, Ausweis, Rollen und Schulungen, Verfügbarkeit, Erfahrung und Sperren bei Kunden, Anfragen und die Telegram-Verknüpfung.
          </p>
          <p class="text-body-sm text-light-on-surface-variant">Vergangene Einsätze bleiben anonym als „Gelöschte Person“, damit die Besetzungszahlen stimmen. Das lässt sich nicht rückgängig machen.</p>
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Zur Bestätigung den Namen eintippen: {{ fullName(selected) }}</span>
            <input v-model="eraseName" required autocomplete="off" :class="input">
          </label>
        </template>
        <footer class="flex items-center justify-end gap-3 border-t border-light-outline-variant/30 pt-4">
          <button type="button" class="rounded-full border border-light-outline-variant px-5 py-2.5 font-label text-label-md hover:bg-light-surface-container-low" @click="confirmDialog?.close()">Zurück</button>
          <button
            type="submit" :disabled="busy > 0 || (confirmMode === 'erase' && eraseName.trim() !== fullName(selected))"
            class="rounded-full bg-status-cancelled px-5 py-2.5 font-label text-label-md text-white shadow-sm disabled:opacity-40"
          >
            {{ confirmMode === 'deactivate' ? 'Deaktivieren' : 'Endgültig löschen' }}
          </button>
        </footer>
      </form>
    </dialog>

    <dialog
      ref="dialog" aria-labelledby="add-student-title"
      class="m-auto w-full max-w-lg rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
      @click="ev => ev.target === dialog && dialog?.close()"
    >
      <form class="flex flex-col gap-4 p-6" @submit.prevent="save">
        <header class="flex items-start justify-between gap-4">
          <div>
            <h2 id="add-student-title" class="font-headline text-headline-md">Mitarbeiter:in anlegen</h2>
            <p class="text-body-sm text-light-on-surface-variant">Verfügbarkeit und Telegram verbindet die Person danach selbst über ihren Einladungslink.</p>
          </div>
          <button type="button" aria-label="Dialog schließen" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container" @click="dialog?.close()">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>

        <div class="grid grid-cols-2 gap-4">
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Vorname</span>
            <input v-model.trim="form.firstName" required :class="input">
          </label>
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Nachname</span>
            <input v-model.trim="form.lastName" required :class="input">
          </label>
        </div>

        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Stadt</span>
          <select v-model="form.city" :class="input">
            <option v-for="c in cities" :key="c" :value="c">{{ c }}</option>
          </select>
        </label>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1.5 font-label text-label-md">Rollen</legend>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <label v-for="r in roles" :key="r" class="inline-flex items-center gap-2 text-body-md">
              <input v-model="form.roles" type="checkbox" :value="r" class="h-4 w-4 accent-ink-navy">{{ roleLabel[r] }}
            </label>
          </div>
        </fieldset>

        <fieldset class="flex flex-col gap-2">
          <legend class="mb-1.5 font-label text-label-md">Schulungen</legend>
          <div class="flex flex-wrap gap-x-5 gap-y-2">
            <label v-for="t in trainings" :key="t" class="inline-flex items-center gap-2 text-body-md">
              <input v-model="form.trainings" type="checkbox" :value="t" class="h-4 w-4 accent-ink-navy">{{ trainingLabel[t] }}
            </label>
          </div>
        </fieldset>

        <footer class="flex items-center justify-end gap-3 border-t border-light-outline-variant/30 pt-4">
          <button type="button" class="rounded-full border border-light-outline-variant px-5 py-2.5 font-label text-label-md hover:bg-light-surface-container-low" @click="dialog?.close()">Abbrechen</button>
          <button type="submit" :disabled="!form.roles.length || busy > 0" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-40">Anlegen</button>
        </footer>
      </form>
    </dialog>
  </div>
</template>
