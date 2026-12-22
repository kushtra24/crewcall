<script setup lang="ts">
import { explainFit } from '#shared/utils/match'
import type { Shift, Student, Venue } from '#shared/types/crewcall'

// Mounted only when a planner opens it, so the work happens on click.
const props = defineProps<{ shift: Shift, venue: Venue, clientId: string, student: Student, busy: Set<string> }>()
const why = computed(() => explainFit(props.shift, props.venue, props.clientId, props.student, props.busy))
const total = computed(() => Math.round(why.value.parts.reduce((n, p) => n + p.points, 0)))
// Round each part so the shown parts add up to the shown total (largest remainder gets the leftover points).
const shown = computed(() => {
  const parts = why.value.parts.map(p => ({ ...p, whole: Math.floor(p.points) }))
  let left = total.value - parts.reduce((n, p) => n + p.whole, 0)
  for (const p of [...parts].sort((a, b) => (b.points - b.whole) - (a.points - a.whole))) {
    if (left-- <= 0) break
    p.whole++
  }
  return parts
})
</script>

<template>
  <div class="flex flex-col gap-3 rounded-md border border-light-outline-variant/40 bg-light-surface-container-low/60 p-3.5 text-body-sm">
    <div>
      <p class="mb-1.5 font-label text-label-md">{{ why.fits ? 'Alle Voraussetzungen erfüllt' : 'Warum es nicht passt' }}</p>
      <ul class="grid gap-1 sm:grid-cols-2">
        <li v-for="c in why.checks" :key="c.label" class="flex items-start gap-1.5">
          <span class="material-symbols-outlined mt-px text-[16px]" :class="c.ok ? 'text-status-confirmed' : 'text-status-cancelled'" aria-hidden="true">{{ c.ok ? 'check_circle' : 'cancel' }}</span>
          <span><span class="font-label text-label-md">{{ c.label }}:</span> <span class="text-light-on-surface-variant">{{ c.detail }}</span></span>
        </li>
      </ul>
    </div>
    <div v-if="why.parts.length" class="flex flex-col gap-1.5 border-t border-light-outline-variant/40 pt-3">
      <p class="font-label text-label-md">So entstehen die {{ total }} %</p>
      <div v-for="p in shown" :key="p.label" class="grid grid-cols-[9.5rem_1fr_3.5rem] items-center gap-2">
        <span class="truncate" :title="p.detail">{{ p.label }}</span>
        <span class="flex flex-col gap-0.5">
          <span class="h-1.5 overflow-hidden rounded-full bg-light-surface-container-high">
            <span class="block h-full rounded-full bg-light-primary-container" :style="{ width: `${(p.points / p.max) * 100}%` }" />
          </span>
          <span class="text-light-on-surface-variant">{{ p.detail }}</span>
        </span>
        <span class="text-right font-label text-label-md tabular-nums">{{ p.whole }} / {{ p.max }}</span>
      </div>
    </div>
  </div>
</template>
