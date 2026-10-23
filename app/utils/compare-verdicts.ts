// How well an option answers a question. Only the key is stored; labels,
// colors and ordering live here so adding or renaming a verdict is a code change.

export const COMPARE_VERDICTS = ['excellent', 'good', 'fair', 'poor', 'no'] as const

export type CompareVerdict = typeof COMPARE_VERDICTS[number]

export const COMPARE_VERDICT_LABELS: Record<CompareVerdict, string> = {
  excellent: 'Excellent',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
  no: 'No'
}

export const COMPARE_VERDICT_COLORS: Record<CompareVerdict, 'success' | 'info' | 'warning' | 'error' | 'neutral'> = {
  excellent: 'success',
  good: 'info',
  fair: 'warning',
  poor: 'error',
  no: 'neutral'
}

export const COMPARE_VERDICT_ICONS: Record<CompareVerdict, string> = {
  excellent: 'i-lucide-circle-check-big',
  good: 'i-lucide-thumbs-up',
  fair: 'i-lucide-circle-minus',
  poor: 'i-lucide-thumbs-down',
  no: 'i-lucide-circle-x'
}

export function isCompareVerdict(v: unknown): v is CompareVerdict {
  return typeof v === 'string' && (COMPARE_VERDICTS as readonly string[]).includes(v)
}
