<script setup lang="ts">
import type {
  CompareAnswer,
  CompareField,
  CompareOption,
  CompareQuestion,
  CompareScenario,
  CompareTopicBundle
} from '../../utils/compare-types'
import { COMPARE_VERDICTS, COMPARE_VERDICT_COLORS, COMPARE_VERDICT_LABELS } from '../../utils/compare-verdicts'
import { compareExcerpt, compareHostname, formatCompareDate } from '../../utils/compare-format'
import { useCompareApi } from '../../composables/useCompareApi'

definePageMeta({
  middleware: 'auth'
})

type Tab = 'matrix' | 'scenarios' | 'options'
type EntityPath = 'options' | 'questions' | 'scenarios'

const route = useRoute()
const router = useRouter()
const api = useCompareApi()
const { hasPermission } = usePermissions()
const canWrite = computed(() => hasPermission('compare.write'))

const topicId = computed(() => String(route.params.id))
const bundle = ref<CompareTopicBundle | null>(null)
const loading = ref(true)

async function load() {
  const res = await api.call(() => $fetch<CompareTopicBundle>(`/api/compare/topics/${topicId.value}`))
  if (res) bundle.value = res
  loading.value = false
}

onMounted(load)
watch(topicId, () => {
  loading.value = true
  load()
})

const options = computed(() => bundle.value?.options ?? [])
const questions = computed(() => bundle.value?.questions ?? [])
const scenarios = computed(() => bundle.value?.scenarios ?? [])

const answerByCell = computed(() => {
  const map = new Map<string, CompareAnswer>()
  for (const a of bundle.value?.answers ?? []) map.set(`${a.question_id}:${a.option_id}`, a)
  return map
})
const cell = (q: CompareQuestion, o: CompareOption) => answerByCell.value.get(`${q.id}:${o.id}`) ?? null
const optionName = (id: string | null) => options.value.find(o => o.id === id)?.name ?? null

function verdictTally(o: CompareOption) {
  const counts = Object.fromEntries(COMPARE_VERDICTS.map(v => [v, 0])) as Record<typeof COMPARE_VERDICTS[number], number>
  let answered = 0
  for (const q of questions.value) {
    const a = cell(q, o)
    if (!a) continue
    answered++
    if (a.verdict) counts[a.verdict]++
  }
  return { answered, counts }
}

// ---- tabs ----
const TABS: { value: Tab, label: string, icon: string }[] = [
  { value: 'matrix', label: 'Matrix', icon: 'i-lucide-grid-3x3' },
  { value: 'scenarios', label: 'Use cases', icon: 'i-lucide-target' },
  { value: 'options', label: 'Options', icon: 'i-lucide-columns-3' }
]
const tab = computed<Tab>({
  get: () => (TABS.some(t => t.value === route.query.tab) ? route.query.tab as Tab : 'matrix'),
  set: v => router.replace({ query: { ...route.query, tab: v === 'matrix' ? undefined : v } })
})
const tabItems = computed(() => TABS.map(t => ({
  ...t,
  badge: t.value === 'scenarios' ? scenarios.value.length || undefined : undefined
})))

// ---- generic editor ----
interface Editor {
  title: string
  fields: CompareField[]
  initial?: Record<string, string | null | undefined>
  submitLabel?: string
  save: (values: Record<string, string | null>) => Promise<boolean>
}
const editor = ref<Editor | null>(null)
const editorOpen = ref(false)

function openEditor(e: Editor) {
  editor.value = e
  editorOpen.value = true
}

async function saveEntity(path: EntityPath, id: string | null, values: Record<string, string | null>) {
  const res = id
    ? await api.call(() => $fetch(`/api/compare/${path}/${id}`, { method: 'PATCH', body: values }))
    : await api.call(() => $fetch(`/api/compare/${path}`, { method: 'POST', body: { topic_id: topicId.value, ...values } }))
  if (!res) return false
  await load()
  return true
}

const optionItems = computed(() => options.value.map(o => ({ label: o.name, value: o.id })))

