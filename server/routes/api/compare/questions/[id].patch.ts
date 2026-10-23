// PATCH /api/compare/questions/:id  { question, detail_md? } — every field optional
import { withOrgPermission } from '#tenant/server'
import { logUpdate } from '#core/server/utils/activity-logger'
import { QuestionPatch, parseBody, requireId, updateQuestion } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  const body = parseBody(QuestionPatch, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const question = await updateQuestion(tx, id, body)
    logUpdate('compare_questions', id, ctx.userId, { fields: Object.keys(body) })
    return { question }
  })
})
