<script setup lang="ts">
import type { CrewEvent } from '#shared/types/crewcall'

// "Event anlegen" (then on to its shifts) and "Event bearbeiten" (the client stays fixed).
const { clients, team, venue, client, createEvent, updateEvent, busy } = useCrew()

const dialog = ref<HTMLDialogElement>()
const editing = ref<CrewEvent>()
const todayIso = new Date().toLocaleDateString('sv-SE')
const CLIENT_CONTACT = 'kunde'
const ME = 't1' // ponytail: the logged-in planner; comes from auth later
const blank = () => ({ name: '', clientId: '', venueId: '', date: todayIso, dresscode: '', meetingPoint: '', contactId: ME, contactText: '' })
const form = reactive(blank())

const clientOptions = computed(() => clients.map(c => ({ id: c.id, label: c.name, sub: [...new Set(c.venueIds.map(id => venue(id).city))].join(', ') })))
const clientVenues = computed(() => form.clientId ? client(form.clientId).venueIds.map(venue) : [])
// New client → its locations; with only one, pick it.
watch(() => form.clientId, () => {
  if (clientVenues.value.some(v => v.id === form.venueId)) return
  form.venueId = clientVenues.value.length === 1 ? clientVenues.value[0]!.id : ''
})
// "Vom Kunden": start from the contact stored on the client, if any.
watch(() => form.contactId, (id) => {
  const c = form.clientId ? client(form.clientId).contact : undefined
  if (id === CLIENT_CONTACT && !form.contactText && c) form.contactText = [`${c.name}${c.role ? `, ${c.role}` : ''}`, c.phone, c.email].filter(Boolean).join('\n')
})

// New events: fill in yourself, or (design preview, not functional) let AI draft the event and its shifts.
const mode = ref<'manual' | 'ai'>('manual')

function open(e?: CrewEvent, clientId?: string) {
  editing.value = e
  mode.value = 'manual'
  Object.assign(form, blank(), e
    ? {
        name: e.name, clientId: e.clientId, venueId: e.venueId, date: e.date, dresscode: e.dresscode, meetingPoint: e.meetingPoint,
        contactId: e.contact.kind === 'team' ? e.contact.memberId : CLIENT_CONTACT, contactText: e.contact.kind === 'client' ? e.contact.text : '',
      }
    : { clientId: clientId ?? '' })
  dialog.value?.showModal()
}
defineExpose({ open })

async function save() {
  const { contactId, contactText, clientId, ...rest } = form
  const input = {
    ...rest,
    clientId,
    name: form.name.trim(),
    contact: contactId === CLIENT_CONTACT ? { kind: 'client', text: contactText.trim() } as const : { kind: 'team', memberId: contactId } as const,
  }
  if (editing.value) {
    await updateEvent(editing.value.id, input)
    dialog.value?.close()
    return
  }
  const e = await createEvent(input)
  dialog.value?.close()
  navigateTo(`/events/${e.id}`)
}

const input = 'w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30'
</script>

<template>
  <dialog
    ref="dialog" aria-labelledby="event-dialog-title"
    class="m-auto max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
    @click="ev => ev.target === dialog && dialog?.close()"
  >
    <form class="flex flex-col gap-4 p-6" @submit.prevent="save">
      <header class="flex items-start justify-between gap-4">
        <div>
          <h2 id="event-dialog-title" class="font-headline text-headline-md">{{ editing ? 'Event bearbeiten' : 'Event anlegen' }}</h2>
          <p class="text-body-sm text-light-on-surface-variant">{{ editing ? 'Bestätigte Personen bekommen die Änderungen per Telegram.' : mode === 'ai' ? 'Event und Schichten in einem Schritt.' : 'Schichten fügst du im nächsten Schritt hinzu.' }}</p>
        </div>
        <button type="button" aria-label="Dialog schließen" class="flex h-9 w-9 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface" @click="dialog?.close()">
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
        </button>
      </header>

      <div v-if="!editing" role="tablist" aria-label="Wie anlegen" class="grid grid-cols-2 gap-1 rounded-full bg-light-surface-container-low p-1">
        <button
          v-for="t in ([['manual', 'edit', 'Selbst ausfüllen'], ['ai', 'auto_awesome', 'Mit KI anlegen']] as const)" :key="t[0]"
          type="button" role="tab" :aria-selected="mode === t[0]"
          class="inline-flex items-center justify-center gap-1.5 rounded-full px-3 py-2 font-label text-label-md transition-colors"
          :class="mode === t[0] ? 'bg-light-surface-container-lowest text-light-on-surface shadow-sm' : 'text-light-on-surface-variant hover:text-light-on-surface'"
          @click="mode = t[0]"
        >
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">{{ t[1] }}</span>{{ t[2] }}
          <span v-if="t[0] === 'ai'" class="rounded-full bg-status-invited-bg px-1.5 text-[10px] text-on-status-invited-bg">Demo</span>
        </button>
      </div>

      <EventAiDraft v-if="mode === 'ai'" @manual="mode = 'manual'" />

      <template v-else>
        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Name des Events</span>
          <input v-model="form.name" required placeholder="z. B. Sommerfest Firma Huber" :class="input">
        </label>

        <div class="grid grid-cols-[1fr_auto] gap-4">
          <SearchSelect v-if="!editing" v-model="form.clientId" label="Kunde" :options="clientOptions" placeholder="Kunde suchen" required invalid-text="Bitte einen Kunden aus der Liste wählen" />
          <div v-else class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Kunde</span>
            <span :class="input" class="bg-light-surface-container-low/60">{{ client(form.clientId).name }}</span>
          </div>
          <label class="flex flex-col gap-1.5">
            <span class="font-label text-label-md">Datum</span>
            <input v-model="form.date" type="date" :min="editing ? undefined : todayIso" required :class="input" class="tabular-nums">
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
          <button type="submit" :disabled="busy > 0" class="rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-40">{{ editing ? 'Änderungen speichern' : 'Weiter zu Schichten' }}</button>
        </footer>
      </template>
    </form>
  </dialog>
</template>
