// PATCH /api/compare/topics/:id  { name?, summary_md? }
import { withOrgPermission } from '#tenant/server'
import { logUpdate } from '#core/server/utils/activity-logger'
import { TopicPatch, parseBody, requireId, updateTopic } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  const body = parseBody(TopicPatch, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const topic = await updateTopic(tx, id, body)
    logUpdate('compare_topics', id, ctx.userId, { fields: Object.keys(body) })
    return { topic }
  })
})
