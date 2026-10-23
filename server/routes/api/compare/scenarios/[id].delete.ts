// DELETE /api/compare/scenarios/:id
import { withOrgPermission } from '#tenant/server'
import { logDelete } from '#core/server/utils/activity-logger'
import { deleteEntity, requireId } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    await deleteEntity(tx, 'scenario', id)
    logDelete('compare_scenarios', id, ctx.userId)
    return { ok: true }
  })
})
