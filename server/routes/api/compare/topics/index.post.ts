// POST /api/compare/topics  { name, summary_md? }
import { withOrgPermission } from '#tenant/server'
import { logCreate } from '#core/server/utils/activity-logger'
import { TopicCreate, createTopic, parseBody } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const body = parseBody(TopicCreate, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const topic = await createTopic(tx, ctx.userId, body)
    logCreate('compare_topics', topic.id, ctx.userId)
    return { topic }
  })
})
