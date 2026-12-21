<script setup lang="ts">
defineProps<{ title: string, subtitle?: string }>()
const { me, meId } = useMe()
</script>

<template>
  <header v-if="me" class="flex items-center justify-between gap-3 px-5 pb-4 pt-6">
    <div class="flex flex-col gap-0.5">
      <div class="flex items-center gap-2">
        <span class="inline-flex h-6 w-6 items-center justify-center rounded-full bg-ink-navy text-on-ink-navy" aria-hidden="true">
          <span class="material-symbols-outlined text-[14px]">bolt</span>
        </span>
        <span class="font-label text-label-sm text-light-on-surface-variant">Crewcall</span>
      </div>
      <h1 class="text-balance font-headline text-display-lg-mobile">{{ title }}</h1>
      <p v-if="subtitle" class="text-body-sm text-light-on-surface-variant tabular-nums">{{ subtitle }}</p>
    </div>
    <button
      type="button" :title="`${me.firstName} ${me.lastName} · Abmelden`" :aria-label="`${me.firstName} ${me.lastName} abmelden`"
      class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-light-outline-variant/40 bg-light-surface-container-lowest font-title text-title-sm shadow-[0_2px_14px_rgba(15,23,42,0.04)] hover:bg-light-surface-container-low"
      @click="meId = null; navigateTo('/app/login')"
    >
      {{ me.firstName[0] }}{{ me.lastName[0] }}
    </button>
  </header>
</template>
