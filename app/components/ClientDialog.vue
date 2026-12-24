<script setup lang="ts">
import type { City, ClientType, PostalAddress } from '#shared/types/crewcall'

const { clients, createClient, busy } = useCrew()

const cities: City[] = ['Salzburg', 'Wien', 'Linz', 'Graz']
const types = Object.keys(clientTypeLabel) as ClientType[]

const dialog = ref<HTMLDialogElement>()
const blankVenue = () => ({ name: '', address: '', city: 'Salzburg' as City })
const blank = () => ({
  name: '', type: 'hotel' as ClientType, uid: '',
  address: { street: '', zip: '', city: '' },
  billingSame: true,
  billing: { street: '', zip: '', city: '' },
  contact: { name: '', role: '', phone: '', email: '' },
  venues: [blankVenue()],
})
const form = reactive(blank())

// Same name twice is the classic CRM mess; warn, don't block (two branches can share a name).
const duplicate = computed(() => {
  const n = form.name.trim().toLowerCase()
  return n.length > 2 ? clients.find(c => c.name.toLowerCase() === n) : undefined
})

function open() {
  Object.assign(form, blank())
  dialog.value?.showModal()
}
defineExpose({ open })

const trimmed = (a: PostalAddress) => ({ street: a.street.trim(), zip: a.zip.trim(), city: a.city.trim() })

async function save() {
  // Locations get the city centre as coordinates until addresses are geocoded (server/api/clients.post.ts).
  const c = await createClient({
    name: form.name.trim(),
    venues: form.venues.map(v => ({ name: v.name.trim() || form.name.trim(), address: v.address.trim(), city: v.city })),
    type: form.type,
    uid: form.uid.trim() || undefined,
    address: trimmed(form.address),
    billingAddress: form.billingSame ? undefined : trimmed(form.billing),
    contact: { ...form.contact },
    source: 'manual',
  })
  dialog.value?.close()
  navigateTo({ path: '/events', query: { neu: '1', kunde: c.id } })
}

const addressParts = [{ key: 'address', legend: 'Firmenadresse' }, { key: 'billing', legend: 'Rechnungsadresse' }] as const

const input = 'w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md focus:border-light-primary focus:outline-none focus:ring-2 focus:ring-light-primary/30'
const label = 'flex flex-col gap-1.5'
const caption = 'font-label text-label-md'
</script>

