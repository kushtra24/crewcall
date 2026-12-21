<script setup lang="ts">
definePageMeta({ layout: 'student' })

const { meId } = useMe()
const { students, invitations } = useCrew()

// Demo login: offer the people who have something to answer, so the demo shows the interesting case.
const people = computed(() => students
  .map(s => ({
    s,
    open: invitations.value.filter(i => i.studentId === s.id && i.status === 'invited').length,
    confirmed: invitations.value.filter(i => i.studentId === s.id && i.status === 'accepted').length,
  }))
  .filter(p => p.open || p.confirmed)
  .sort((a, b) => b.open - a.open || b.confirmed - a.confirmed)
  .slice(0, 6))

function login(id: string) {
  meId.value = id
  navigateTo('/app')
}
</script>

<template>
  <main class="flex flex-1 flex-col justify-center gap-6 px-5 py-10">
    <header class="flex flex-col items-center gap-3 text-center">
      <span class="flex h-12 w-12 items-center justify-center rounded-md bg-ink-navy text-on-ink-navy shadow-sm">
        <span class="material-symbols-outlined text-[26px]" aria-hidden="true">bolt</span>
      </span>
      <h1 class="font-headline text-display-lg-mobile">Anmelden</h1>
      <p class="text-body-md text-light-on-surface-variant">
        In der echten App meldest du dich mit Telegram oder einem Link per E-Mail an. In der Demo wählst du eine Person aus dem Personalpool.
      </p>
    </header>

    <ul class="flex flex-col gap-2.5">
      <li v-for="p in people" :key="p.s.id">
        <button type="button" class="flex w-full items-center gap-3 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-3.5 text-left shadow-[0_2px_14px_rgba(15,23,42,0.04)] transition-colors hover:bg-light-surface-container-low" @click="login(p.s.id)">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-secondary-container font-title text-title-sm text-light-on-secondary-container">{{ p.s.firstName[0] }}{{ p.s.lastName[0] }}</span>
          <span class="min-w-0 flex-1">
            <span class="block font-title text-title-sm">{{ p.s.firstName }} {{ p.s.lastName }}</span>
            <span class="block text-body-sm text-light-on-surface-variant tabular-nums">
              {{ p.s.city }} · {{ p.open }} {{ p.open === 1 ? 'Einladung' : 'Einladungen' }} · {{ p.confirmed }} bestätigt
            </span>
          </span>
          <span class="material-symbols-outlined text-[20px] text-light-on-surface-variant" aria-hidden="true">chevron_right</span>
        </button>
      </li>
    </ul>
  </main>
</template>
