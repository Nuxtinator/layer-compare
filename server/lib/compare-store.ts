// Every read and write the compare app performs, shared by the REST routes and
// the MCP tools so both surfaces validate and behave identically. Callers own
// the transaction (and with it the org scope and permission check).
import type { H3Event } from 'h3'
import type { Transaction } from 'kysely'
import { sql } from 'kysely'
import { z } from 'zod'
import type { Database } from '#core/server/database/schema'
import { COMPARE_VERDICTS } from '../../app/utils/compare-verdicts'

export type Tx = Transaction<Database>

export const uuid = z.string().uuid()

const name = z.string().trim().min(1).max(200)
const markdown = z.string().max(50000).nullable().optional()
const link = z.union([z.literal(''), z.string().trim().url().max(2000)]).nullable().optional()

// Patch semantics for optional text: undefined leaves the column alone, null or
// blank clears it.
function clean(v: string | null | undefined): string | null | undefined {
  if (v === undefined) return undefined
  if (v === null) return null
  const t = v.trim()
  return t === '' ? null : t
}

function defined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>
}

// ─── Schemas ────────────────────────────────────────────────────────────────

export const TopicCreate = z.object({ name, summary_md: markdown }).strict()
export const TopicPatch = TopicCreate.partial().strict()

// An option's answers can be saved with it, one entry per question.
export const OptionAnswer = z.object({
  question_id: uuid,
  answer_md: markdown,
  verdict: z.enum(COMPARE_VERDICTS).nullable().optional(),
  notes_md: markdown
}).strict()

export const OptionCreate = z.object({
  topic_id: uuid,
  name,
  url: link,
  summary_md: markdown,
  answers: z.array(OptionAnswer).max(500).optional()
}).strict()
export const OptionPatch = OptionCreate.omit({ topic_id: true }).partial().strict()

export const QuestionCreate = z.object({
  topic_id: uuid,
  question: z.string().trim().min(1).max(500),
  detail_md: markdown
}).strict()
export const QuestionPatch = QuestionCreate.omit({ topic_id: true }).partial().strict()

export const ScenarioCreate = z.object({
  topic_id: uuid,
  name,
  description_md: markdown,
  recommended_option_id: uuid.nullable().optional(),
  rationale_md: markdown
}).strict()
export const ScenarioPatch = ScenarioCreate.omit({ topic_id: true }).partial().strict()

export const AnswerSet = OptionAnswer.extend({ option_id: uuid }).strict()

export const REORDER_KINDS = ['options', 'questions', 'scenarios'] as const
export const Reorder = z.object({
  kind: z.enum(REORDER_KINDS),
  ids: z.array(uuid).min(1).max(500)
}).strict()

export const ENTITY_KINDS = ['option', 'question', 'scenario'] as const
export type EntityKind = typeof ENTITY_KINDS[number]

// ─── HTTP helpers ───────────────────────────────────────────────────────────

export function parseBody<T extends z.ZodTypeAny>(schema: T, body: unknown): z.infer<T> {
  const parsed = schema.safeParse(body ?? {})
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid body', data: parsed.error.flatten() })
  }
  return parsed.data
}

export function requireId(event: H3Event): string {
  const id = getRouterParam(event, 'id')
  if (!id || !uuid.safeParse(id).success) {
    throw createError({ statusCode: 404, statusMessage: 'Not found' })
  }
  return id
}

// ─── Shared lookups ─────────────────────────────────────────────────────────

type ChildTable = 'compare_options' | 'compare_questions' | 'compare_scenarios'

const KIND_TABLE: Record<EntityKind, ChildTable> = {
  option: 'compare_options',
  question: 'compare_questions',
  scenario: 'compare_scenarios'
}

const KIND_LABEL: Record<EntityKind, string> = {
  option: 'Option',
  question: 'Question',
  scenario: 'Use case'
}

export async function requireTopic(tx: Tx, id: string) {
  const topic = await tx.selectFrom('compare_topics').selectAll().where('id', '=', id).executeTakeFirst()
  if (!topic) throw createError({ statusCode: 404, statusMessage: 'Comparison not found' })
  return topic
}

async function requireChild(tx: Tx, kind: EntityKind, id: string): Promise<{ id: string, topic_id: string }> {
  const row = await tx.selectFrom(KIND_TABLE[kind]).select(['id', 'topic_id']).where('id', '=', id).executeTakeFirst()
  if (!row) throw createError({ statusCode: 404, statusMessage: `${KIND_LABEL[kind]} not found` })
  return row
}

