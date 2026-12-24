<script setup lang="ts">
// Placeholder until the Kunden page is built. The data is ready for it: company and billing address are
// stored as street / PLZ / Ort (clients.company_city is indexed), so the list can filter by city and sort.
const { clients } = useCrew()
const clientDialog = ref<{ open: () => void }>()
</script>

<template>
  <main class="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-6 py-8 lg:px-8">
    <header class="flex flex-wrap items-end justify-between gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="font-headline text-display-lg-mobile md:text-display-lg">Kunden</h1>
        <p class="text-body-md text-light-on-surface-variant tabular-nums">{{ clients.length }} Kunden</p>
      </div>
      <button type="button" class="inline-flex items-center gap-2 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm transition-colors hover:bg-light-primary" @click="clientDialog?.open()">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">domain_add</span>
        Kunden hinzufügen
      </button>
    </header>

    <section class="flex flex-col items-center gap-3 rounded-lg border border-dashed border-light-outline-variant bg-light-surface-container-lowest px-6 py-16 text-center">
      <span class="material-symbols-outlined text-[40px] text-light-on-surface-variant" aria-hidden="true">domain</span>
      <h2 class="font-title text-title-lg">Kundenübersicht kommt bald</h2>
      <p class="max-w-md text-body-md text-light-on-surface-variant">
        Hier entsteht die Liste aller Kunden mit Suche, Filter nach Stadt und Sortierung, inklusive Firmen- und Rechnungsadresse, Ansprechperson und Einsatzorten.
      </p>
    </section>

    <ClientDialog ref="clientDialog" />
  </main>
</template>