function editTopic() {
  if (!bundle.value) return
  const t = bundle.value.topic
  openEditor({
    title: 'Edit comparison',
    fields: [
      { key: 'name', label: 'Name', type: 'text', required: true },
      { key: 'summary_md', label: 'Summary', type: 'textarea', rows: 6, help: 'The overall conclusion, e.g. which option to reach for when. Markdown works.' }
    ],
    initial: { name: t.name, summary_md: t.summary_md },
    save: async (values) => {
      const res = await api.call(() => $fetch(`/api/compare/topics/${t.id}`, { method: 'PATCH', body: values }))
      if (!res) return false
      await load()
      return true
    }
  })
}

// ---- options ----
const optionModalOpen = ref(false)
const optionTarget = ref<CompareOption | null>(null)
const optionAnswers = computed(() => (bundle.value?.answers ?? []).filter(a => a.option_id === optionTarget.value?.id))

function editOption(o?: CompareOption) {
  optionTarget.value = o ?? null
  optionModalOpen.value = true
}

function editQuestion(q?: CompareQuestion) {
  openEditor({
    title: q ? 'Edit question' : 'Add question',
    submitLabel: q ? 'Save' : 'Add',
    fields: [
      { key: 'question', label: 'Question', type: 'text', required: true, placeholder: 'e.g. Cost for a small app with Postgres?' },
      { key: 'detail_md', label: 'Detail', type: 'textarea', help: 'What a good answer covers. Markdown works.' }
    ],
    initial: q ? { question: q.question, detail_md: q.detail_md } : undefined,
    save: values => saveEntity('questions', q?.id ?? null, values)
  })
}

function editScenario(s?: CompareScenario) {
  openEditor({
    title: s ? 'Edit use case' : 'Add use case',
    submitLabel: s ? 'Save' : 'Add',
    fields: [
      { key: 'name', label: 'Use case', type: 'text', required: true, placeholder: 'e.g. Static marketing site' },
      { key: 'description_md', label: 'Description', type: 'textarea', rows: 3, help: 'What defines this situation.' },
      { key: 'recommended_option_id', label: 'Best option', type: 'select', items: optionItems.value, placeholder: 'Undecided' },
      { key: 'rationale_md', label: 'Why', type: 'textarea', help: 'Why that option wins here. Markdown works.' }
    ],
    initial: s
      ? { name: s.name, description_md: s.description_md, recommended_option_id: s.recommended_option_id, rationale_md: s.rationale_md }
      : undefined,
    save: values => saveEntity('scenarios', s?.id ?? null, values)
  })
}

// ---- answers ----
const answerOpen = ref(false)
const answerTarget = ref<{ option: CompareOption, question: CompareQuestion } | null>(null)

function openCell(question: CompareQuestion, option: CompareOption) {
  answerTarget.value = { option, question }
  answerOpen.value = true
}

// ---- ordering ----
async function move(kind: 'options' | 'questions' | 'scenarios', id: string, dir: -1 | 1) {
  const list = (kind === 'options' ? options.value : kind === 'questions' ? questions.value : scenarios.value).map(x => x.id)
  const i = list.indexOf(id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= list.length) return
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  const res = await api.call(() => $fetch(`/api/compare/topics/${topicId.value}/reorder`, { method: 'POST', body: { kind, ids: list } }))
  if (res) await load()
}

// ---- deletion ----
const confirmState = ref<{ title: string, message: string, label: string, run: () => Promise<boolean> } | null>(null)
const confirmOpen = ref(false)
const confirmBusy = ref(false)

function confirmDelete(title: string, message: string, label: string, run: () => Promise<boolean>) {
  confirmState.value = { title, message, label, run }
  confirmOpen.value = true
}

async function runConfirm() {
  if (!confirmState.value) return
  confirmBusy.value = true
  const ok = await confirmState.value.run()
  confirmBusy.value = false
  if (ok) confirmOpen.value = false
}

async function deleteEntity(path: EntityPath, id: string) {
  const res = await api.call(() => $fetch(`/api/compare/${path}/${id}`, { method: 'DELETE' }))
  if (!res) return false
  await load()
  return true
}

