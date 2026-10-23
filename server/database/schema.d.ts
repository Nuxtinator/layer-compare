// Adds the compare tables to the host schema by merging into core's global
// `NuxtinatorDatabaseTables` registry.
import type { ColumnType, Generated } from 'kysely'

type Timestamp = ColumnType<Date, Date | string | undefined, Date | string>

export interface CompareTopicsTable {
  id: Generated<string>
  name: string
  summary_md: string | null
  created_by: string
  created_at: Timestamp
  updated_at: Timestamp
}

export interface CompareOptionsTable {
  id: Generated<string>
  topic_id: string
  name: string
  url: string | null
  summary_md: string | null
  position: Generated<number>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface CompareQuestionsTable {
  id: Generated<string>
  topic_id: string
  question: string
  detail_md: string | null
  position: Generated<number>
  created_at: Timestamp
  updated_at: Timestamp
}

export interface CompareAnswersTable {
  id: Generated<string>
  topic_id: string
  question_id: string
  option_id: string
  answer_md: string | null
  verdict: string | null
  notes_md: string | null
  updated_by: string | null
  created_at: Timestamp
  updated_at: Timestamp
}

export interface CompareScenariosTable {
  id: Generated<string>
  topic_id: string
  name: string
  description_md: string | null
  recommended_option_id: string | null
  rationale_md: string | null
  position: Generated<number>
  created_at: Timestamp
  updated_at: Timestamp
}

declare global {
  interface NuxtinatorDatabaseTables {
    compare_topics: CompareTopicsTable
    compare_options: CompareOptionsTable
    compare_questions: CompareQuestionsTable
    compare_answers: CompareAnswersTable
    compare_scenarios: CompareScenariosTable
  }
}
