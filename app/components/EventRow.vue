<script setup lang="ts">
import type { CrewEvent } from '#shared/types/crewcall'

const props = defineProps<{ event: CrewEvent }>()
const { eventSummary, venue, client } = useCrew()

const x = computed(() => eventSummary(props.event))
const v = computed(() => venue(props.event.venueId))
const c = computed(() => client(props.event.clientId))
</script>

<template>
  <NuxtLink :to="`/events/${event.id}`" class="flex flex-col justify-between gap-4 px-6 py-5 transition-colors duration-150 hover:bg-light-surface-container-low/50 sm:flex-row sm:items-center">
    <div class="flex min-w-0 flex-col gap-1">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="font-title text-title-md">{{ event.name }}</h3>
        <StatusPill :tone="x.status.tone" :label="x.status.label" />
      </div>
      <p class="text-body-sm text-light-on-surface-variant">{{ c.name === v.name ? '' : `${c.name} · ` }}{{ v.name }}, {{ v.city }}</p>
      <p class="text-body-sm text-light-on-surface-variant tabular-nums">
        {{ fmtWeekday(event.date) }}, {{ fmtDate(event.date) }}<template v-if="x.roles.length"> · {{ fmtTime(x.start) }}–{{ fmtTime(x.end) }}</template>
      </p>
      <p v-if="x.roles.length" class="flex flex-wrap gap-x-3 font-label text-label-sm text-light-on-surface-variant tabular-nums">
        <span v-for="r in x.roles" :key="r.id" :class="r.f < r.p ? 'text-light-on-surface' : ''">{{ r.label }} {{ r.f }}/{{ r.p }}</span>
      </p>
    </div>
    <div class="shrink-0 sm:w-44">
      <FillBar v-if="x.roles.length" :filled="x.f" :total="x.p" />
      <span v-else-if="!x.cancelled" class="font-label text-label-md text-light-primary">Schichten anlegen →</span>
    </div>
  </NuxtLink>
</template>