// Cross-references (an answer's option and question, a use case's pick)
// must point inside the same comparison.
async function assertInTopic(tx: Tx, kind: 'option' | 'question', id: string | null | undefined, topicId: string) {
  if (!id) return
  const row = await tx.selectFrom(KIND_TABLE[kind]).select('topic_id').where('id', '=', id).executeTakeFirst()
  if (!row || row.topic_id !== topicId) {
    throw createError({ statusCode: 400, statusMessage: `${KIND_LABEL[kind]} ${id} is not part of this comparison` })
  }
}

async function nextPosition(tx: Tx, table: ChildTable, topicId: string): Promise<number> {
  const result = await sql<{ max: number | null }>`
    select max(position) as max from ${sql.table(table)} where topic_id = ${topicId}
  `.execute(tx)
  return (result.rows[0]?.max ?? -1) + 1
}

// Any change beneath a comparison bumps its updated_at so the list sorts by activity.
async function touchTopic(tx: Tx, topicId: string): Promise<void> {
  await tx.updateTable('compare_topics').set({ updated_at: sql`now()` }).where('id', '=', topicId).execute()
}

interface UserSummary { id: string, display_name: string, avatar: string }

async function loadUsers(tx: Tx, ids: Iterable<string | null | undefined>): Promise<Map<string, UserSummary>> {
  const unique = [...new Set([...ids].filter((v): v is string => !!v))]
  const map = new Map<string, UserSummary>()
  if (unique.length === 0) return map
  const rows = await tx.selectFrom('users').select(['id', 'display_name', 'avatar']).where('id', 'in', unique).execute()
  for (const r of rows) map.set(r.id, r)
  return map
}

function userOrUnknown(map: Map<string, UserSummary>, id: string): UserSummary {
  return map.get(id) ?? { id, display_name: 'Unknown user', avatar: '' }
}

// ─── Topics ─────────────────────────────────────────────────────────────────

export async function listTopics(tx: Tx) {
  return await tx
    .selectFrom('compare_topics as t')
    .select([
      't.id', 't.name', 't.summary_md', 't.updated_at',
      sql<number>`(select count(*)::int from compare_options o where o.topic_id = t.id)`.as('options_count'),
      sql<number>`(select count(*)::int from compare_questions q where q.topic_id = t.id)`.as('questions_count'),
      sql<number>`(select count(*)::int from compare_scenarios s where s.topic_id = t.id)`.as('scenarios_count')
    ])
    .orderBy('t.updated_at', 'desc')
    .execute()
}

export async function getTopicBundle(tx: Tx, id: string) {
  const topic = await requireTopic(tx, id)
  const [options, questions, answers, scenarios] = await Promise.all([
    tx.selectFrom('compare_options').select(['id', 'name', 'url', 'summary_md', 'position'])
      .where('topic_id', '=', id).orderBy('position').orderBy('created_at').execute(),
    tx.selectFrom('compare_questions').select(['id', 'question', 'detail_md', 'position'])
      .where('topic_id', '=', id).orderBy('position').orderBy('created_at').execute(),
    tx.selectFrom('compare_answers').select(['id', 'question_id', 'option_id', 'answer_md', 'verdict', 'notes_md', 'updated_by', 'updated_at'])
      .where('topic_id', '=', id).execute(),
    tx.selectFrom('compare_scenarios').select(['id', 'name', 'description_md', 'recommended_option_id', 'rationale_md', 'position'])
      .where('topic_id', '=', id).orderBy('position').orderBy('created_at').execute()
  ])
  const users = await loadUsers(tx, [topic.created_by, ...answers.map(a => a.updated_by)])

  return {
    topic: {
      id: topic.id,
      name: topic.name,
      summary_md: topic.summary_md,
      created_by: userOrUnknown(users, topic.created_by),
      created_at: topic.created_at,
      updated_at: topic.updated_at
    },
    options,
    questions,
    answers: answers.map(({ updated_by, ...a }) => ({ ...a, updated_by: updated_by ? userOrUnknown(users, updated_by) : null })),
    scenarios
  }
}

