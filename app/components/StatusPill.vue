<script setup lang="ts">
export type Tone = 'confirmed' | 'invited' | 'cancelled' | 'pending'
defineProps<{ tone: Tone, label: string }>()

const styles: Record<Tone, { pill: string, dot: string }> = {
  confirmed: { pill: 'bg-status-confirmed-bg text-on-status-confirmed-bg', dot: 'bg-status-confirmed' },
  invited: { pill: 'bg-status-invited-bg text-on-status-invited-bg', dot: 'bg-status-invited' },
  cancelled: { pill: 'bg-status-cancelled-bg text-on-status-cancelled-bg', dot: 'bg-status-cancelled' },
  pending: { pill: 'bg-status-pending-bg text-on-status-pending-bg', dot: 'bg-status-pending' },
}
</script>

<template>
  <span class="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 font-label text-label-sm" :class="styles[tone].pill">
    <span class="h-1.5 w-1.5 rounded-full" :class="styles[tone].dot" aria-hidden="true" />
    {{ label }}
  </span>
</template>
