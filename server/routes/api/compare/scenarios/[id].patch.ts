// PATCH /api/compare/scenarios/:id  { name, description_md?, recommended_option_id?, rationale_md? } — every field optional
import { withOrgPermission } from '#tenant/server'
import { logUpdate } from '#core/server/utils/activity-logger'
import { ScenarioPatch, parseBody, requireId, updateScenario } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  const body = parseBody(ScenarioPatch, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const scenario = await updateScenario(tx, id, body)
    logUpdate('compare_scenarios', id, ctx.userId, { fields: Object.keys(body) })
    return { scenario }
  })
})