export async function createTopic(tx: Tx, userId: string, input: z.infer<typeof TopicCreate>) {
  return await tx
    .insertInto('compare_topics')
    .values({ name: input.name, summary_md: clean(input.summary_md) ?? null, created_by: userId })
    .returning(['id', 'name', 'summary_md'])
    .executeTakeFirstOrThrow()
}

export async function updateTopic(tx: Tx, id: string, patch: z.infer<typeof TopicPatch>) {
  const topic = await tx
    .updateTable('compare_topics')
    .set({ ...defined({ name: patch.name, summary_md: clean(patch.summary_md) }), updated_at: sql`now()` })
    .where('id', '=', id)
    .returning(['id', 'name', 'summary_md'])
    .executeTakeFirst()
  if (!topic) throw createError({ statusCode: 404, statusMessage: 'Comparison not found' })
  return topic
}

export async function deleteTopic(tx: Tx, id: string) {
  const res = await tx.deleteFrom('compare_topics').where('id', '=', id).executeTakeFirst()
  if (!res.numDeletedRows) throw createError({ statusCode: 404, statusMessage: 'Comparison not found' })
}

// ─── Options / questions / use cases ────────────────────────────────────────

async function saveOptionAnswers(tx: Tx, userId: string, optionId: string, answers: z.infer<typeof OptionAnswer>[] | undefined) {
  for (const a of answers ?? []) {
    await setAnswer(tx, userId, { ...a, option_id: optionId })
  }
}

export async function createOption(tx: Tx, userId: string, input: z.infer<typeof OptionCreate>) {
  await requireTopic(tx, input.topic_id)
  const row = await tx
    .insertInto('compare_options')
    .values({
      topic_id: input.topic_id,
      name: input.name,
      url: clean(input.url) ?? null,
      summary_md: clean(input.summary_md) ?? null,
      position: await nextPosition(tx, 'compare_options', input.topic_id)
    })
    .returning(['id', 'topic_id', 'name', 'url', 'summary_md', 'position'])
    .executeTakeFirstOrThrow()
  await saveOptionAnswers(tx, userId, row.id, input.answers)
  await touchTopic(tx, input.topic_id)
  return row
}

export async function updateOption(tx: Tx, userId: string, id: string, patch: z.infer<typeof OptionPatch>) {
  const { topic_id } = await requireChild(tx, 'option', id)
  const row = await tx
    .updateTable('compare_options')
    .set({ ...defined({ name: patch.name, url: clean(patch.url), summary_md: clean(patch.summary_md) }), updated_at: sql`now()` })
    .where('id', '=', id)
    .returning(['id', 'topic_id', 'name', 'url', 'summary_md', 'position'])
    .executeTakeFirstOrThrow()
  await saveOptionAnswers(tx, userId, id, patch.answers)
  await touchTopic(tx, topic_id)
  return row
}

export async function createQuestion(tx: Tx, input: z.infer<typeof QuestionCreate>) {
  await requireTopic(tx, input.topic_id)
  const row = await tx
    .insertInto('compare_questions')
    .values({
      topic_id: input.topic_id,
      question: input.question,
      detail_md: clean(input.detail_md) ?? null,
      position: await nextPosition(tx, 'compare_questions', input.topic_id)
    })
    .returning(['id', 'topic_id', 'question', 'detail_md', 'position'])
    .executeTakeFirstOrThrow()
  await touchTopic(tx, input.topic_id)
  return row
}

export async function updateQuestion(tx: Tx, id: string, patch: z.infer<typeof QuestionPatch>) {
  const { topic_id } = await requireChild(tx, 'question', id)
  const row = await tx
    .updateTable('compare_questions')
    .set({ ...defined({ question: patch.question, detail_md: clean(patch.detail_md) }), updated_at: sql`now()` })
    .where('id', '=', id)
    .returning(['id', 'topic_id', 'question', 'detail_md', 'position'])
    .executeTakeFirstOrThrow()
  await touchTopic(tx, topic_id)
  return row
}

