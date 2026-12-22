<script setup lang="ts">
import type { EventContact } from '#shared/types/crewcall'

const props = defineProps<{ contact: EventContact }>()
const { member } = useCrew()
const m = computed(() => props.contact.kind === 'team' ? member(props.contact.memberId) : undefined)
const initials = (name: string) => name.split(' ').map(w => w[0]).join('').slice(0, 2)
</script>

<template>
  <div v-if="m" class="flex items-center justify-between gap-3">
    <div class="flex min-w-0 items-center gap-3">
      <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-secondary-container font-title text-title-sm text-light-on-secondary-container">{{ initials(m.name) }}</span>
      <div class="flex min-w-0 flex-col">
        <span class="font-title text-title-sm">{{ m.name }}</span>
        <span class="text-body-sm text-light-on-surface-variant">{{ m.role }} · Gastro Exclusive {{ m.city }}</span>
        <span class="truncate text-body-sm text-light-on-surface-variant tabular-nums">{{ m.phone }} · {{ m.email }}</span>
      </div>
    </div>
    <a :href="`tel:${m.phone.replace(/\s/g, '')}`" :aria-label="`${m.name} anrufen`" class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-light-outline-variant/60 bg-light-surface-container-low hover:bg-light-surface-container">
      <span class="material-symbols-outlined text-[20px]" aria-hidden="true">call</span>
    </a>
  </div>
  <div v-else-if="contact.kind === 'client'" class="flex items-start gap-3">
    <span class="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant">
      <span class="material-symbols-outlined text-[20px]" aria-hidden="true">apartment</span>
    </span>
    <div class="flex flex-col">
      <span class="font-label text-label-sm text-light-on-surface-variant">Vom Kunden</span>
      <p class="whitespace-pre-line text-body-sm">{{ contact.text }}</p>
    </div>
  </div>
</template>
