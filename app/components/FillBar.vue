<script setup lang="ts">
const props = defineProps<{ filled: number, total: number }>()

const pct = computed(() => (props.total ? Math.min(100, Math.round((props.filled / props.total) * 100)) : 100))
const tone = computed(() => (pct.value >= 100 ? 'confirmed' : pct.value < 50 ? 'cancelled' : 'invited'))
const bar = { confirmed: 'bg-status-confirmed', invited: 'bg-status-invited', cancelled: 'bg-status-cancelled' }
const text = { confirmed: 'text-status-confirmed', invited: 'text-light-on-surface', cancelled: 'text-status-cancelled' }
</script>

<template>
  <div class="flex w-full flex-col gap-1.5">
    <div class="flex items-center justify-between gap-2">
      <span class="font-label text-label-sm text-light-on-surface-variant">Besetzung</span>
      <span class="font-label text-label-md tabular-nums" :class="text[tone]">{{ filled }} / {{ total }}</span>
    </div>
    <div
      class="h-2 w-full overflow-hidden rounded-full bg-light-surface-container-high"
      role="progressbar" :aria-valuenow="filled" aria-valuemin="0" :aria-valuemax="total"
      :aria-label="`${filled} von ${total} Plätzen besetzt`"
    >
      <div class="h-full rounded-full transition-all duration-300" :class="bar[tone]" :style="{ width: `${pct}%` }" />
    </div>
  </div>
</template>
