<script setup lang="ts">
import { PLANNER_KEY } from '~/middleware/auth.global'

definePageMeta({ layout: false })

const route = useRoute()
const { member } = useCrew()
const me = member('t1')
// Demo: filled in so the demo opens with one click. No real account, nothing is checked.
const email = ref(me.email)
const password = ref('demo-passwort')

function login() {
  localStorage.setItem(PLANNER_KEY, me.id)
  const next = route.query.weiter
  navigateTo(typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/')
}
</script>

<template>
  <main class="flex min-h-screen items-center justify-center bg-gradient-to-br from-ambient-sky/60 via-light-surface to-light-surface px-5 py-10 font-body text-light-on-surface antialiased">
    <div class="flex w-full max-w-sm flex-col gap-6">
      <header class="flex flex-col items-center gap-3 text-center">
        <span class="flex h-12 w-12 items-center justify-center rounded-md bg-ink-navy text-on-ink-navy shadow-sm">
          <span class="material-symbols-outlined text-[26px]" aria-hidden="true">bolt</span>
        </span>
        <div>
        <h1 class="font-headline text-headline-md">Crewcall</h1>
        <small>Part of Gastro Exclusive GmbH</small>
        </div>
        <p class="text-body-sm text-light-on-surface-variant">Disposition · Gastro Exclusive</p>
      </header>

      <p class="flex items-start gap-2 rounded-md bg-status-invited-bg px-3.5 py-2.5 text-body-sm text-on-status-invited-bg">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">info</span>
        Demo: Die Zugangsdaten sind vorausgefüllt. Es gibt kein echtes Konto, geprüft wird nichts.
      </p>

      <form class="flex flex-col gap-4 rounded-lg border border-light-outline-variant/40 bg-light-surface-container-lowest p-6 shadow-[0_2px_14px_rgba(15,23,42,0.04)]" @submit.prevent="login">
        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">E-Mail</span>
          <input v-model="email" type="email" required autocomplete="off" class="rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary/30">
        </label>
        <label class="flex flex-col gap-1.5">
          <span class="font-label text-label-md">Passwort</span>
          <input v-model="password" type="password" required autocomplete="off" class="rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:outline-none focus:ring-2 focus:ring-light-primary/30">
        </label>
        <button type="submit" class="mt-1 rounded-full bg-ink-navy px-4 py-2.5 font-label text-label-lg text-on-ink-navy shadow-sm hover:bg-light-primary">Anmelden</button>
      </form>

      <NuxtLink to="/app/login" class="text-center font-label text-label-md text-light-primary hover:underline">Ich bin Studierende:r: zur Studierenden-App</NuxtLink>
    </div>
  </main>
</template>