<template>
  <dialog
    ref="dialog" aria-labelledby="add-client-title"
    class="m-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-light-outline-variant/50 bg-light-surface-container-lowest p-0 text-light-on-surface shadow-[0_20px_50px_rgba(15,23,42,0.22)] backdrop:bg-ink-navy/40"
    @click="ev => ev.target === dialog && dialog?.close()"
  >
    <form class="flex flex-col gap-5 p-6" @submit.prevent="save">
      <header class="flex items-start justify-between gap-4">
        <div>
          <h2 id="add-client-title" class="font-headline text-headline-md">Kunden hinzufügen</h2>
          <p class="text-body-sm text-light-on-surface-variant">Danach legst du direkt das erste Event für diesen Kunden an.</p>
        </div>
        <button type="button" aria-label="Dialog schließen" class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-light-surface-container-low text-light-on-surface-variant hover:bg-light-surface-container" @click="dialog?.close()">
          <span class="material-symbols-outlined text-[20px]" aria-hidden="true">close</span>
        </button>
      </header>

      <div class="grid grid-cols-2 gap-3" role="group" aria-label="Quelle">
        <button type="button" disabled class="flex items-start gap-3 rounded-md border border-light-outline-variant/60 p-3 text-left opacity-60">
          <span class="material-symbols-outlined text-[20px] text-light-on-surface-variant" aria-hidden="true">sync</span>
          <span>
            <span class="flex items-center gap-2 font-title text-title-sm">Aus CRM importieren <span class="rounded-full bg-status-pending-bg px-2 py-0.5 font-label text-label-sm text-on-status-pending-bg">bald</span></span>
            <span class="block text-body-sm text-light-on-surface-variant">Kunden und Ansprechpersonen automatisch übernehmen</span>
          </span>
        </button>
        <div class="flex items-start gap-3 rounded-md border-2 border-ink-navy bg-light-surface-container-low p-3" aria-current="true">
          <span class="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">edit_note</span>
          <span>
            <span class="block font-title text-title-sm">Direkt anlegen</span>
            <span class="block text-body-sm text-light-on-surface-variant">Daten hier eingeben</span>
          </span>
        </div>
      </div>

      <fieldset class="flex flex-col gap-4">
        <legend class="mb-3 font-title text-title-md">Firma</legend>
        <div class="grid grid-cols-[2fr_1fr] gap-4">
          <label :class="label">
            <span :class="caption">Firmenname</span>
            <input v-model="form.name" required placeholder="z. B. Hotel Musterhof GmbH" :class="input">
          </label>
          <label :class="label">
            <span :class="caption">Art</span>
            <select v-model="form.type" :class="input">
              <option v-for="t in types" :key="t" :value="t">{{ clientTypeLabel[t] }}</option>
            </select>
          </label>
        </div>
        <p v-if="duplicate" role="status" class="flex items-center gap-2 rounded-md bg-status-invited-bg px-3 py-2 text-body-sm text-on-status-invited-bg">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">warning</span>
          „{{ duplicate.name }}“ gibt es schon. Trotzdem neu anlegen?
        </p>
        <fieldset v-for="part in addressParts" :key="part.key" v-show="part.key === 'address' || !form.billingSame" class="flex flex-col gap-1.5">
          <legend :class="caption" class="mb-1.5">{{ part.legend }}</legend>
          <div class="grid grid-cols-[2fr_1fr_1.4fr] gap-3">
            <label class="flex flex-col gap-1"><span class="sr-only">{{ part.legend }}: Straße und Nummer</span>
              <input v-model="form[part.key].street" :required="part.key === 'address' || !form.billingSame" placeholder="Straße Nr." autocomplete="address-line1" :class="input">
            </label>
            <label class="flex flex-col gap-1"><span class="sr-only">{{ part.legend }}: PLZ</span>
              <input v-model.trim="form[part.key].zip" :required="part.key === 'address' || !form.billingSame" inputmode="numeric" pattern="[0-9]{4,5}" title="4 oder 5 Ziffern" placeholder="PLZ" autocomplete="postal-code" :class="input">
            </label>
            <label class="flex flex-col gap-1"><span class="sr-only">{{ part.legend }}: Ort</span>
              <input v-model="form[part.key].city" :required="part.key === 'address' || !form.billingSame" list="client-cities" placeholder="Ort" autocomplete="address-level2" :class="input">
            </label>
          </div>
          <label v-if="part.key === 'address'" class="mt-1 inline-flex cursor-pointer items-center gap-2.5 text-body-md">
            <input v-model="form.billingSame" type="checkbox" class="h-4 w-4 accent-ink-navy">
            Rechnungsadresse ist gleich Firmenadresse
          </label>
        </fieldset>
        <datalist id="client-cities"><option v-for="c in cities" :key="c" :value="c" /></datalist>
        <div class="grid grid-cols-[2fr_1fr] gap-4">
          <label :class="label">
            <span :class="caption">UID-Nummer <span class="text-light-on-surface-variant">(optional)</span></span>
            <input v-model.trim="form.uid" pattern="ATU[0-9]{8}" title="Format: ATU gefolgt von 8 Ziffern" placeholder="ATU12345678" :class="input" @input="form.uid = form.uid.toUpperCase()">
          </label>
        </div>
      </fieldset>

      <fieldset class="flex flex-col gap-4 border-t border-light-outline-variant/30 pt-4">
        <legend class="sr-only">Ansprechperson</legend>
        <p class="font-title text-title-md" aria-hidden="true">Ansprechperson</p>
        <div class="grid grid-cols-2 gap-4">
          <label :class="label">
            <span :class="caption">Name</span>
            <input v-model="form.contact.name" required placeholder="z. B. Fr. Wolf" :class="input">
          </label>
          <label :class="label">
            <span :class="caption">Funktion</span>
            <input v-model="form.contact.role" placeholder="z. B. Bankettleitung" :class="input">
          </label>
          <label :class="label">
            <span :class="caption">Telefon</span>
            <input v-model="form.contact.phone" type="tel" required placeholder="+43 …" :class="input">
          </label>
          <label :class="label">
            <span :class="caption">E-Mail</span>
            <input v-model="form.contact.email" type="email" required placeholder="name@firma.at" :class="input">
          </label>
        </div>
      </fieldset>

      <fieldset class="flex flex-col gap-3 border-t border-light-outline-variant/30 pt-4">
        <legend class="sr-only">Einsatzorte</legend>
        <div class="flex items-center justify-between gap-2" aria-hidden="true">
          <p class="font-title text-title-md">Einsatzorte</p>
          <p class="text-body-sm text-light-on-surface-variant">Wo wir für diesen Kunden arbeiten</p>
        </div>
        <div v-for="(v, i) in form.venues" :key="i" class="grid grid-cols-[1.2fr_1.6fr_1fr_auto] items-end gap-3">
          <label :class="label">
            <span :class="caption">Name</span>
            <input v-model="v.name" :placeholder="form.name || 'z. B. Festsaal'" :class="input">
          </label>
          <label :class="label">
            <span :class="caption">Adresse</span>
            <input v-model="v.address" required placeholder="Straße Nr., PLZ Ort" :class="input">
          </label>
          <label :class="label">
            <span :class="caption">Stadt</span>
            <select v-model="v.city" :class="input">
              <option v-for="c in cities" :key="c" :value="c">{{ c }}</option>
            </select>
          </label>
          <button
            type="button" :aria-label="`Einsatzort ${i + 1} entfernen`" :disabled="form.venues.length === 1"
            class="mb-1 flex h-9 w-9 items-center justify-center rounded-full text-light-on-surface-variant hover:bg-light-surface-container-low disabled:invisible"
            @click="form.venues.splice(i, 1)"
          >
            <span class="material-symbols-outlined text-[20px]" aria-hidden="true">delete</span>
          </button>
        </div>
        <button type="button" class="inline-flex items-center gap-1.5 self-start font-label text-label-md text-light-primary hover:underline" @click="form.venues.push(blankVenue())">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>Weiteren Einsatzort
        </button>
      </fieldset>

      <footer class="flex items-center justify-end gap-3 border-t border-light-outline-variant/30 pt-4">
        <button type="button" class="rounded-full border border-light-outline-variant px-5 py-2.5 font-label text-label-md hover:bg-light-surface-container-low" @click="dialog?.close()">Abbrechen</button>
        <button type="submit" :disabled="busy > 0" class="inline-flex items-center gap-1.5 rounded-full bg-ink-navy px-5 py-2.5 font-label text-label-md text-on-ink-navy shadow-sm hover:bg-light-primary disabled:opacity-40">
          Speichern und weiter zu Event anlegen
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">arrow_forward</span>
        </button>
      </footer>
    </form>
  </dialog>
</template>
