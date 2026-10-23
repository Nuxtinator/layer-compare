<script setup lang="ts">
// Create or edit an option together with its answer to every question.
import type { CompareAnswer, CompareOption, CompareQuestion } from '../../utils/compare-types'
import type { CompareVerdict } from '../../utils/compare-verdicts'
import { compareExcerpt } from '../../utils/compare-format'
import { useCompareApi } from '../../composables/useCompareApi'

interface AnswerDraft {
  verdict: CompareVerdict | null
  answer_md: string
  notes_md: string
  showNotes: boolean
}

const props = defineProps<{
  topicId: string
  option: CompareOption | null
  questions: CompareQuestion[]
  answers: CompareAnswer[]
}>()

const emit = defineEmits<{
  saved: []
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useCompareApi()
const form = reactive({ name: '', url: '', summary_md: '' })
const drafts = ref<Record<string, AnswerDraft>>({})
const busy = ref(false)

watch(open, (v) => {
  if (!v) return
  form.name = props.option?.name ?? ''
  form.url = props.option?.url ?? ''
  form.summary_md = props.option?.summary_md ?? ''
  drafts.value = Object.fromEntries(props.questions.map((q) => {
    const a = props.answers.find(x => x.question_id === q.id)
    return [q.id, {
      verdict: a?.verdict ?? null,
      answer_md: a?.answer_md ?? '',
      notes_md: a?.notes_md ?? '',
      showNotes: !!a?.notes_md
    }]
  }))
}, { immediate: true })

const valid = computed(() => form.name.trim().length > 0)

async function submit() {
  if (!valid.value || busy.value) return
  const answers = props.questions
    .map(q => ({
      question_id: q.id,
      verdict: drafts.value[q.id]?.verdict ?? null,
      answer_md: drafts.value[q.id]?.answer_md.trim() || null,
      notes_md: drafts.value[q.id]?.notes_md.trim() || null
    }))
    .filter(a => props.option || a.verdict || a.answer_md || a.notes_md)
  const body = {
    name: form.name.trim(),
    url: form.url.trim() || null,
    summary_md: form.summary_md.trim() || null,
    answers
  }
  busy.value = true
  const res = props.option
    ? await api.call(() => $fetch(`/api/compare/options/${props.option!.id}`, { method: 'PATCH', body }))
    : await api.call(() => $fetch('/api/compare/options', { method: 'POST', body: { topic_id: props.topicId, ...body } }))
  busy.value = false
  if (!res) return
  open.value = false
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="option ? `Edit ${option.name}` : 'Add option'"
    :ui="{ content: 'max-w-3xl' }"
  >
    <template #body>
      <form
        class="space-y-6"
        @submit.prevent="submit"
      >
        <div class="space-y-4">
          <div class="grid gap-4 sm:grid-cols-2">
            <UFormField
              label="Name"
              required
            >
              <UInput
                v-model="form.name"
                placeholder="e.g. Railway"
                autofocus
                class="w-full"
              />
            </UFormField>
            <UFormField label="Website">
              <UInput
                v-model="form.url"
                type="url"
                placeholder="https://"
                class="w-full"
              />
            </UFormField>
          </div>
          <UFormField
            label="Overview"
            help="What it is, how it is priced, notable strengths and limits. Markdown works."
          >
            <UTextarea
              v-model="form.summary_md"
              :rows="3"
              autoresize
              :maxrows="12"
              class="w-full"
            />
          </UFormField>
        </div>

        <div
          v-if="questions.length"
          class="space-y-3"
        >
          <h3 class="text-sm font-semibold">
            Answers
          </h3>
          <div
            v-for="q in questions"
            :key="q.id"
            class="rounded-lg border border-(--ui-border) p-3 space-y-2"
          >
            <div>
              <div class="text-sm font-medium">
                {{ q.question }}
              </div>
              <div
                v-if="q.detail_md"
                class="text-xs text-(--ui-text-muted)"
              >
                {{ compareExcerpt(q.detail_md, 200) }}
              </div>
            </div>
            <template v-if="drafts[q.id]">
              <CompareVerdictPicker v-model="drafts[q.id]!.verdict" />
              <UTextarea
                v-model="drafts[q.id]!.answer_md"
                :rows="2"
                autoresize
                :maxrows="12"
                placeholder="Answer"
                class="w-full"
              />
              <UTextarea
                v-if="drafts[q.id]!.showNotes"
                v-model="drafts[q.id]!.notes_md"
                :rows="3"
                autoresize
                :maxrows="16"
                placeholder="Research notes — sources, excerpts, caveats"
                class="w-full"
              />
              <UButton
                v-else
                size="xs"
                variant="ghost"
                color="neutral"
                icon="i-lucide-book-plus"
                @click="drafts[q.id]!.showNotes = true"
              >
                Add research notes
              </UButton>
            </template>
          </div>
        </div>
        <p
          v-else
          class="text-sm text-(--ui-text-muted)"
        >
          Add questions to the comparison and they show up here to answer for this option.
        </p>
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
          {{ option ? 'Save' : 'Add' }}
        </UButton>
      </div>
    </template>
  </UModal>
</template>
