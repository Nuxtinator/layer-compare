// MCP tool definitions for the compare layer.
//
// Read tools use scope `compare.read`; write tools use `compare.write`. Every
// tool takes an optional `org` slug and runs inside `runInOrgTransaction`,
// which in multi mode resolves the org (the `org` input, else the
// `X-Active-Org` header), enforces the bearer's membership and sets the
// `app.current_org` GUC; in single mode it is a plain transaction.
//
// Vocabulary: a comparison (topic) holds options (the things compared), and
// questions (what is asked of every option). Each option × question cell holds
// an answer, a verdict and research notes (sources, excerpts, findings).
// Use cases (scenarios) name a situation and the option recommended for it.

import { z } from 'zod'
import type { Kysely } from 'kysely'
import { defineMcpTool, mcpError, mcpLog, type McpToolContext } from '#mcp-layer'
import type { Database as CoreDatabase } from '#core/server/database/schema'
import { runInOrgTransaction } from '#tenant/server'
import { COMPARE_VERDICTS } from '../../app/utils/compare-verdicts'
import {
  AnswerSet,
  OptionAnswer,
  OptionCreate,
  OptionPatch,
  QuestionCreate,
  QuestionPatch,
  REORDER_KINDS,
  ScenarioCreate,
  ScenarioPatch,
  TopicCreate,
  TopicPatch,
  createOption,
  createQuestion,
  createScenario,
  createTopic,
  deleteEntity,
  deleteTopic,
  getTopicBundle,
  listTopics,
  reorder,
  setAnswer,
  updateOption,
  updateQuestion,
  updateScenario,
  updateTopic,
  uuid,
  type Tx
} from '../lib/compare-store'

const orgInput = z.string().min(1).max(64).optional()
  .describe('Org slug to operate in. Defaults to the X-Active-Org header sent by the client.')

const markdownInput = z.string().max(50000).nullable().optional()
const urlInput = z.string().max(2000).nullable().optional()

// The mcp-audit layer types its executor against the core-only schema;
// compare transactions carry the augmented Database type. Same object at runtime.
function asAuditExecutor(tx: unknown): Kysely<CoreDatabase> {
  return tx as Kysely<CoreDatabase>
}

function textResult(text: string, structured?: Record<string, unknown>) {
  return {
    content: [{ type: 'text' as const, text }],
    ...(structured ? { structuredContent: structured } : {})
  }
}

// Dates become ISO strings so the payload is plain JSON.
function plain<T>(value: T): Record<string, unknown> {
  return JSON.parse(JSON.stringify(value)) as Record<string, unknown>
}

async function inOrg<T>(ctx: McpToolContext, org: string | undefined, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return await runInOrgTransaction(ctx.event, { org, userId: ctx.auth.userId }, tx => fn(tx as unknown as Tx))
}

// ─── Read tools ─────────────────────────────────────────────────────────────

