// PUT /api/compare/answers  { question_id, option_id, answer_md?, verdict?, notes_md? }
// Sets one cell of the matrix; a cell left with no answer, verdict or notes is removed.
import { withOrgPermission } from '#tenant/server'
import { AnswerSet, parseBody, setAnswer } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const body = parseBody(AnswerSet, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    return { answer: await setAnswer(tx, ctx.userId, body) }
  })
})
