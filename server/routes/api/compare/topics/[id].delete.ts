// DELETE /api/compare/topics/:id — removes the comparison and everything in it.
import { withOrgPermission } from '#tenant/server'
import { logDelete } from '#core/server/utils/activity-logger'
import { deleteTopic, requireId } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    await deleteTopic(tx, id)
    logDelete('compare_topics', id, ctx.userId)
    return { ok: true }
  })
})