export const listTopicsTool = defineMcpTool({
  name: 'compare_list_topics',
  title: 'List Comparisons',
  description: 'List comparisons (e.g. "Hosting providers", "Dictation apps") in the active org with counts of options, questions and use cases. Call this first to find an existing comparison before creating a new one.',
  appId: 'compare',
  scope: 'compare.read',
  input: z.object({ org: orgInput }).strict(),
  handler: async (input, ctx) => {
    try {
      const topics = await inOrg(ctx, input.org, tx => listTopics(tx))
      return textResult(JSON.stringify(plain({ topics })), plain({ topics }))
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const getTopicTool = defineMcpTool({
  name: 'compare_get_topic',
  title: 'Get Comparison',
  description: `Get a whole comparison: its summary, options, questions, every answered option × question cell (answer, verdict and research notes), and use cases with their recommended option. Ids returned here are what the save/answer tools take. Verdicts are one of: ${COMPARE_VERDICTS.join(', ')}.`,
  appId: 'compare',
  scope: 'compare.read',
  input: z.object({ org: orgInput, topic_id: uuid }).strict(),
  handler: async (input, ctx) => {
    try {
      const bundle = plain(await inOrg(ctx, input.org, tx => getTopicBundle(tx, input.topic_id)))
      return textResult(JSON.stringify(bundle), bundle)
    } catch (err) {
      return mcpError(err)
    }
  }
})

// ─── Write tools ────────────────────────────────────────────────────────────

export const saveTopicTool = defineMcpTool({
  name: 'compare_save_topic',
  title: 'Save Comparison',
  description: 'Create a comparison (omit topic_id; name required) or update one (pass topic_id; only the fields given change). summary_md is the overall conclusion in markdown, e.g. "DigitalOcean for larger apps, Cloudflare for static sites, Railway in between". Names are not unique — check compare_list_topics before creating.',
  appId: 'compare',
  scope: 'compare.write',
  input: z.object({
    org: orgInput,
    topic_id: uuid.optional(),
    name: z.string().max(200).optional(),
    summary_md: markdownInput
  }).strict(),
  handler: async ({ org, topic_id, ...fields }, ctx) => {
    try {
      const topic = await inOrg(ctx, org, async (tx) => {
        const row = topic_id
          ? await updateTopic(tx, topic_id, TopicPatch.parse(fields))
          : await createTopic(tx, ctx.auth.userId, TopicCreate.parse(fields))
        await mcpLog(topic_id ? 'UPDATE' : 'CREATE', 'compare_topics', row.id, ctx, { name: row.name }, asAuditExecutor(tx))
        return row
      })
      return textResult(`${topic_id ? 'Updated' : 'Created'} comparison "${topic.name}" (${topic.id})`, plain({ topic }))
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const saveOptionTool = defineMcpTool({
  name: 'compare_save_option',
  title: 'Save Option',
  description: `Add an option to a comparison (pass topic_id and name) or update one (pass option_id; only the fields given change). An option is one of the things being compared, e.g. "Railway". summary_md holds an overview: what it is, pricing model, notable strengths and limits. answers fills this option's cells, one entry per question_id, with the same fields and semantics as compare_set_answers (verdict one of: ${COMPARE_VERDICTS.join(', ')}).`,
  appId: 'compare',
  scope: 'compare.write',
  input: z.object({
    org: orgInput,
    option_id: uuid.optional(),
    topic_id: uuid.optional(),
    name: z.string().max(200).optional(),
    url: urlInput,
    summary_md: markdownInput,
    answers: z.array(OptionAnswer).max(500).optional()
  }).strict(),
  handler: async ({ org, option_id, topic_id, ...fields }, ctx) => {
    try {
      const option = await inOrg(ctx, org, async (tx) => {
        const row = option_id
          ? await updateOption(tx, ctx.auth.userId, option_id, OptionPatch.parse(fields))
          : await createOption(tx, ctx.auth.userId, OptionCreate.parse({ topic_id, ...fields }))
        await mcpLog(option_id ? 'UPDATE' : 'CREATE', 'compare_options', row.id, ctx, { name: row.name }, asAuditExecutor(tx))
        return row
      })
      return textResult(`${option_id ? 'Updated' : 'Added'} option "${option.name}" (${option.id})`, plain({ option }))
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const saveQuestionTool = defineMcpTool({
  name: 'compare_save_question',
  title: 'Save Question',
  description: 'Add a question to a comparison (pass topic_id and question) or update one (pass question_id). A question is asked of every option and becomes a row of the matrix, e.g. "Cost for a small app with a Postgres database?". detail_md explains what a good answer covers.',
  appId: 'compare',
  scope: 'compare.write',
  input: z.object({
    org: orgInput,
    question_id: uuid.optional(),
    topic_id: uuid.optional(),
    question: z.string().max(500).optional(),
    detail_md: markdownInput
  }).strict(),
  handler: async ({ org, question_id, topic_id, ...fields }, ctx) => {
    try {
      const question = await inOrg(ctx, org, async (tx) => {
        const row = question_id
          ? await updateQuestion(tx, question_id, QuestionPatch.parse(fields))
          : await createQuestion(tx, QuestionCreate.parse({ topic_id, ...fields }))
        await mcpLog(question_id ? 'UPDATE' : 'CREATE', 'compare_questions', row.id, ctx, { question: row.question }, asAuditExecutor(tx))
        return row
      })
      return textResult(`${question_id ? 'Updated' : 'Added'} question (${question.id})`, plain({ question }))
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const setAnswersTool = defineMcpTool({
  name: 'compare_set_answers',
  title: 'Set Answers',
  description: `Fill one or more option × question cells of a comparison's matrix. Each entry names question_id and option_id; answer_md is the answer in markdown, verdict rates how well the option does (${COMPARE_VERDICTS.join(', ')}), notes_md holds the research behind it — sources as links, excerpts, caveats. Fields left out keep their current value; null clears them; a cell with no answer, verdict or notes is removed. All entries apply together or not at all.`,
  appId: 'compare',
  scope: 'compare.write',
  input: z.object({
    org: orgInput,
    answers: z.array(AnswerSet).min(1).max(200)
  }).strict(),
  handler: async (input, ctx) => {
    try {
      const results = await inOrg(ctx, input.org, async (tx) => {
        const out = []
        for (const a of input.answers) {
          const row = await setAnswer(tx, ctx.auth.userId, a)
          out.push({ question_id: a.question_id, option_id: a.option_id, cleared: row === null })
        }
        await mcpLog('UPDATE', 'compare_answers', input.answers[0]!.question_id, ctx, { cells: input.answers.length }, asAuditExecutor(tx))
        return out
      })
      return textResult(`Set ${results.length} cell(s)`, { cells: results })
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const saveScenarioTool = defineMcpTool({
  name: 'compare_save_scenario',
  title: 'Save Use Case',
  description: 'Add a use case to a comparison (pass topic_id and name) or update one (pass scenario_id). A use case is a situation the choice depends on, e.g. "Static marketing site" or "Large app with background workers". recommended_option_id is the option that wins for it (null clears); rationale_md says why.',
  appId: 'compare',
  scope: 'compare.write',
  input: z.object({
    org: orgInput,
    scenario_id: uuid.optional(),
    topic_id: uuid.optional(),
    name: z.string().max(200).optional(),
    description_md: markdownInput,
    recommended_option_id: uuid.nullable().optional(),
    rationale_md: markdownInput
  }).strict(),
  handler: async ({ org, scenario_id, topic_id, ...fields }, ctx) => {
    try {
      const scenario = await inOrg(ctx, org, async (tx) => {
        const row = scenario_id
          ? await updateScenario(tx, scenario_id, ScenarioPatch.parse(fields))
          : await createScenario(tx, ScenarioCreate.parse({ topic_id, ...fields }))
        await mcpLog(scenario_id ? 'UPDATE' : 'CREATE', 'compare_scenarios', row.id, ctx, { name: row.name }, asAuditExecutor(tx))
        return row
      })
      return textResult(`${scenario_id ? 'Updated' : 'Added'} use case "${scenario.name}" (${scenario.id})`, plain({ scenario }))
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const reorderTool = defineMcpTool({
  name: 'compare_reorder',
  title: 'Reorder',
  description: 'Set the display order of a comparison\'s options (matrix columns), questions (matrix rows) or use cases. ids must list every item of that kind in the comparison exactly once, in the new order.',
  appId: 'compare',
  scope: 'compare.write',
  input: z.object({
    org: orgInput,
    topic_id: uuid,
    kind: z.enum(REORDER_KINDS),
    ids: z.array(uuid).min(1).max(500)
  }).strict(),
  handler: async ({ org, topic_id, ...body }, ctx) => {
    try {
      await inOrg(ctx, org, tx => reorder(tx, topic_id, body))
      return textResult(`Reordered ${body.ids.length} ${body.kind}`)
    } catch (err) {
      return mcpError(err)
    }
  }
})

const DELETE_KINDS = ['topic', 'option', 'question', 'scenario'] as const
const DELETE_TABLES: Record<typeof DELETE_KINDS[number], string> = {
  topic: 'compare_topics',
  option: 'compare_options',
  question: 'compare_questions',
  scenario: 'compare_scenarios'
}

export const deleteTool = defineMcpTool({
  name: 'compare_delete',
  title: 'Delete',
  description: 'Delete a comparison or one item in it. Deleting a topic removes everything in it; deleting an option or question removes its answers; a use case that recommended a deleted option becomes undecided.',
  appId: 'compare',
  scope: 'compare.write',
  destructive: true,
  input: z.object({
    org: orgInput,
    kind: z.enum(DELETE_KINDS),
    id: uuid
  }).strict(),
  handler: async (input, ctx) => {
    try {
      await inOrg(ctx, input.org, async (tx) => {
        if (input.kind === 'topic') await deleteTopic(tx, input.id)
        else await deleteEntity(tx, input.kind, input.id)
        await mcpLog('DELETE', DELETE_TABLES[input.kind], input.id, ctx, {}, asAuditExecutor(tx))
      })
      return textResult(`Deleted ${input.kind} ${input.id}`)
    } catch (err) {
      return mcpError(err)
    }
  }
})

export const compareMcpTools = [
  listTopicsTool,
  getTopicTool,
  saveTopicTool,
  saveOptionTool,
  saveQuestionTool,
  setAnswersTool,
  saveScenarioTool,
  reorderTool,
  deleteTool
]
