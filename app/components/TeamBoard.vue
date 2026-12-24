<script setup lang="ts">
import type { Invitation, OnSiteStatus, Shift } from '#shared/types/crewcall'

const props = defineProps<{ shift: Shift, now: number }>()
const emit = defineEmits<{ replace: [] }>()
const openId = defineModel<string>('openId')

const { invitations, students, setOnSite, withdraw, simulateShiftStart, event } = useCrew()
const demo = computed(() => !!event(props.shift.eventId).demo)

const row = (i: Invitation) => ({ i, s: students.find(st => st.id === i.studentId)! })
const team = computed(() => invitations.value
  .filter(i => i.shiftId === props.shift.id && i.status === 'accepted')
  .map(row)
  .sort((a, b) => a.s.lastName.localeCompare(b.s.lastName)))
const dropped = computed(() => invitations.value.filter(i => i.shiftId === props.shift.id && i.status === 'withdrawn').map(row))

const stateOf = (i: Invitation) => onSiteLabel[i.onSite?.status ?? 'zugesagt']
const summary = computed(() => {
  const n = (st: OnSiteStatus) => team.value.filter(x => x.i.onSite?.status === st).length
  return [
    { label: 'im Einsatz', n: n('arbeitet') },
    { label: 'am Treffpunkt', n: n('angekommen') },
    { label: 'unterwegs', n: n('unterwegs') },
    { label: 'verspätet', n: n('verspaetet') },
  ].filter(x => x.n)
})

// Planner sets a status after a phone call; same states the Telegram buttons send.
const manual: { status: OnSiteStatus, label: string }[] = [
  { status: 'unterwegs', label: 'Unterwegs' },
  { status: 'verspaetet', label: 'Verspätet' },
  { status: 'angekommen', label: 'Angekommen' },
  { status: 'arbeitet', label: 'Im Einsatz' },
]
const reason = ref('')
// How many people who got "full" were just offered the freed place again
const reoffered = ref<number>()
async function dropOut(i: Invitation) {
  reoffered.value = await withdraw(i, reason.value.trim() || 'Absage telefonisch')
  reason.value = ''
  openId.value = undefined
}
</script>