export async function createScenario(tx: Tx, input: z.infer<typeof ScenarioCreate>) {
  await requireTopic(tx, input.topic_id)
  await assertInTopic(tx, 'option', input.recommended_option_id, input.topic_id)
  const row = await tx
    .insertInto('compare_scenarios')
    .values({
      topic_id: input.topic_id,
      name: input.name,
      description_md: clean(input.description_md) ?? null,
      recommended_option_id: input.recommended_option_id ?? null,
      rationale_md: clean(input.rationale_md) ?? null,
      position: await nextPosition(tx, 'compare_scenarios', input.topic_id)
    })
    .returning(['id', 'topic_id', 'name', 'description_md', 'recommended_option_id', 'rationale_md', 'position'])
    .executeTakeFirstOrThrow()
  await touchTopic(tx, input.topic_id)
  return row
}

export async function updateScenario(tx: Tx, id: string, patch: z.infer<typeof ScenarioPatch>) {
  const { topic_id } = await requireChild(tx, 'scenario', id)
  await assertInTopic(tx, 'option', patch.recommended_option_id, topic_id)
  const row = await tx
    .updateTable('compare_scenarios')
    .set({
      ...defined({
        name: patch.name,
        description_md: clean(patch.description_md),
        recommended_option_id: patch.recommended_option_id,
        rationale_md: clean(patch.rationale_md)
      }),
      updated_at: sql`now()`
    })
    .where('id', '=', id)
    .returning(['id', 'topic_id', 'name', 'description_md', 'recommended_option_id', 'rationale_md', 'position'])
    .executeTakeFirstOrThrow()
  await touchTopic(tx, topic_id)
  return row
}

export async function deleteEntity(tx: Tx, kind: EntityKind, id: string): Promise<{ topic_id: string }> {
  const { topic_id } = await requireChild(tx, kind, id)
  await tx.deleteFrom(KIND_TABLE[kind]).where('id', '=', id).execute()
  await touchTopic(tx, topic_id)
  return { topic_id }
}

export async function reorder(tx: Tx, topicId: string, input: z.infer<typeof Reorder>) {
  await requireTopic(tx, topicId)
  const table = `compare_${input.kind}` as ChildTable
  const existing = await tx.selectFrom(table).select('id').where('topic_id', '=', topicId).execute()
  const want = new Set(input.ids)
  if (want.size !== input.ids.length || existing.length !== want.size || existing.some(r => !want.has(r.id))) {
    throw createError({ statusCode: 400, statusMessage: `ids must list every ${input.kind.replace(/s$/, '')} in this comparison exactly once` })
  }
  for (const [position, id] of input.ids.entries()) {
    await tx.updateTable(table).set({ position }).where('id', '=', id).execute()
  }
  await touchTopic(tx, topicId)
}

// ─── Answers ────────────────────────────────────────────────────────────────

// Fields left out keep their current value; null or blank clears them. A cell
// with no answer, verdict or notes is removed rather than stored empty.
export async function setAnswer(tx: Tx, userId: string, input: z.infer<typeof AnswerSet>) {
  const question = await requireChild(tx, 'question', input.question_id)
  await assertInTopic(tx, 'option', input.option_id, question.topic_id)

  const existing = await tx
    .selectFrom('compare_answers')
    .select(['answer_md', 'verdict', 'notes_md'])
    .where('question_id', '=', input.question_id)
    .where('option_id', '=', input.option_id)
    .executeTakeFirst()

  const answerMd = input.answer_md === undefined ? (existing?.answer_md ?? null) : (clean(input.answer_md) ?? null)
  const verdict = input.verdict === undefined ? (existing?.verdict ?? null) : input.verdict
  const notesMd = input.notes_md === undefined ? (existing?.notes_md ?? null) : (clean(input.notes_md) ?? null)

  await touchTopic(tx, question.topic_id)

  if (!answerMd && !verdict && !notesMd) {
    await tx
      .deleteFrom('compare_answers')
      .where('question_id', '=', input.question_id)
      .where('option_id', '=', input.option_id)
      .execute()
    return null
  }

  return await tx
    .insertInto('compare_answers')
    .values({
      topic_id: question.topic_id,
      question_id: input.question_id,
      option_id: input.option_id,
      answer_md: answerMd,
      verdict,
      notes_md: notesMd,
      updated_by: userId
    })
    .onConflict(oc => oc.columns(['question_id', 'option_id']).doUpdateSet({
      answer_md: answerMd,
      verdict,
      notes_md: notesMd,
      updated_by: userId,
      updated_at: sql`now()`
    }))
    .returning(['id', 'question_id', 'option_id', 'answer_md', 'verdict', 'notes_md'])
    .executeTakeFirstOrThrow()
}
