<script setup lang="ts">
import { COMPARE_VERDICT_COLORS, COMPARE_VERDICT_ICONS, COMPARE_VERDICT_LABELS, type CompareVerdict } from '../../utils/compare-verdicts'

defineProps<{ verdict: CompareVerdict, size?: 'xs' | 'sm' | 'md' }>()
</script>

<template>
  <UBadge
    :color="COMPARE_VERDICT_COLORS[verdict]"
    :icon="COMPARE_VERDICT_ICONS[verdict]"
    variant="subtle"
    :size="size ?? 'sm'"
  >
    {{ COMPARE_VERDICT_LABELS[verdict] }}
  </UBadge>
</template>
