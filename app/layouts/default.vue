<script setup lang="ts">
const { crewError } = useCrew()
import { PLANNER_KEY } from '~/middleware/auth.global'

const route = useRoute()
const nav = [
  { to: '/', icon: 'dashboard', label: 'Dashboard' },
  { to: '/events', icon: 'event', label: 'Events' },
  { to: '/kunden', icon: 'domain', label: 'Kunden' },
  { to: '/personal', icon: 'group', label: 'Personalpool' },
  { to: '/ki-suche', icon: 'auto_awesome', label: 'KI-Suche', demo: true },
  { to: '/einstellungen', icon: 'settings', label: 'Einstellungen' },
]
const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))

const { member } = useCrew()
const me = member(localStorage.getItem(PLANNER_KEY) ?? 't1') ?? member('t1')
const initials = me.name.split(' ').map(w => w[0]).join('')
function logout() {
  localStorage.removeItem(PLANNER_KEY)
  navigateTo('/login')
}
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
            <span v-if="'demo' in item" class="ml-auto rounded-full bg-status-invited-bg px-1.5 text-[10px] text-on-status-invited-bg">Demo</span>
          </NuxtLink>
        </nav>
      </div>

      <div class="flex flex-col gap-3 border-t border-light-outline-variant/30 pt-4">
        <NuxtLink to="/app" class="flex items-center gap-3 rounded-full px-4 py-2 font-label text-label-md text-light-on-surface-variant hover:bg-light-surface-container-lowest hover:text-light-on-surface">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">smartphone</span>
          Ansicht für Studierende
        </NuxtLink>
        <!-- Native popover: closes on Escape and outside click without extra code. -->
        <button
          type="button" popovertarget="user-menu" aria-haspopup="menu"
          class="flex items-center gap-3 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest/80 p-2.5 text-left shadow-sm transition-colors hover:bg-light-surface-container-lowest"
        >
          <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-primary-container font-label text-label-md text-light-on-primary">{{ initials }}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-title text-title-sm">{{ me.name }}</span>
            <span class="block truncate text-body-sm text-light-on-surface-variant">{{ me.role }} · {{ me.city }}</span>
          </span>
          <span class="material-symbols-outlined text-[20px] text-light-on-surface-variant" aria-hidden="true">unfold_more</span>
        </button>
        <div id="user-menu" popover role="menu" aria-label="Konto" class="user-menu m-0 w-[208px] flex-col gap-1 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-1.5 text-light-on-surface shadow-[0_8px_30px_rgba(15,23,42,0.12)]">
          <p class="truncate px-3 py-1.5 text-body-sm text-light-on-surface-variant">{{ me.email }}</p>
          <button type="button" role="menuitem" disabled class="flex w-full cursor-not-allowed items-center gap-2.5 rounded-md px-3 py-2 text-left font-label text-label-md text-light-on-surface-variant/60">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">person</span>Mein Profil
            <span class="ml-auto rounded-full bg-status-invited-bg px-2 py-0.5 text-label-sm text-on-status-invited-bg">Demo</span>
          </button>
          <button type="button" role="menuitem" class="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-left font-label text-label-md hover:bg-light-surface-container-low" @click="logout">
            <span class="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>Abmelden
          </button>
        </div>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col">
      <p v-if="crewError" role="alert" class="sticky top-0 z-40 flex items-center gap-2 bg-status-cancelled-bg px-5 py-2.5 text-body-sm text-on-status-cancelled-bg">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">error</span>
        <span class="flex-1">Nicht gespeichert: {{ crewError }}</span>
        <button type="button" aria-label="Meldung schließen" class="material-symbols-outlined text-[18px]" @click="crewError = undefined">close</button>
      </p>
      <slot />
    </div>
  </div>
</template>

<style scoped>
/* Opens upward from the account card at the bottom of the sidebar (sidebar is sticky, full height). */
.user-menu:popover-open { display: flex; position: fixed; inset: auto auto 5.25rem 1rem; }
</style>
