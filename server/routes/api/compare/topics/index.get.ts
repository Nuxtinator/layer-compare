// GET /api/compare/topics
// Every comparison with counts of its options, questions, use cases and research.
import { withOrgPermission } from '#tenant/server'
import { listTopics } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.read', async (tx) => {
    return { topics: await listTopics(tx) }
  })
})
