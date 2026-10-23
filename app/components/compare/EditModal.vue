<script setup lang="ts">
// One modal for every create/edit form in the app, driven by a field list.
// `save` receives the trimmed values (blank text and cleared selects as null)
// and resolves true to close the modal.
import type { CompareField } from '../../utils/compare-types'

const props = defineProps<{
  title: string
  fields: CompareField[]
  initial?: Record<string, string | null | undefined>
  submitLabel?: string
  save: (values: Record<string, string | null>) => Promise<boolean>
}>()

const open = defineModel<boolean>('open', { default: false })

const values = reactive<Record<string, string | undefined>>({})
const busy = ref(false)

watch(open, (v) => {
  if (!v) return
  for (const f of props.fields) {
    const init = props.initial?.[f.key]
    values[f.key] = f.type === 'select' ? (init || undefined) : (init ?? '')
  }
}, { immediate: true })

const valid = computed(() => props.fields.every(f => !f.required || !!values[f.key]?.trim()))

async function submit() {
  if (!valid.value || busy.value) return
  busy.value = true
  const out: Record<string, string | null> = {}
  for (const f of props.fields) out[f.key] = values[f.key]?.trim() || null
  const ok = await props.save(out)
  busy.value = false
  if (ok) open.value = false
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="title"
    :ui="{ content: 'max-w-2xl' }"
  >
    <template #body>
      <form
        class="space-y-4"
        @submit.prevent="submit"
      >
        <UFormField
          v-for="(f, i) in fields"
          :key="f.key"
          :label="f.label"
          :required="f.required"
          :help="f.help"
        >
          <UTextarea
            v-if="f.type === 'textarea'"
            v-model="values[f.key]"
            :rows="f.rows ?? 4"
            autoresize
            :maxrows="20"
            :placeholder="f.placeholder"
            class="w-full"
          />
          <div
            v-else-if="f.type === 'select'"
            class="flex items-center gap-1"
          >
            <USelect
              v-model="values[f.key]"
              :items="f.items ?? []"
              :placeholder="f.placeholder ?? 'None'"
              class="flex-1"
            />
            <UButton
              v-if="values[f.key]"
              icon="i-lucide-x"
              variant="ghost"
              color="neutral"
              size="sm"
              :aria-label="`Clear ${f.label}`"
              @click="values[f.key] = undefined"
            />
          </div>
          <UInput
            v-else
            v-model="values[f.key]"
            :type="f.type === 'url' ? 'url' : 'text'"
            :placeholder="f.placeholder"
            :autofocus="i === 0"
            class="w-full"
          />
        </UFormField>
        <button
          type="submit"
          class="hidden"
        />
      </form>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2 w-full">
        <UButton
          variant="ghost"
          :disabled="busy"
          @click="open = false"
        >
          Cancel
        </UButton>
        <UButton
          :loading="busy"
          :disabled="!valid"
          @click="submit"
        >
          {{ submitLabel ?? 'Save' }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
