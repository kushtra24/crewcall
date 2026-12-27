<script setup lang="ts">
// "Mit KI anlegen": design preview only. Nothing is recorded, uploaded, sent to an AI or saved.
// Live, the input would go to a language model that returns an event draft with its shifts, for the planner to check.
const emit = defineEmits<{ manual: [] }>()

type Source = 'voice' | 'file' | 'text'
const source = ref<Source>('text')
const listening = ref(false)
const fileName = ref('')
const text = ref('')
const shown = ref(false)

const sources: { key: Source, icon: string, label: string }[] = [
  { key: 'voice', icon: 'mic', label: 'Sprechen' },
  { key: 'file', icon: 'upload_file', label: 'Datei hochladen' },
  { key: 'text', icon: 'edit_note', label: 'Text eingeben' },
]

// Fixed example of what a draft would look like; not derived from the input.
const example = {
  name: 'Hochzeit Familie Berger',
  when: 'Sa, 14.06. · ca. 120 Gäste',
  venue: 'Schlosssaal Leopold, Salzburg',
  dresscode: 'Komplett schwarz, geschlossene Schuhe',
  meetingPoint: 'Hintereingang, 30 Minuten vor Schichtbeginn',
  shifts: [
    { role: 'Service', count: 6, time: '17:00–01:00', note: 'Hygieneschulung' },
    { role: 'Bar', count: 2, time: '18:00–01:00', note: 'Barschulung' },
    { role: 'Küche', count: 2, time: '15:00–23:00', note: '' },
  ],
}