function deleteTopic() {
  if (!bundle.value) return
  confirmDelete(
    'Delete comparison?',
    `"${bundle.value.topic.name}" is deleted with every option, question, answer and use case in it.`,
    'Delete comparison',
    async () => {
      const res = await api.call(() => $fetch(`/api/compare/topics/${topicId.value}`, { method: 'DELETE' }))
      if (!res) return false
      navigateTo('/compare')
      return true
    }
  )
}

const deleteOption = (o: CompareOption) => confirmDelete('Delete option?', `"${o.name}" is removed with all of its answers.`, 'Delete option', () => deleteEntity('options', o.id))
const deleteQuestion = (q: CompareQuestion) => confirmDelete('Delete question?', `"${q.question}" is removed with all of its answers.`, 'Delete question', () => deleteEntity('questions', q.id))
const deleteScenario = (s: CompareScenario) => confirmDelete('Delete use case?', `"${s.name}" is removed.`, 'Delete use case', () => deleteEntity('scenarios', s.id))

// ---- menus ----
function optionMenu(o: CompareOption, i: number) {
  return [
    [{ label: 'Edit', icon: 'i-lucide-pencil', onSelect: () => editOption(o) }],
    [
      { label: 'Move left', icon: 'i-lucide-arrow-left', disabled: i === 0, onSelect: () => move('options', o.id, -1) },
      { label: 'Move right', icon: 'i-lucide-arrow-right', disabled: i === options.value.length - 1, onSelect: () => move('options', o.id, 1) }
    ],
    [{ label: 'Delete', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => deleteOption(o) }]
  ]
}

function questionMenu(q: CompareQuestion, i: number) {
  return [
    [{ label: 'Edit', icon: 'i-lucide-pencil', onSelect: () => editQuestion(q) }],
    [
      { label: 'Move up', icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => move('questions', q.id, -1) },
      { label: 'Move down', icon: 'i-lucide-arrow-down', disabled: i === questions.value.length - 1, onSelect: () => move('questions', q.id, 1) }
    ],
    [{ label: 'Delete', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => deleteQuestion(q) }]
  ]
}

function scenarioMenu(s: CompareScenario, i: number) {
  return [
    [{ label: 'Edit', icon: 'i-lucide-pencil', onSelect: () => editScenario(s) }],
    [
      { label: 'Move up', icon: 'i-lucide-arrow-up', disabled: i === 0, onSelect: () => move('scenarios', s.id, -1) },
      { label: 'Move down', icon: 'i-lucide-arrow-down', disabled: i === scenarios.value.length - 1, onSelect: () => move('scenarios', s.id, 1) }
    ],
    [{ label: 'Delete', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: () => deleteScenario(s) }]
  ]
}