<template>
  <div class="flex flex-col gap-4 p-5">
    <div v-if="dropped.length" role="alert" class="flex flex-col gap-3 rounded-md border border-status-cancelled/30 bg-status-cancelled-bg p-4 text-on-status-cancelled-bg">
      <div class="flex items-start gap-2.5">
        <span class="material-symbols-outlined text-[20px]" aria-hidden="true">person_off</span>
        <div class="flex-1">
          <p class="font-title text-title-sm">{{ dropped.length === 1 ? 'Kurzfristige Absage' : `${dropped.length} kurzfristige Absagen` }}</p>
          <p v-for="d in dropped" :key="d.i.id" class="text-body-sm">
            {{ d.s.firstName }} {{ d.s.lastName }}: {{ d.i.withdrawnReason }} · {{ fmtAgo(d.i.respondedAt!, now) }}
          </p>
          <p v-if="reoffered" class="mt-1 flex items-center gap-1.5 text-body-sm font-medium">
            <span class="material-symbols-outlined text-[16px]" aria-hidden="true">campaign</span>
            Platz frei geworden: automatisch {{ reoffered === 1 ? '1 Person' : `${reoffered} Personen` }} mit „Voll“ erneut angeboten. Wer zuerst zusagt, bekommt ihn.
          </p>
        </div>
      </div>
      <button type="button" class="inline-flex items-center justify-center gap-1.5 self-start rounded-full bg-ink-navy px-4 py-2 font-label text-label-md text-on-ink-navy hover:bg-light-primary" @click="emit('replace')">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person_search</span>Ersatz finden
      </button>
    </div>

    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-body-sm text-light-on-surface-variant tabular-nums">
        <template v-if="summary.length">{{ summary.map(x => `${x.n} ${x.label}`).join(' · ') }}</template>
        <template v-else>Noch keine Rückmeldungen vom Einsatztag.</template>
      </p>
      <button v-if="demo" type="button" class="inline-flex items-center gap-1.5 rounded-full border border-dashed border-light-outline px-3 py-1.5 font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container-low" title="Nur in der Demo: spielt Check-ins und eine Absage durch" @click="simulateShiftStart(shift)">
        <span class="material-symbols-outlined text-[16px]" aria-hidden="true">play_circle</span>Demo: Schichtbeginn simulieren
      </button>
    </div>

    <p v-if="!team.length" class="py-8 text-center text-body-md text-light-on-surface-variant">Noch niemand bestätigt.</p>
    <ul class="flex flex-col gap-2">
      <li v-for="x in team" :key="x.i.id" class="rounded-md border border-light-outline-variant/40">
        <button
          type="button" :aria-expanded="openId === x.i.id" :aria-controls="`team-${x.i.id}`"
          class="flex w-full items-center gap-3 px-3.5 py-3 text-left hover:bg-light-surface-container-low/60"
          @click="openId = openId === x.i.id ? undefined : x.i.id"
        >
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-on-primary-container font-label text-label-md text-light-primary-container">{{ x.s.firstName[0] }}{{ x.s.lastName[0] }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-title text-title-sm">{{ x.s.firstName }} {{ x.s.lastName }}</span>
            <span class="block text-body-sm text-light-on-surface-variant tabular-nums">
              {{ x.i.onSite ? `seit ${fmtTime(new Date(x.i.onSite.at).toLocaleString('sv-SE'))} Uhr` : `zugesagt ${fmtAgo(x.i.respondedAt ?? x.i.sentAt, now)}` }}
            </span>
          </span>
          <StatusPill :tone="stateOf(x.i).tone" :label="x.i.onSite?.status === 'verspaetet' && x.i.onSite.lateMinutes ? `Verspätet ~${x.i.onSite.lateMinutes} Min.` : stateOf(x.i).label" />
          <span class="material-symbols-outlined text-[20px] text-light-on-surface-variant" aria-hidden="true">{{ openId === x.i.id ? 'expand_less' : 'expand_more' }}</span>
        </button>

        <div v-if="openId === x.i.id" :id="`team-${x.i.id}`" class="flex flex-col gap-3 border-t border-light-outline-variant/30 px-3.5 py-3 text-body-sm">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
            <a :href="`tel:${fakePhone(x.s).replace(/\s/g, '')}`" class="inline-flex items-center gap-1.5 font-label text-label-md text-light-primary hover:underline">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">call</span>{{ fakePhone(x.s) }}
            </a>
            <span class="inline-flex items-center gap-1.5" :class="x.s.telegramConnected ? 'text-status-confirmed' : 'text-light-on-surface-variant'">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">send</span>{{ x.s.telegramConnected ? 'Telegram verbunden' : 'Kein Telegram' }}
            </span>
            <NuxtLink :to="{ path: '/personal', query: { person: x.s.id } }" class="ml-auto inline-flex items-center gap-1 font-label text-label-md text-light-primary hover:underline">
              Profil öffnen<span class="material-symbols-outlined text-[16px]" aria-hidden="true">open_in_new</span>
            </NuxtLink>
          </div>

          <div class="flex flex-col gap-1.5">
            <span class="font-label text-label-sm text-light-on-surface-variant">Status setzen (z. B. nach einem Anruf)</span>
            <div class="flex flex-wrap gap-1.5" role="group" :aria-label="`Status von ${x.s.firstName}`">
              <button
                v-for="m in manual" :key="m.status" type="button" :aria-pressed="x.i.onSite?.status === m.status"
                class="rounded-full border px-3 py-1 font-label text-label-sm transition-colors"
                :class="x.i.onSite?.status === m.status ? 'border-ink-navy bg-ink-navy text-on-ink-navy' : 'border-light-outline-variant/60 hover:bg-light-surface-container-low'"
                @click="setOnSite(x.i, m.status, m.status === 'verspaetet' ? 15 : undefined)"
              >
                {{ m.label }}
              </button>
            </div>
          </div>

          <form class="flex flex-wrap items-center gap-2 border-t border-light-outline-variant/30 pt-3" @submit.prevent="dropOut(x.i)">
            <input v-model="reason" :aria-label="`Grund für die Absage von ${x.s.firstName}`" placeholder="Grund, z. B. krank" class="min-w-40 flex-1 rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-3.5 py-1.5 text-body-sm focus:outline-none focus:ring-2 focus:ring-light-primary/30">
            <button type="submit" class="inline-flex items-center gap-1.5 rounded-full border border-status-cancelled/40 px-3.5 py-1.5 font-label text-label-md text-status-cancelled hover:bg-status-cancelled-bg">
              <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person_off</span>Fällt aus
            </button>
          </form>
        </div>
      </li>
    </ul>
  </div>
</template>