function pick(s: Source) {
  source.value = s
  listening.value = false
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <p role="note" class="flex items-start gap-2.5 rounded-md border border-status-invited/30 bg-status-invited-bg px-3.5 py-3 text-body-sm text-on-status-invited-bg">
      <span class="material-symbols-outlined text-[20px]" aria-hidden="true">science</span>
      <span>
        <strong class="font-medium">Demo-Vorschau: noch nicht funktionsfähig.</strong>
        So soll das Anlegen mit KI später aussehen. Es wird nichts aufgenommen, hochgeladen, an eine KI geschickt oder gespeichert.
      </span>
    </p>

    <p class="text-body-md text-light-on-surface-variant">
      Gib die Anfrage so weiter, wie sie vom Kunden kommt, auf Deutsch oder Englisch. Crewcall macht daraus das Event und alle Schichten zum Prüfen.
    </p>

    <div role="radiogroup" aria-label="Eingabe" class="grid grid-cols-3 gap-2">
      <button
        v-for="s in sources" :key="s.key" type="button" role="radio" :aria-checked="source === s.key"
        class="flex flex-col items-center gap-1 rounded-md border px-2 py-3 font-label text-label-md transition-colors"
        :class="source === s.key ? 'border-ink-navy bg-ink-navy text-on-ink-navy' : 'border-light-outline-variant/60 hover:bg-light-surface-container-low'"
        @click="pick(s.key)"
      >
        <span class="material-symbols-outlined text-[22px]" aria-hidden="true">{{ s.icon }}</span>{{ s.label }}
      </button>
    </div>

    <div v-if="source === 'voice'" class="flex flex-col items-center gap-3 rounded-md bg-light-surface-container-low/60 px-4 py-6">
      <button
        type="button" :aria-pressed="listening" :aria-label="listening ? 'Zuhören beenden' : 'Sprechen starten'"
        class="relative flex h-16 w-16 items-center justify-center rounded-full text-white shadow-md transition-colors"
        :class="listening ? 'bg-status-cancelled' : 'bg-ink-navy hover:bg-light-primary'"
        @click="listening = !listening"
      >
        <span v-if="listening" class="absolute inset-0 animate-ping rounded-full bg-status-cancelled/40" aria-hidden="true" />
        <span class="material-symbols-outlined relative text-[30px]" aria-hidden="true">{{ listening ? 'stop' : 'mic' }}</span>
      </button>
      <p class="text-center text-body-sm text-light-on-surface-variant" aria-live="polite">
        {{ listening ? 'Hört zu … (Demo: es wird nichts aufgenommen)' : 'Tippen und das Event einfach erzählen.' }}
      </p>
    </div>

    <label v-else-if="source === 'file'" class="flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed border-light-outline-variant px-4 py-6 text-center hover:bg-light-surface-container-low/60">
      <span class="material-symbols-outlined text-[30px] text-light-on-surface-variant" aria-hidden="true">upload_file</span>
      <span class="font-label text-label-lg">{{ fileName || 'Anfrage, Angebot oder E-Mail auswählen' }}</span>
      <span class="text-body-sm text-light-on-surface-variant">{{ fileName ? 'Demo: die Datei wird nicht hochgeladen oder gelesen.' : 'PDF, Word, E-Mail oder Foto' }}</span>
      <input type="file" class="sr-only" accept=".pdf,.doc,.docx,.eml,.msg,.txt,image/*" @change="ev => (fileName = (ev.target as HTMLInputElement).files?.[0]?.name ?? '')">
    </label>

    <label v-else class="flex flex-col gap-1.5">
      <span class="sr-only">Beschreibung des Events</span>
      <textarea
        v-model="text" rows="5"
        placeholder="z. B.: Hochzeit Familie Berger am 14. Juni im Schlosssaal Leopold, ca. 120 Gäste. Wir brauchen 6 Leute im Service von 17 bis 1 Uhr, 2 an der Bar ab 18 Uhr und 2 in der Küche ab 15 Uhr. Dresscode komplett schwarz."
        class="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30"
      />
    </label>

    <button type="button" class="inline-flex items-center justify-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary" @click="shown = true">
      <span class="material-symbols-outlined text-[18px]" aria-hidden="true">auto_awesome</span>Event und Schichten erstellen
    </button>

    <section v-if="shown" aria-labelledby="ai-example-title" class="flex flex-col gap-3 rounded-md border border-light-outline-variant/50 p-4">
      <div class="flex items-start justify-between gap-2">
        <h3 id="ai-example-title" class="font-title text-title-sm">So sähe der Vorschlag aus</h3>
        <span class="shrink-0 rounded-full bg-status-invited-bg px-2 py-0.5 font-label text-label-sm text-on-status-invited-bg">Beispiel, nicht aus deiner Eingabe</span>
      </div>
      <dl class="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-body-sm">
        <dt class="text-light-on-surface-variant">Event</dt><dd class="font-medium">{{ example.name }}</dd>
        <dt class="text-light-on-surface-variant">Wann</dt><dd>{{ example.when }}</dd>
        <dt class="text-light-on-surface-variant">Location</dt><dd>{{ example.venue }}</dd>
        <dt class="text-light-on-surface-variant">Dresscode</dt><dd>{{ example.dresscode }}</dd>
        <dt class="text-light-on-surface-variant">Treffpunkt</dt><dd>{{ example.meetingPoint }}</dd>
      </dl>
      <ul class="flex flex-col gap-1.5" aria-label="Schichten">
        <li v-for="s in example.shifts" :key="s.role" class="flex items-center justify-between gap-2 rounded-md bg-light-surface-container-low/60 px-3 py-2 text-body-sm">
          <span><strong class="font-medium">{{ s.count }} × {{ s.role }}</strong> · <span class="tabular-nums">{{ s.time }}</span></span>
          <span v-if="s.note" class="text-light-on-surface-variant">{{ s.note }}</span>
        </li>
      </ul>
      <div class="flex flex-wrap justify-end gap-2 border-t border-light-outline-variant/30 pt-3">
        <button type="button" class="rounded-full border border-light-outline-variant px-4 py-2 font-label text-label-md hover:bg-light-surface-container-low" @click="emit('manual')">Selbst ausfüllen</button>
        <button type="button" disabled title="In der Demo nicht aktiv" class="rounded-full bg-ink-navy px-4 py-2 font-label text-label-md text-on-ink-navy opacity-40">Übernehmen und anlegen</button>
      </div>
    </section>
  </div>
</template>
