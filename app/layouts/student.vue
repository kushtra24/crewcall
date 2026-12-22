<script setup lang="ts">
const { crewError } = useCrew()
const route = useRoute()
const { me } = useMe()
const nav = [
  { to: '/app', icon: 'event_available', label: 'Schichten' },
  { to: '/app/verfuegbarkeit', icon: 'calendar_month', label: 'Verfügbarkeit' },
  { to: '/app/profil', icon: 'person', label: 'Profil' },
]
</script>

<template>
  <div class="min-h-screen bg-gradient-to-br from-ambient-sky/40 via-light-surface to-light-surface font-body text-light-on-surface antialiased">
    <!-- Demo only: lets the presenter jump between the two views. -->
    <p class="flex items-center justify-center gap-2 bg-status-invited-bg px-4 py-1.5 text-center font-label text-label-sm text-on-status-invited-bg">
      Demo · Ansicht für Studierende
      <NuxtLink to="/" class="underline underline-offset-2">Zur Disponenten-Ansicht</NuxtLink>
    </p>

    <div class="mx-auto flex min-h-screen max-w-md flex-col" :class="{ 'pb-24': me }">
      <p v-if="crewError" role="alert" class="sticky top-0 z-40 flex items-center gap-2 bg-status-cancelled-bg px-5 py-2.5 text-body-sm text-on-status-cancelled-bg">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
        <span class="flex-1">Nicht gespeichert: {{ crewError }}</span>
        <button type="button" aria-label="Meldung schließen" class="material-symbols-outlined text-[18px]" @click="crewError = undefined">close</button>
      </p>
      <slot />
    </div>

    <nav v-if="me && !route.meta.hideNav" aria-label="Hauptnavigation" class="fixed inset-x-0 bottom-0 z-30 border-t border-light-outline-variant/40 bg-light-surface-container-lowest px-4 py-2.5 shadow-[0_-4px_20px_rgba(15,23,42,0.05)]">
      <div class="mx-auto grid max-w-md grid-cols-3 gap-2">
        <NuxtLink
          v-for="item in nav" :key="item.to" :to="item.to"
          :aria-current="route.path === item.to ? 'page' : undefined"
          class="flex flex-col items-center justify-center gap-1 rounded-full px-3 py-2 transition-colors"
          :class="route.path === item.to ? 'bg-ink-navy text-on-ink-navy' : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface'"
        >
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{ item.icon }}</span>
          <span class="font-label text-label-sm">{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>
  </div>
</template>
