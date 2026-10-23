<script setup lang="ts">
import type { CompareField, CompareTopicSummary } from '../../utils/compare-types'
import { compareExcerpt, formatCompareDate } from '../../utils/compare-format'
import { useCompareApi } from '../../composables/useCompareApi'

definePageMeta({
  middleware: 'auth'
})

const api = useCompareApi()
const { hasPermission } = usePermissions()
const canWrite = computed(() => hasPermission('compare.write'))

const topics = ref<CompareTopicSummary[]>([])
const loading = ref(true)

async function load() {
  const res = await api.call(() => $fetch<{ topics: CompareTopicSummary[] }>('/api/compare/topics'))
  if (res) topics.value = res.topics
  loading.value = false
}

onMounted(load)

const createOpen = ref(false)
const topicFields: CompareField[] = [
  { key: 'name', label: 'Name', type: 'text', required: true, placeholder: 'e.g. Hosting providers' },
  { key: 'summary_md', label: 'Summary', type: 'textarea', help: 'The overall conclusion, once you have one. Markdown works.' }
]

async function createTopic(values: Record<string, string | null>) {
  const res = await api.call(() => $fetch<{ topic: { id: string } }>('/api/compare/topics', { method: 'POST', body: values }))
  if (!res) return false
  navigateTo(`/compare/${res.topic.id}`)
  return true
}
</script>

<template>
  <div class="max-w-5xl mx-auto space-y-6">
    <div class="flex items-center justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold">
          Compare
        </h1>
        <p class="text-sm text-(--ui-text-muted)">
          Options side by side: the questions you ask of each, the answers, and which one wins for which use case.
        </p>
      </div>
      <UButton
        v-if="canWrite"
        icon="i-lucide-plus"
        @click="createOpen = true"
      >
        New comparison
      </UButton>
    </div>

    <div
      v-if="loading"
      class="py-12 text-center text-(--ui-text-muted)"
    >
      Loading…
    </div>

    <UEmpty
      v-else-if="topics.length === 0"
      icon="i-lucide-scale"
      title="No comparisons yet"
      description="Start one for anything you're choosing between: hosting providers, dictation apps, databases…"
      :actions="canWrite ? [{ label: 'New comparison', icon: 'i-lucide-plus', onClick: () => { createOpen = true } }] : []"
    />

    <div
      v-else
      class="grid gap-3 sm:grid-cols-2"
    >
      <NuxtLink
        v-for="t in topics"
        :key="t.id"
        :to="`/compare/${t.id}`"
        class="rounded-lg border border-(--ui-border) bg-(--ui-bg-elevated) hover:border-(--ui-border-accented) transition-colors p-4 flex flex-col gap-2"
      >
        <div class="flex items-baseline justify-between gap-2">
          <h2 class="font-semibold truncate">
            {{ t.name }}
          </h2>
          <span class="text-xs text-(--ui-text-muted) shrink-0">{{ formatCompareDate(t.updated_at) }}</span>
        </div>
        <p
          v-if="t.summary_md"
          class="text-sm text-(--ui-text-muted) line-clamp-2"
        >
          {{ compareExcerpt(t.summary_md, 220) }}
        </p>
        <div class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-(--ui-text-muted) mt-auto pt-1">
          <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-columns-3" />{{ t.options_count }} options</span>
          <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-circle-help" />{{ t.questions_count }} questions</span>
          <span class="inline-flex items-center gap-1"><UIcon name="i-lucide-target" />{{ t.scenarios_count }} use cases</span>
        </div>
      </NuxtLink>
    </div>

    <CompareEditModal
      v-model:open="createOpen"
      title="New comparison"
      submit-label="Create"
      :fields="topicFields"
      :save="createTopic"
    />
  </div>
</template>
