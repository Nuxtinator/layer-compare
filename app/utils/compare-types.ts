import type { CompareVerdict } from './compare-verdicts'

export interface CompareUser {
  id: string
  display_name: string
  avatar: string
}

export interface CompareTopicSummary {
  id: string
  name: string
  summary_md: string | null
  options_count: number
  questions_count: number
  scenarios_count: number
  updated_at: string
}

export interface CompareTopic {
  id: string
  name: string
  summary_md: string | null
  created_by: CompareUser
  created_at: string
  updated_at: string
}

export interface CompareOption {
  id: string
  name: string
  url: string | null
  summary_md: string | null
  position: number
}

export interface CompareQuestion {
  id: string
  question: string
  detail_md: string | null
  position: number
}

export interface CompareAnswer {
  id: string
  question_id: string
  option_id: string
  answer_md: string | null
  verdict: CompareVerdict | null
  notes_md: string | null
  updated_by: CompareUser | null
  updated_at: string
}

export interface CompareScenario {
  id: string
  name: string
  description_md: string | null
  recommended_option_id: string | null
  rationale_md: string | null
  position: number
}

export interface CompareTopicBundle {
  topic: CompareTopic
  options: CompareOption[]
  questions: CompareQuestion[]
  answers: CompareAnswer[]
  scenarios: CompareScenario[]
}

export interface CompareField {
  key: string
  label: string
  type: 'text' | 'url' | 'textarea' | 'select'
  required?: boolean
  placeholder?: string
  help?: string
  rows?: number
  items?: { label: string, value: string }[]
}
