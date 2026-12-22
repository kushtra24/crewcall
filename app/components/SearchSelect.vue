<script setup lang="ts">
// Searchable single select (ARIA combobox). Only items from the list can be chosen.
export interface Option { id: string, label: string, sub?: string }
const props = defineProps<{ label: string, options: Option[], placeholder?: string, required?: boolean, invalidText?: string }>()
const model = defineModel<string>({ required: true })

const uid = useId()
const input = ref<HTMLInputElement>()
const text = ref('')
const open = ref(false)
const active = ref(0)

const selected = computed(() => props.options.find(o => o.id === model.value))
watch(selected, o => (text.value = o?.label ?? text.value), { immediate: true })
// Native form validation: block submit until something from the list is picked.
watchEffect(() => input.value?.setCustomValidity(props.required && !model.value ? (props.invalidText ?? 'Bitte aus der Liste wählen') : ''))

const filtered = computed(() => {
  const terms = selected.value?.label === text.value ? [] : text.value.toLowerCase().split(/\s+/).filter(Boolean)
  return props.options.filter(o => terms.every(t => `${o.label} ${o.sub ?? ''}`.toLowerCase().includes(t)))
})

function onInput() {
  model.value = ''
  open.value = true
  active.value = 0
}
function choose(o: Option) {
  model.value = o.id
  text.value = o.label
  open.value = false
}
function onKey(ev: KeyboardEvent) {
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault()
    open.value = true
    const n = filtered.value.length
    if (n) active.value = (active.value + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n
  }
  else if (ev.key === 'Enter' && open.value && filtered.value[active.value]) {
    ev.preventDefault()
    choose(filtered.value[active.value]!)
  }
  else if (ev.key === 'Escape' && open.value) {
    ev.preventDefault() // keep the surrounding <dialog> open
    open.value = false
  }
}
function onBlur() {
  open.value = false
  if (!model.value) text.value = text.value.trim()
}
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <label :for="`${uid}-input`" class="font-label text-label-md">{{ label }}</label>
    <div class="relative">
      <span class="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[18px] text-light-on-surface-variant" aria-hidden="true">search</span>
      <input
        :id="`${uid}-input`" ref="input" v-model="text" type="text" role="combobox" autocomplete="off" :placeholder="placeholder"
        :aria-expanded="open" :aria-controls="`${uid}-list`" aria-autocomplete="list"
        :aria-activedescendant="open && filtered[active] ? `${uid}-${filtered[active]!.id}` : undefined"
        class="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest py-2.5 pl-9 pr-9 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30"
        @input="onInput" @focus="open = true" @click="open = true" @keydown="onKey" @blur="onBlur"
      >
      <span v-if="selected" class="material-symbols-outlined pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[18px] text-status-confirmed" aria-hidden="true">check_circle</span>
      <ul
        v-show="open" :id="`${uid}-list`" role="listbox"
        class="absolute inset-x-0 top-full z-10 mt-1 max-h-60 overflow-y-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest py-1 shadow-[0_12px_30px_rgba(15,23,42,0.14)]"
      >
        <li v-if="!filtered.length" class="px-3 py-2 text-body-sm text-light-on-surface-variant">Nichts gefunden</li>
        <li
          v-for="(o, i) in filtered" :id="`${uid}-${o.id}`" :key="o.id" role="option" :aria-selected="o.id === model"
          class="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-body-md"
          :class="i === active ? 'bg-light-surface-container-low' : ''"
          @mousedown.prevent="choose(o)" @mousemove="active = i"
        >
          <span>{{ o.label }}</span>
          <span v-if="o.sub" class="truncate text-body-sm text-light-on-surface-variant">{{ o.sub }}</span>
        </li>
      </ul>
    </div>
  </div>
</template>
