// POST /api/compare/questions  { topic_id, question, detail_md? }
import { withOrgPermission } from '#tenant/server'
import { logCreate } from '#core/server/utils/activity-logger'
import { QuestionCreate, createQuestion, parseBody } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const body = parseBody(QuestionCreate, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const question = await createQuestion(tx, body)
    logCreate('compare_questions', question.id, ctx.userId)
    return { question }
  })
})
