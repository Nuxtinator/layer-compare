<script setup lang="ts">
// Toggle buttons for a cell's verdict; clicking the selected one clears it.
import { COMPARE_VERDICTS, COMPARE_VERDICT_COLORS, COMPARE_VERDICT_ICONS, COMPARE_VERDICT_LABELS, type CompareVerdict } from '../../utils/compare-verdicts'

const verdict = defineModel<CompareVerdict | null>({ default: null })
</script>

<template>
  <div class="flex flex-wrap gap-1.5">
    <UButton
      v-for="v in COMPARE_VERDICTS"
      :key="v"
      :color="COMPARE_VERDICT_COLORS[v]"
      :variant="verdict === v ? 'solid' : 'outline'"
      :icon="COMPARE_VERDICT_ICONS[v]"
      size="xs"
      @click="verdict = verdict === v ? null : v"
    >
      {{ COMPARE_VERDICT_LABELS[v] }}
    </UButton>
  </div>
</template>
