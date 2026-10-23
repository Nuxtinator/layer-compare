// GET /api/compare/topics/:id
// The whole comparison: options, questions, every answered cell, use cases and research.
import { withOrgPermission } from '#tenant/server'
import { getTopicBundle, requireId } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.read', async (tx) => {
    return await getTopicBundle(tx, id)
  })
})
