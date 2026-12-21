<script setup lang="ts">
const route = useRoute()
const nav = [
  { to: '/', icon: 'dashboard', label: 'Dashboard' },
  { to: '/events', icon: 'event', label: 'Events' },
  { to: '/personal', icon: 'group', label: 'Personalpool' },
  { to: '/einstellungen', icon: 'settings', label: 'Einstellungen' },
]
const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))
</script>

<template>
  <div class="flex min-h-screen bg-gradient-to-br from-ambient-sky/60 via-light-surface to-light-surface font-body text-light-on-surface antialiased">
    <aside aria-label="Hauptnavigation" class="sticky top-0 hidden h-screen w-[240px] shrink-0 flex-col justify-between border-r border-light-outline-variant/30 bg-light-surface-container-low/50 px-4 py-6 md:flex">
      <div class="flex flex-col gap-8">
        <NuxtLink to="/" class="flex items-center gap-3 px-2">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-ink-navy text-on-ink-navy shadow-sm">
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">bolt</span>
          </span>
          <span class="font-headline text-headline-md">Crewcall</span>
          <span class="ml-auto rounded-full bg-status-invited-bg px-2 py-0.5 font-label text-label-sm text-on-status-invited-bg" title="Demo mit Testdaten">Demo</span>
        </NuxtLink>

        <nav class="flex flex-col gap-1.5">
          <NuxtLink
            v-for="item in nav" :key="item.to" :to="item.to"
            :aria-current="isActive(item.to) ? 'page' : undefined"
            class="flex items-center gap-3 rounded-full px-4 py-2.5 font-label text-label-lg transition-colors duration-150 ease-out"
            :class="isActive(item.to)
              ? 'bg-ink-navy text-on-ink-navy shadow-sm'
              : 'text-light-on-surface-variant hover:bg-light-surface-container-lowest hover:text-light-on-surface'"
          >
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">{{ item.icon }}</span>
            {{ item.label }}
          </NuxtLink>
        </nav>
      </div>

      <div class="flex flex-col gap-3 border-t border-light-outline-variant/30 pt-4">
        <NuxtLink to="/app" class="flex items-center gap-3 rounded-full px-4 py-2 font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-lowest hover:text-light-on-surface">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">smartphone</span>
          Ansicht für Studierende
        </NuxtLink>
        <div class="flex items-center gap-3 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest/80 p-2.5 shadow-sm">
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary">LG</span>
          <div class="min-w-0 flex-1">
            <p class="truncate font-title text-title-sm">Lisa Gruber</p>
            <p class="truncate text-body-sm text-light-on-surface-variant">Disponentin · Salzburg</p>
          </div>
        </div>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <slot />
    </div>
  </div>
</template>
