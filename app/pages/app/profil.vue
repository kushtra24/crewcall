<script setup lang="ts">
import type { Qualification, Role, Training } from '#shared/types/crewcall'

definePageMeta({ layout: 'student' })

const { me, meId } = useMe()
const { invitations, client, requests, requestQualification, updateStudent, refreshStudent, api, busy } = useCrew()
if (!me.value) navigateTo('/app/login', { replace: true })

const mine = computed(() => invitations.value.filter(i => i.studentId === me.value?.id))
const upcoming = computed(() => mine.value.filter(i => i.status === 'accepted').length)
const experience = computed(() => me.value
  ? Object.entries(me.value.shiftsByClient).map(([id, n]) => ({ name: client(id).name, n })).sort((a, b) => b.n - a.n)
  : [])
// With a bot set up: one-time t.me link, then wait until the bot has linked the chat (/start <token>).
// Without one (pure demo): just mark as connected.
const bot = useRuntimeConfig().public.telegramBot
const connected = computed(() => (bot ? !!me.value?.telegramLinked : !!me.value?.telegramConnected))
const connecting = ref(false)
const linkUrl = ref<string>()
async function connectTelegram() {
  connecting.value = true
  try {
    if (!bot) return await updateStudent(me.value!.id, { telegramConnected: true })
    const tab = window.open('', '_blank') // open now: browsers block pop-ups opened after an await
    const { url } = await api<{ url: string }>(`/api/students/${me.value!.id}/telegram-link`, 'POST', {})
    linkUrl.value = url
    if (tab) tab.location.href = url
    for (let i = 0; i < 90 && !(await refreshStudent(me.value!.id))?.telegramLinked; i++) await new Promise(r => setTimeout(r, 2000))
  }
  finally {
    connecting.value = false
  }
}

function logout() {
  meId.value = null
  navigateTo('/app/login')
}

// "Rolle oder Schulung anfragen"
const myRequests = computed(() => requests.value.filter(r => r.studentId === me.value?.id))
const pending = (q: Qualification) => myRequests.value.some(r => r.status === 'open' && r.qualification.kind === q.kind && r.qualification.value === q.value)
const options = computed<Qualification[]>(() => {
  if (!me.value) return []
  const roles = (Object.keys(roleLabel) as Role[]).filter(r => !me.value!.roles.includes(r)).map(value => ({ kind: 'role', value }) as const)
  const trainings = (Object.keys(trainingLabel) as Training[]).filter(t => !me.value!.trainings.includes(t)).map(value => ({ kind: 'training', value }) as const)
  return [...roles, ...trainings].filter(q => !pending(q))
})
const dialog = ref<HTMLDialogElement>()
const choice = ref(0)
const note = ref('')
function openRequest() {
  choice.value = 0
  note.value = ''
  dialog.value?.showModal()
}
async function sendRequest() {
  await requestQualification(me.value!.id, options.value[choice.value]!, note.value.trim())
  dialog.value?.close()
}
const requestStatus = {
  open: { tone: 'invited', label: 'Wartet auf Freigabe' },
  approved: { tone: 'confirmed', label: 'Freigegeben' },
  rejected: { tone: 'cancelled', label: 'Abgelehnt' },
} as const

const card = 'flex flex-col gap-3 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 shadow-[0_2px_14px_rgba(15,23,42,0.04)]'
const h2 = 'flex items-center gap-2 font-title text-title-md'
const icon = 'material-symbols-outlined text-[20px] text-light-primary'
</script>

