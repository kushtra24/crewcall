<script setup lang="ts">
import type { Invitation } from '#shared/types/crewcall'
import type { Tone } from '~/components/StatusPill.vue'

definePageMeta({ layout: 'student' })

const { me, meId } = useMe()
const { invitations, shifts, event, venue, filled, respond } = useCrew()
if (!me.value) navigateTo('/app/login', { replace: true })

const today = new Date().toLocaleDateString('de-AT', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
const hours = (start: string, end: string) => (new Date(end).getTime() - new Date(start).getTime()) / 3_600_000
const fmtHours = (h: number) => `${h.toLocaleString('de-AT', { maximumFractionDigits: 1 })} Std.`

const mine = computed(() => invitations.value
  .filter(i => i.studentId === me.value?.id)
  .map((i) => {
    const sh = shifts.find(x => x.id === i.shiftId)!
    const e = event(sh.eventId)
    return { i, sh, e, v: venue(e.venueId), h: hours(sh.start, sh.end), free: sh.places - filled(sh) }
  })
  .sort((a, b) => a.sh.start.localeCompare(b.sh.start)))
const open = computed(() => mine.value.filter(m => m.i.status === 'invited'))
const confirmed = computed(() => mine.value.filter(m => m.i.status === 'accepted'))
// Shifts that filled up before this person answered: the bot tells them, so the app does too.
const missed = computed(() => mine.value.filter(m => m.i.status === 'full'))

const expanded = ref(new Set<string>())
const toggle = (id: string) => expanded.value.has(id) ? expanded.value.delete(id) : expanded.value.add(id)

const notice = ref<{ tone: Tone, text: string }>()
// full class names, so Tailwind finds them
const noticeClass: Record<Tone, string> = {
  confirmed: 'bg-status-confirmed-bg text-on-status-confirmed-bg',
  invited: 'bg-status-invited-bg text-on-status-invited-bg',
  cancelled: 'bg-status-cancelled-bg text-on-status-cancelled-bg',
  pending: 'bg-status-pending-bg text-on-status-pending-bg',
}
function answer(m: { i: Invitation, sh: typeof shifts[number], e: { name: string } }, accept: boolean) {
  respond(m.sh, m.i.studentId, accept)
  const status = invitations.value.find(i => i.id === m.i.id)!.status
  notice.value = status === 'accepted' ? { tone: 'confirmed', text: `Du bist dabei: ${m.e.name}. Details findest du unten.` }
    : status === 'full' ? { tone: 'cancelled', text: `Leider zu spät: ${m.e.name} ist schon voll besetzt.` }
      : { tone: 'pending', text: 'Abgelehnt. Danke für die schnelle Rückmeldung!' }
}
</script>

<template>
  <template v-if="me">
    <header class="flex items-center justify-between gap-3 px-5 pb-4 pt-6">
      <div class="flex flex-col gap-0.5">
        <div class="flex items-center gap-2">
          <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ink-navy text-on-ink-navy" aria-hidden="true">
            <span class="material-symbols-outlined text-[14px]">bolt</span>
          </span>
          <span class="font-label text-label-sm text-light-on-surface-variant">Crewcall</span>
        </div>
        <h1 class="text-balance font-headline text-display-lg-mobile">Hallo {{ me.firstName }}</h1>
        <p class="text-body-sm text-light-on-surface-variant tabular-nums">{{ today }} · {{ me.city }}</p>
      </div>
      <button
        type="button" :title="`${me.firstName} ${me.lastName} · Abmelden`" :aria-label="`${me.firstName} ${me.lastName} abmelden`"
        class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-light-outline-variant/40 bg-light-surface-container-lowest font-title text-title-sm shadow-[0_2px_14px_rgba(15,23,42,0.04)] hover:bg-light-surface-container-low"
        @click="meId = null; navigateTo('/app/login')"
      >
        {{ me.firstName[0] }}{{ me.lastName[0] }}
      </button>
    </header>

    <main class="flex flex-1 flex-col gap-7 px-5">
      <p v-if="notice" role="status" class="flex items-start gap-2 rounded-md p-3 text-body-sm" :class="noticeClass[notice.tone]">
        <span class="flex-1">{{ notice.text }}</span>
        <button type="button" aria-label="Hinweis schließen" class="material-symbols-outlined text-[18px]" @click="notice = undefined">close</button>
      </p>

      <section aria-labelledby="h-invites" class="flex flex-col gap-3.5">
        <div class="flex items-center justify-between gap-2">
          <h2 id="h-invites" class="font-headline text-headline-md">Neue Einladungen</h2>
          <span v-if="open.length" class="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-ink-navy px-2 font-label text-label-sm text-on-ink-navy tabular-nums">{{ open.length }}</span>
        </div>

        <div v-if="!open.length" class="flex flex-col items-center gap-1.5 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 text-center">
          <span class="material-symbols-outlined text-[24px] text-light-on-surface-variant" aria-hidden="true">mark_email_read</span>
          <p class="font-title text-title-sm">Alle Einladungen beantwortet</p>
          <p class="text-body-sm text-light-on-surface-variant">Neue Anfragen kommen per Telegram und erscheinen auch hier.</p>
        </div>

        <TransitionGroup name="card" tag="div" class="flex flex-col gap-4">
          <article v-for="m in open" :key="m.i.id" class="flex flex-col gap-4 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
            <header class="flex items-start justify-between gap-3">
              <div class="flex flex-col gap-1">
                <span class="inline-flex items-center gap-1.5 self-start rounded-full bg-light-secondary-container px-2.5 py-0.5 font-label text-label-sm text-light-on-secondary-container">
                  <span class="material-symbols-outlined text-[14px]" aria-hidden="true">{{ roleIcon[m.sh.role] }}</span>{{ roleLabel[m.sh.role] }}
                </span>
                <h3 class="text-balance font-title text-title-md">{{ m.e.name }}</h3>
                <p class="flex items-center gap-1.5 text-body-sm text-light-on-surface-variant">
                  <span class="material-symbols-outlined text-[16px]" aria-hidden="true">location_on</span>{{ m.v.name }} · {{ m.v.city }}
                </p>
              </div>
              <StatusPill tone="invited" :label="m.free === 1 ? 'noch 1 Platz frei' : `noch ${m.free} Plätze frei`" />
            </header>

            <div class="grid grid-cols-2 gap-2.5 rounded-md bg-light-surface-container-low p-3">
              <div class="flex flex-col gap-0.5">
                <span class="font-label text-label-sm text-light-on-surface-variant">Datum &amp; Zeit</span>
                <span class="text-body-sm tabular-nums">{{ fmtWeekday(m.sh.start) }}, {{ fmtDate(m.sh.start) }}</span>
                <span class="font-mono text-label-md text-light-on-surface-variant tabular-nums">{{ fmtTime(m.sh.start) }}–{{ fmtTime(m.sh.end) }}</span>
              </div>
              <div class="flex flex-col items-end gap-0.5 text-right">
                <span class="font-label text-label-sm text-light-on-surface-variant">Stundenlohn</span>
                <span class="font-title text-title-md tabular-nums">{{ fmtEuro(m.sh.hourlyPay) }} / Std.</span>
                <span class="text-body-sm text-light-on-surface-variant tabular-nums">{{ fmtHours(m.h) }} · ≈ {{ fmtEuro(m.h * m.sh.hourlyPay) }}</span>
              </div>
            </div>

            <dl v-if="expanded.has(m.i.id)" class="flex flex-col gap-2.5 text-body-sm">
              <div><dt class="font-label text-label-sm text-light-on-surface-variant">Adresse</dt><dd>{{ m.v.address }}</dd></div>
              <div><dt class="font-label text-label-sm text-light-on-surface-variant">Treffpunkt</dt><dd>{{ m.e.meetingPoint }}</dd></div>
              <div><dt class="font-label text-label-sm text-light-on-surface-variant">Dresscode</dt><dd>{{ m.e.dresscode }}</dd></div>
            </dl>

            <footer class="flex items-center justify-between gap-2 pt-1">
              <button type="button" :aria-expanded="expanded.has(m.i.id)" class="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low px-3 py-1.5 font-label text-label-md hover:bg-light-surface-container" @click="toggle(m.i.id)">
                Details<span class="material-symbols-outlined text-[16px]" aria-hidden="true">{{ expanded.has(m.i.id) ? 'expand_less' : 'expand_more' }}</span>
              </button>
              <div class="flex items-center gap-2">
                <button type="button" class="rounded-full border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-1.5 font-label text-label-md hover:bg-light-surface-container-low" @click="answer(m, false)">Ablehnen</button>
                <button type="button" class="rounded-full bg-ink-navy px-4 py-1.5 font-label text-label-md text-on-ink-navy shadow-sm hover:bg-light-primary active:scale-[0.98]" @click="answer(m, true)">Annehmen</button>
              </div>
            </footer>
          </article>
        </TransitionGroup>
      </section>

      <section aria-labelledby="h-confirmed" class="flex flex-col gap-3.5">
        <div class="flex items-center justify-between gap-2">
          <h2 id="h-confirmed" class="font-headline text-headline-md">Bestätigte Schichten</h2>
          <span class="font-label text-label-sm text-light-on-surface-variant tabular-nums">{{ confirmed.length }} {{ confirmed.length === 1 ? 'Schicht' : 'Schichten' }}</span>
        </div>
        <p v-if="!confirmed.length" class="text-body-sm text-light-on-surface-variant">Noch keine. Sobald du eine Einladung annimmst, steht sie hier.</p>
        <TransitionGroup name="card" tag="div" class="flex flex-col gap-3">
          <article v-for="m in confirmed" :key="m.i.id" class="flex flex-col gap-2.5 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-4 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
            <div class="flex items-start justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <h3 class="font-title text-title-sm">{{ m.e.name }}</h3>
                <p class="text-body-sm text-light-on-surface-variant">{{ m.v.name }} · {{ roleLabel[m.sh.role] }}</p>
              </div>
              <StatusPill tone="confirmed" label="Bestätigt" />
            </div>
            <p class="text-body-sm text-light-on-surface-variant">
              <span class="font-label text-label-sm text-light-on-surface">Treffpunkt:</span> {{ m.e.meetingPoint }}
            </p>
            <div class="flex items-center justify-between gap-2 border-t border-light-outline-variant/30 pt-2">
              <span class="font-mono text-label-md text-light-on-surface-variant tabular-nums">{{ fmtDate(m.sh.start) }} · {{ fmtTime(m.sh.start) }}–{{ fmtTime(m.sh.end) }}</span>
              <span class="font-label text-label-md tabular-nums">{{ fmtEuro(m.sh.hourlyPay) }} / Std.</span>
            </div>
          </article>
        </TransitionGroup>
      </section>

      <section v-if="missed.length" aria-labelledby="h-missed" class="flex flex-col gap-2">
        <h2 id="h-missed" class="font-label text-label-md text-light-on-surface-variant">Schon voll besetzt</h2>
        <p v-for="m in missed" :key="m.i.id" class="flex justify-between gap-2 rounded-md bg-light-surface-container-low/70 px-3 py-2 text-body-sm text-light-on-surface-variant">
          <span class="truncate">{{ m.e.name }} · {{ roleLabel[m.sh.role] }}</span>
          <span class="shrink-0 tabular-nums">{{ fmtDate(m.sh.start) }}</span>
        </p>
      </section>
    </main>
  </template>
</template>

<style scoped>
.card-enter-active, .card-leave-active { transition: all 220ms cubic-bezier(0.2, 0, 0, 1); }
.card-enter-from, .card-leave-to { opacity: 0; transform: translateY(8px); }
.card-leave-active { position: absolute; width: calc(100% - 2.5rem); }
</style>
