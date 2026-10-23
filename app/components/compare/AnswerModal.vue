<script setup lang="ts">
// One option × question cell: its verdict, its answer, and the research notes behind it.
import type { CompareAnswer, CompareOption, CompareQuestion } from '../../utils/compare-types'
import type { CompareVerdict } from '../../utils/compare-verdicts'
import { useCompareApi } from '../../composables/useCompareApi'

const props = defineProps<{
  option: CompareOption | null
  question: CompareQuestion | null
  answer: CompareAnswer | null
  canWrite: boolean
}>()

const emit = defineEmits<{
  saved: []
}>()

const open = defineModel<boolean>('open', { default: false })

const api = useCompareApi()
const verdict = ref<CompareVerdict | null>(null)
const answerMd = ref('')
const notesMd = ref('')
const busy = ref(false)

watch(open, (v) => {
  if (!v) return
  verdict.value = props.answer?.verdict ?? null
  answerMd.value = props.answer?.answer_md ?? ''
  notesMd.value = props.answer?.notes_md ?? ''
})

async function save() {
  if (!props.option || !props.question) return
  busy.value = true
  const res = await api.call(() => $fetch('/api/compare/answers', {
    method: 'PUT',
    body: {
      question_id: props.question!.id,
      option_id: props.option!.id,
      answer_md: answerMd.value.trim() || null,
      verdict: verdict.value,
      notes_md: notesMd.value.trim() || null
    }
  }))
  busy.value = false
  if (!res) return
  open.value = false
  emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="option?.name ?? ''"
    :description="question?.question"
    :ui="{ content: 'max-w-2xl' }"
  >
    <template #body>
      <div class="space-y-5">
        <CompareMarkdown
          v-if="question?.detail_md"
          :body="question.detail_md"
          class="text-sm text-(--ui-text-muted)"
        />

        <div class="space-y-2">
          <div class="text-sm font-medium">
            Verdict
          </div>
          <CompareVerdictPicker
            v-if="canWrite"
            v-model="verdict"
          />
          <CompareVerdictBadge
            v-else-if="verdict"
            :verdict="verdict"
          />
          <p
            v-else
            class="text-sm text-(--ui-text-muted)"
          >
            Not rated
          </p>
        </div>

        <div class="space-y-2">
          <div class="text-sm font-medium">
            Answer
          </div>
          <UTextarea
            v-if="canWrite"
            v-model="answerMd"
            :rows="4"
            autoresize
            :maxrows="16"
            placeholder="The answer, in a few lines. Markdown works."
            class="w-full"
          />
          <CompareMarkdown
            v-else-if="answerMd"
            :body="answerMd"
          />
          <p
            v-else
            class="text-sm text-(--ui-text-muted)"
          >
            No answer yet
          </p>
        </div>

        <div
          v-if="canWrite || notesMd"
          class="space-y-2"
        >
          <div class="text-sm font-medium">
            Research notes
          </div>
          <UTextarea
            v-if="canWrite"
            v-model="notesMd"
            :rows="4"
            autoresize
            :maxrows="20"
            placeholder="Sources, excerpts, caveats — whatever backs the answer up."
            class="w-full"
          />
          <CompareMarkdown
            v-else
            :body="notesMd"
            class="text-sm"
          />
        </div>
      </div>
    </template>
    <template
      v-if="canWrite"
      #footer
    >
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
          @click="save"
        >
          Save
        </UButton>
      </div>
    </template>
  </UModal>
</template>
