<script setup lang="ts">
import type { AskAnswer } from '#shared/utils/ask'
import { askDemo } from '#shared/utils/ask'

// KI-Suche, demo: answers come from a simple lookup in the app's data (shared/utils/ask.ts), not from an AI.
// Saved answers stay in this browser only. ponytail: localStorage; per planner in the database once logins exist.
const { students, events, shifts, invitations, venues } = useCrew()

interface Saved extends AskAnswer { id: string, question: string, at: string }
const KEY = 'crewcall-ki-suche'
const saved = ref<Saved[]>(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
watch(saved, list => localStorage.setItem(KEY, JSON.stringify(list)), { deep: true })

const question = ref('')
const thinking = ref(false)
const examples = ['Wo arbeitet Lena Gruber gerade?', 'Welche Einladungen hat Lena Gruber offen?', 'Wie voll ist die Hochzeit Familie Lechner?']

async function ask() {
  const q = question.value.trim()
  if (!q) return
  thinking.value = true
  await new Promise(r => setTimeout(r, 700)) // feels like an answer being prepared
  const now = new Date().toLocaleString('sv-SE').replace(' ', 'T').slice(0, 16)
  saved.value.unshift({ id: `${Date.now()}-${Math.random()}`, question: q, at: new Date().toISOString(), ...askDemo(q, { students, events, shifts, invitations: invitations.value, venues }, now) })
  question.value = ''
  thinking.value = false
}
const remove = (id: string) => (saved.value = saved.value.filter(s => s.id !== id))
</script>

<template>
  <main class="mx-auto flex w-full max-w-3xl flex-col gap-6 px-6 py-8 lg:px-8">
    <header class="flex flex-col gap-1">
      <h1 class="flex items-center gap-3 font-headline text-display-lg-mobile md:text-display-lg">
        KI-Suche
        <span class="rounded-full bg-status-invited-bg px-2.5 py-0.5 font-label text-label-md text-on-status-invited-bg">Demo</span>
      </h1>
      <p class="text-body-md text-light-on-surface-variant">Frag einfach in normaler Sprache, was in Crewcall steht: Personen, Schichten, Einladungen, Events.</p>
    </header>

    <p role="note" class="flex items-start gap-2.5 rounded-md border border-status-invited/30 bg-status-invited-bg px-4 py-3 text-body-sm text-on-status-invited-bg">
      <span class="material-symbols-outlined text-[20px]" aria-hidden="true">science</span>
      <span>
        <strong class="font-medium">Demo-Vorschau: keine echte KI.</strong>
        Die Antworten kommen aus einer einfachen Suche in den App-Daten und verstehen nur Fragen zu Personen (mit Namen) und Events.
        Gespeicherte Antworten bleiben nur in diesem Browser.
      </span>
    </p>

    <form class="flex flex-col gap-3" @submit.prevent="ask">
      <label class="relative">
        <span class="sr-only">Frage an die KI-Suche</span>
        <span class="material-symbols-outlined pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[22px] text-light-on-surface-variant" aria-hidden="true">auto_awesome</span>
        <input
          v-model="question" :disabled="thinking" placeholder="z. B. Wo arbeitet Lena Gruber gerade?"
          class="w-full rounded-full border border-light-outline-variant bg-light-surface-container-lowest py-3.5 pl-12 pr-28 text-body-lg shadow-sm focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30"
        >
        <button type="submit" :disabled="thinking || !question.trim()" class="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-ink-navy px-4 py-2 font-label text-label-md text-on-ink-navy hover:bg-light-primary disabled:opacity-40">Fragen</button>
      </label>
      <div class="flex flex-wrap gap-2">
        <button
          v-for="ex in examples" :key="ex" type="button"
          class="rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-3 py-1.5 text-body-sm text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface"
          @click="question = ex; ask()"
        >
          {{ ex }}
        </button>
      </div>
    </form>

    <p v-if="thinking" class="flex items-center gap-2 text-body-md text-light-on-surface-variant" aria-live="polite">
      <span class="h-2 w-2 animate-pulse rounded-full bg-light-primary" aria-hidden="true" />Suche in den Daten …
    </p>

    <section aria-labelledby="saved-title" class="flex flex-col gap-3">
      <div class="flex items-center justify-between gap-2">
        <h2 id="saved-title" class="font-title text-title-md">Gespeicherte Antworten</h2>
        <button v-if="saved.length" type="button" class="font-label text-label-md text-status-cancelled hover:underline" @click="saved = []">Alle löschen</button>
      </div>
      <p v-if="!saved.length" class="rounded-lg border border-dashed border-light-outline-variant px-4 py-8 text-center text-body-md text-light-on-surface-variant">
        Noch keine Fragen. Antworten werden hier automatisch gespeichert.
      </p>
      <article v-for="a in saved" :key="a.id" class="flex flex-col gap-3 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-5 shadow-[0_2px_14px_rgba(15,23,42,0.04)]">
        <header class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <p class="font-title text-title-sm">{{ a.question }}</p>
            <p class="text-body-sm text-light-on-surface-variant tabular-nums">{{ fmtDate(a.at) }}, {{ new Date(a.at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' }) }} · Stand dieser Antwort</p>
          </div>
          <button type="button" :aria-label="`Antwort „${a.question}“ löschen`" title="Löschen" class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-light-on-surface-variant hover:bg-status-cancelled-bg hover:text-status-cancelled" @click="remove(a.id)">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">delete</span>
          </button>
        </header>
        <div v-for="(b, n) in a.blocks" :key="n" class="flex flex-col gap-1 text-body-md">
          <p v-if="b.title" class="font-medium">{{ b.title }}</p>
          <p v-for="(l, k) in b.lines" :key="k" class="text-light-on-surface-variant">{{ l }}</p>
        </div>
        <div v-if="a.links.length" class="flex flex-wrap gap-2 border-t border-light-outline-variant/30 pt-3">
          <NuxtLink v-for="l in a.links" :key="l.to" :to="l.to" class="inline-flex items-center gap-1 rounded-full bg-light-surface-container-low px-3 py-1 font-label text-label-md text-light-primary hover:bg-light-surface-container">
            {{ l.label }}<span class="material-symbols-outlined text-[16px]" aria-hidden="true">arrow_forward</span>
          </NuxtLink>
        </div>
      </article>
    </section>
  </main>
</template>