<template>
  <template v-if="me">
    <StudentHeader title="Mein Profil" />

    <main class="flex flex-1 flex-col gap-4 px-5 pb-4">
      <section :class="card" class="items-center text-center">
        <span class="flex size-16 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-headline text-headline-md text-light-on-primary">{{ me.firstName[0] }}{{ me.lastName[0] }}</span>
        <div>
          <h2 class="font-headline text-headline-md">{{ me.firstName }} {{ me.lastName }}</h2>
          <p class="text-body-sm text-light-on-surface-variant">{{ me.city }} · Gastro Exclusive Crew</p>
        </div>
        <dl class="grid w-full grid-cols-3 gap-2 pt-1">
          <div class="rounded-md bg-light-surface-container-low p-2.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Diesen Monat</dt>
            <dd class="font-title text-title-md tabular-nums">{{ me.hoursThisMonth }} Std.</dd>
          </div>
          <div class="rounded-md bg-light-surface-container-low p-2.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Gebucht</dt>
            <dd class="font-title text-title-md tabular-nums">{{ upcoming }}</dd>
          </div>
          <div class="rounded-md bg-light-surface-container-low p-2.5">
            <dt class="font-label text-label-sm text-light-on-surface-variant">Zuverlässig</dt>
            <dd class="font-title text-title-md tabular-nums">{{ Math.round(me.reliability * 100) }}%</dd>
          </div>
        </dl>
      </section>

      <section :class="card" aria-labelledby="h-tg">
        <h2 id="h-tg" :class="h2"><span :class="icon" aria-hidden="true">send</span>Telegram</h2>
        <template v-if="connected">
          <p class="flex items-center gap-2 text-body-md text-status-confirmed">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">check_circle</span>Verbunden
          </p>
          <p class="text-body-sm text-light-on-surface-variant">Einladungen kommen als Nachricht mit „Annehmen“ und „Ablehnen“. Wer zuerst zusagt, bekommt den Platz.</p>
        </template>
        <template v-else>
          <p class="text-body-md text-status-invited">Nicht verbunden: du bekommst noch keine Einladungen.</p>
          <button type="button" :disabled="connecting" class="inline-flex items-center justify-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-60" @click="connectTelegram">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">{{ connecting ? 'progress_activity' : 'link' }}</span>
            {{ connecting ? (bot ? 'Warte auf Telegram…' : 'Verbinde…') : 'Mit Telegram verbinden' }}
          </button>
          <p class="text-body-sm text-light-on-surface-variant">
            Öffnet den Crewcall-Bot in Telegram. Ein Tippen auf „Start“ reicht.
            <a v-if="linkUrl" :href="linkUrl" target="_blank" rel="noopener" class="font-label text-light-primary underline">Hat sich nichts geöffnet? Hier tippen.</a>
          </p>
        </template>
      </section>

      <section :class="card" aria-labelledby="h-contact">
        <h2 id="h-contact" :class="h2"><span :class="icon" aria-hidden="true">contact_mail</span>Kontaktdaten</h2>
        <dl class="flex flex-col gap-2 text-body-md">
          <div class="flex justify-between gap-3"><dt class="text-light-on-surface-variant">Telefon</dt><dd class="tabular-nums">{{ fakePhone(me) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-light-on-surface-variant">E-Mail</dt><dd class="truncate">{{ fakeEmail(me) }}</dd></div>
          <div class="flex justify-between gap-3"><dt class="text-light-on-surface-variant">Einsatzgebiet</dt><dd>{{ me.city }} + 50 km</dd></div>
        </dl>
        <p class="text-body-sm text-light-on-surface-variant">Änderungen bitte an die Disposition, damit Vertrag und Lohnverrechnung stimmen.</p>
      </section>

      <section :class="card" aria-labelledby="h-skills">
        <h2 id="h-skills" :class="h2"><span :class="icon" aria-hidden="true">workspace_premium</span>Rollen &amp; Schulungen</h2>
        <div class="flex flex-wrap gap-1.5">
          <span v-for="r in me.roles" :key="r" class="inline-flex items-center gap-1 rounded-full bg-light-secondary-container px-2.5 py-1 font-label text-label-sm text-light-on-secondary-container">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">{{ roleIcon[r] }}</span>{{ roleLabel[r] }}
          </span>
          <span v-for="t in me.trainings" :key="t" class="inline-flex items-center gap-1 rounded-full bg-status-confirmed-bg px-2.5 py-1 font-label text-label-sm text-on-status-confirmed-bg">
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">verified</span>{{ trainingLabel[t] }}
          </span>
        </div>
        <ul v-if="myRequests.length" class="flex flex-col gap-2">
          <li v-for="r in myRequests" :key="r.id" class="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-low/70 px-3 py-2">
            <span class="min-w-0">
              <span class="block truncate font-title text-title-sm">{{ qualLabel(r.qualification) }}</span>
              <span class="block text-body-sm text-light-on-surface-variant">angefragt {{ fmtAgo(r.createdAt) }}</span>
            </span>
            <StatusPill :tone="requestStatus[r.status].tone" :label="requestStatus[r.status].label" />
          </li>
        </ul>
        <button v-if="options.length" type="button" class="inline-flex items-center justify-center gap-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-4 py-2 font-label text-label-md hover:bg-light-surface-container-low" @click="openRequest">
          <span class="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">add</span>Rolle oder Schulung anfragen
        </button>
        <p class="text-body-sm text-light-on-surface-variant">Die Disposition prüft deine Anfrage. Erst nach der Freigabe bekommst du Einladungen dafür.</p>
      </section>

      <section :class="card" aria-labelledby="h-exp">
        <h2 id="h-exp" :class="h2"><span :class="icon" aria-hidden="true">history</span>Erfahrung</h2>
        <p v-if="!experience.length" class="text-body-sm text-light-on-surface-variant">Noch keine Einsätze. Deine erste Schicht steht hier, sobald du sie gearbeitet hast.</p>
        <ul class="flex flex-col gap-2">
          <li v-for="x in experience" :key="x.name" class="flex justify-between gap-2 text-body-md">
            <span class="truncate">{{ x.name }}</span>
            <span class="shrink-0 font-label text-label-md tabular-nums">{{ x.n }} {{ x.n === 1 ? 'Einsatz' : 'Einsätze' }}</span>
          </li>
        </ul>
      </section>

      <button type="button" class="inline-flex items-center justify-center gap-2 rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-5 py-2.5 font-label text-label-lg hover:bg-light-surface-container-low" @click="logout">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>Abmelden
      </button>
    </main>

    <dialog
      ref="dialog" aria-labelledby="req-title"
      class="m-auto w-[calc(100%-2rem)] max-w-md rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
      @click="ev => ev.target === dialog && dialog?.close()"
    >
      <form class="flex flex-col gap-4 p-5" @submit.prevent="sendRequest">
        <header class="flex items-start justify-between gap-3">
          <div>
            <h2 id="req-title" class="font-headline text-headline-md">Anfragen</h2>
            <p class="text-body-sm text-light-on-surface-variant">Was kannst du zusätzlich?</p>
          </div>
          <button type="button" aria-label="Dialog schließen" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low hover:bg-light-surface-container" @click="dialog?.close()">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
          </button>
        </header>
        <fieldset class="flex flex-col gap-2">
          <legend class="sr-only">Rolle oder Schulung</legend>
          <label
            v-for="(q, i) in options" :key="`${q.kind}-${q.value}`"
            class="flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 text-body-md transition-colors"
            :class="choice === i ? 'border-ink-navy bg-light-surface-container-low' : 'border-light-outline-variant/60 hover:bg-light-surface-container-low'"
          >
            <input v-model="choice" type="radio" name="qual" :value="i" class="accent-ink-navy">
            <span class="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">{{ q.kind === 'role' ? roleIcon[q.value] : 'verified' }}</span>
            {{ q.kind === 'role' ? roleLabel[q.value] : trainingLabel[q.value] }}
            <span class="ml-auto font-label text-label-sm text-light-on-surface-variant">{{ q.kind === 'role' ? 'Rolle' : 'Schulung' }}</span>
          </label>
        </fieldset>
        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Erfahrung oder Nachweis (optional)</span>
          <textarea v-model="note" rows="3" placeholder="z. B. 2 Saisonen Hotelbar, Zertifikat bringe ich mit" class="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30" />
        </label>
        <button type="submit" :disabled="busy > 0" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-40">Anfrage senden</button>
      </form>
    </dialog>
  </template>
</template>
