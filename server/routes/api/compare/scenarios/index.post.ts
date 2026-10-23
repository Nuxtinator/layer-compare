// POST /api/compare/scenarios  { topic_id, name, description_md?, recommended_option_id?, rationale_md? }
import { withOrgPermission } from '#tenant/server'
import { logCreate } from '#core/server/utils/activity-logger'
import { ScenarioCreate, createScenario, parseBody } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const body = parseBody(ScenarioCreate, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const scenario = await createScenario(tx, body)
    logCreate('compare_scenarios', scenario.id, ctx.userId)
    return { scenario }
  })
})