const topicMenu = computed(() => [[
  { label: 'Edit', icon: 'i-lucide-pencil', onSelect: editTopic },
  { label: 'Delete comparison', icon: 'i-lucide-trash-2', color: 'error' as const, onSelect: deleteTopic }
]])
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="loading"
      class="py-12 text-center text-(--ui-text-muted)"
    >
      Loading…
    </div>

    <UEmpty
      v-else-if="!bundle"
      icon="i-lucide-scale"
      title="Comparison not found"
      :actions="[{ label: 'All comparisons', icon: 'i-lucide-arrow-left', to: '/compare' }]"
    />

    <template v-else>
      <!-- Header -->
      <div class="space-y-3">
        <NuxtLink
          to="/compare"
          class="inline-flex items-center gap-1 text-sm text-(--ui-text-muted) hover:text-(--ui-text)"
        >
          <UIcon name="i-lucide-arrow-left" />
          Comparisons
        </NuxtLink>
        <div class="flex items-start justify-between gap-4">
          <div class="min-w-0">
            <h1 class="text-2xl font-semibold">
              {{ bundle.topic.name }}
            </h1>
            <p class="text-xs text-(--ui-text-muted)">
              Started by {{ bundle.topic.created_by.display_name }} · updated {{ formatCompareDate(bundle.topic.updated_at) }}
            </p>
          </div>
          <UDropdownMenu
            v-if="canWrite"
            :items="topicMenu"
          >
            <UButton
              icon="i-lucide-ellipsis"
              variant="ghost"
              color="neutral"
              aria-label="Comparison actions"
            />
          </UDropdownMenu>
        </div>
        <div
          v-if="bundle.topic.summary_md"
          class="rounded-lg border border-(--ui-border) bg-(--ui-bg-elevated) p-4"
        >
          <CompareMarkdown :body="bundle.topic.summary_md" />
        </div>
        <button
          v-else-if="canWrite"
          type="button"
          class="w-full rounded-lg border border-dashed border-(--ui-border-accented) p-4 text-sm text-(--ui-text-muted) hover:text-(--ui-text) text-left"
          @click="editTopic"
        >
          Add a summary — the conclusion in a few lines, e.g. which option to reach for when.
        </button>
      </div>

      <UTabs
        v-model="tab"
        :items="tabItems"
        :content="false"
        variant="link"
      />

      <!-- Matrix -->
      <section v-if="tab === 'matrix'">
        <UEmpty
          v-if="options.length === 0 || questions.length === 0"
          icon="i-lucide-grid-3x3"
          title="Build the matrix"
          :description="options.length === 0 ? 'Add the options you are comparing — they become the columns.' : 'Add the questions you ask of every option — they become the rows.'"
          :actions="canWrite ? [
            options.length === 0
              ? { label: 'Add option', icon: 'i-lucide-plus', onClick: () => editOption() }
              : { label: 'Add question', icon: 'i-lucide-plus', onClick: () => editQuestion() }
          ] : []"
        />
        <div
          v-else
          class="overflow-x-auto rounded-lg border border-(--ui-border)"
        >
          <table class="w-full text-sm border-collapse">
            <thead>
              <tr class="bg-(--ui-bg-elevated)">
                <th class="sm:sticky sm:left-0 z-10 bg-(--ui-bg-elevated) text-left font-semibold p-2 sm:p-3 w-[38vw] sm:w-auto sm:min-w-56 border-b border-(--ui-border)">
                  Question
                </th>
                <th
                  v-for="(o, i) in options"
                  :key="o.id"
                  class="text-left font-semibold p-2 sm:p-3 min-w-[55vw] sm:min-w-56 border-b border-l border-(--ui-border) align-top"
                >
                  <div class="flex items-start justify-between gap-1">
                    <div class="min-w-0">
                      <div class="flex items-center gap-1">
                        <span class="truncate">{{ o.name }}</span>
                        <a
                          v-if="o.url"
                          :href="o.url"
                          target="_blank"
                          rel="noopener"
                          class="text-(--ui-text-muted) hover:text-(--ui-text)"
                          :aria-label="`${o.name} website`"
                        >
                          <UIcon
                            name="i-lucide-external-link"
                            class="size-3.5"
                          />
                        </a>
                      </div>
                      <div class="text-xs font-normal text-(--ui-text-muted)">
                        {{ verdictTally(o).answered }}/{{ questions.length }} answered
                      </div>
                    </div>
                    <UDropdownMenu
                      v-if="canWrite"
                      :items="optionMenu(o, i)"
                    >
                      <UButton
                        icon="i-lucide-ellipsis-vertical"
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        :aria-label="`${o.name} actions`"
                      />
                    </UDropdownMenu>
                  </div>
                </th>
                <th
                  v-if="canWrite"
                  class="p-3 border-b border-l border-(--ui-border) w-0"
                >
                  <UButton
                    icon="i-lucide-plus"
                    size="xs"
                    variant="soft"
                    aria-label="Add option"
                    @click="editOption()"
                  />
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(q, qi) in questions"
                :key="q.id"
                class="align-top"
              >
                <th class="sm:sticky sm:left-0 z-10 bg-(--ui-bg) text-left font-medium p-2 sm:p-3 w-[38vw] sm:w-auto break-words border-b border-(--ui-border)">
                  <div class="flex items-start justify-between gap-1">
                    <div class="min-w-0">
                      <div>{{ q.question }}</div>
                      <div
                        v-if="q.detail_md"
                        class="hidden sm:block text-xs font-normal text-(--ui-text-muted) mt-0.5"
                      >
                        {{ compareExcerpt(q.detail_md, 120) }}
                      </div>
                    </div>
                    <UDropdownMenu
                      v-if="canWrite"
                      :items="questionMenu(q, qi)"
                    >
                      <UButton
                        icon="i-lucide-ellipsis-vertical"
                        variant="ghost"
                        color="neutral"
                        size="xs"
                        :aria-label="`${q.question} actions`"
                      />
                    </UDropdownMenu>
                  </div>
                </th>
                <td
                  v-for="o in options"
                  :key="o.id"
                  class="p-0 border-b border-l border-(--ui-border)"
                >
                  <button
                    type="button"
                    class="w-full h-full min-h-16 text-left p-2 sm:p-3 space-y-1.5 hover:bg-(--ui-bg-elevated) transition-colors"
                    @click="openCell(q, o)"
                  >
                    <template v-if="cell(q, o)">
                      <CompareVerdictBadge
                        v-if="cell(q, o)!.verdict"
                        :verdict="cell(q, o)!.verdict!"
                        size="xs"
                      />
                      <p
                        v-if="cell(q, o)!.answer_md"
                        class="text-(--ui-text-toned) line-clamp-4"
                      >
                        {{ compareExcerpt(cell(q, o)!.answer_md, 280) }}
                      </p>
                    </template>
                    <span
                      v-else
                      class="text-(--ui-text-dimmed)"
                    >{{ canWrite ? 'Answer…' : '—' }}</span>
                    <span
                      v-if="cell(q, o)?.notes_md"
                      class="flex items-center gap-1 text-xs text-(--ui-text-muted)"
                    >
                      <UIcon name="i-lucide-book-open" />
                      Research notes
                    </span>
                  </button>
                </td>
                <td
                  v-if="canWrite"
                  class="border-b border-l border-(--ui-border)"
                />
              </tr>
              <tr v-if="canWrite">
                <td
                  class="sm:sticky sm:left-0 bg-(--ui-bg) p-2"
                  :colspan="1"
                >
                  <UButton
                    icon="i-lucide-plus"
                    size="xs"
                    variant="ghost"
                    @click="editQuestion()"
                  >
                    Add question
                  </UButton>
                </td>
                <td :colspan="options.length + 1" />
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Use cases -->
      <section
        v-else-if="tab === 'scenarios'"
        class="space-y-3"
      >
        <div
          v-if="canWrite && scenarios.length"
          class="flex justify-end"
        >
          <UButton
            icon="i-lucide-plus"
            size="sm"
            @click="editScenario()"
          >
            Add use case
          </UButton>
        </div>
        <UEmpty
          v-if="scenarios.length === 0"
          icon="i-lucide-target"
          title="No use cases yet"
          description="Name the situations the choice depends on — a static site, a large app, a tight budget — and record which option wins for each."
          :actions="canWrite ? [{ label: 'Add use case', icon: 'i-lucide-plus', onClick: () => editScenario() }] : []"
        />
        <div
          v-for="(s, i) in scenarios"
          :key="s.id"
          class="rounded-lg border border-(--ui-border) bg-(--ui-bg-elevated) p-4 space-y-3"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 space-y-1">
              <h3 class="font-semibold">
                {{ s.name }}
              </h3>
              <CompareMarkdown
                v-if="s.description_md"
                :body="s.description_md"
                class="text-sm text-(--ui-text-muted)"
              />
            </div>
            <UDropdownMenu
              v-if="canWrite"
              :items="scenarioMenu(s, i)"
            >
              <UButton
                icon="i-lucide-ellipsis-vertical"
                variant="ghost"
                color="neutral"
                size="xs"
                :aria-label="`${s.name} actions`"
              />
            </UDropdownMenu>
          </div>
          <div class="flex items-center gap-2 text-sm">
            <span class="text-(--ui-text-muted)">Best option</span>
            <UBadge
              v-if="optionName(s.recommended_option_id)"
              color="success"
              variant="subtle"
              icon="i-lucide-trophy"
            >
              {{ optionName(s.recommended_option_id) }}
            </UBadge>
            <span
              v-else
              class="text-(--ui-text-dimmed)"
            >Undecided</span>
          </div>
          <CompareMarkdown
            v-if="s.rationale_md"
            :body="s.rationale_md"
          />
        </div>
      </section>

      <!-- Options -->
      <section
        v-else-if="tab === 'options'"
        class="space-y-3"
      >
        <div
          v-if="canWrite && options.length"
          class="flex justify-end"
        >
          <UButton
            icon="i-lucide-plus"
            size="sm"
            @click="editOption()"
          >
            Add option
          </UButton>
        </div>
        <UEmpty
          v-if="options.length === 0"
          icon="i-lucide-columns-3"
          title="No options yet"
          description="Add the things you are comparing."
          :actions="canWrite ? [{ label: 'Add option', icon: 'i-lucide-plus', onClick: () => editOption() }] : []"
        />
        <div class="grid gap-3 md:grid-cols-2">
          <div
            v-for="(o, i) in options"
            :key="o.id"
            class="rounded-lg border border-(--ui-border) bg-(--ui-bg-elevated) p-4 space-y-3"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="font-semibold">
                  {{ o.name }}
                </h3>
                <a
                  v-if="o.url"
                  :href="o.url"
                  target="_blank"
                  rel="noopener"
                  class="text-xs text-(--ui-text-muted) hover:underline"
                >{{ compareHostname(o.url) }}</a>
              </div>
              <UDropdownMenu
                v-if="canWrite"
                :items="optionMenu(o, i)"
              >
                <UButton
                  icon="i-lucide-ellipsis-vertical"
                  variant="ghost"
                  color="neutral"
                  size="xs"
                  :aria-label="`${o.name} actions`"
                />
              </UDropdownMenu>
            </div>
            <CompareMarkdown
              v-if="o.summary_md"
              :body="o.summary_md"
              class="text-sm"
            />
            <div class="flex flex-wrap items-center gap-1.5">
              <template
                v-for="v in COMPARE_VERDICTS"
                :key="v"
              >
                <UBadge
                  v-if="verdictTally(o).counts[v]"
                  :color="COMPARE_VERDICT_COLORS[v]"
                  variant="subtle"
                  size="sm"
                >
                  {{ verdictTally(o).counts[v] }} {{ COMPARE_VERDICT_LABELS[v].toLowerCase() }}
                </UBadge>
              </template>
              <span class="text-xs text-(--ui-text-muted)">
                {{ verdictTally(o).answered }}/{{ questions.length }} answered
              </span>
            </div>
            <div
              v-if="scenarios.some(s => s.recommended_option_id === o.id)"
              class="flex flex-wrap items-center gap-1.5 text-xs"
            >
              <span class="text-(--ui-text-muted)">Best for</span>
              <UBadge
                v-for="s in scenarios.filter(x => x.recommended_option_id === o.id)"
                :key="s.id"
                color="success"
                variant="outline"
                size="sm"
              >
                {{ s.name }}
              </UBadge>
            </div>
          </div>
        </div>
      </section>
    </template>

    <CompareEditModal
      v-if="editor"
      v-model:open="editorOpen"
      :title="editor.title"
      :fields="editor.fields"
      :initial="editor.initial"
      :submit-label="editor.submitLabel"
      :save="editor.save"
    />

    <CompareAnswerModal
      v-model:open="answerOpen"
      :option="answerTarget?.option ?? null"
      :question="answerTarget?.question ?? null"
      :answer="answerTarget ? cell(answerTarget.question, answerTarget.option) : null"
      :can-write="canWrite"
      @saved="load"
    />

    <CompareOptionModal
      v-model:open="optionModalOpen"
      :topic-id="topicId"
      :option="optionTarget"
      :questions="questions"
      :answers="optionAnswers"
      @saved="load"
    />

    <UModal
      v-model:open="confirmOpen"
      :title="confirmState?.title"
    >
      <template #body>
        <p class="text-sm">
          {{ confirmState?.message }}
        </p>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton
            variant="ghost"
            :disabled="confirmBusy"
            @click="confirmOpen = false"
          >
            Cancel
          </UButton>
          <UButton
            color="error"
            :loading="confirmBusy"
            @click="runConfirm"
          >
            {{ confirmState?.label }}
          </UButton>
        </div>
      </template>
    </UModal>
  </div>
</template>
