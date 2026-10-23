// POST /api/compare/options  { topic_id, name, url?, summary_md?, answers? }
import { withOrgPermission } from '#tenant/server'
import { logCreate } from '#core/server/utils/activity-logger'
import { OptionCreate, createOption, parseBody } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const body = parseBody(OptionCreate, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const option = await createOption(tx, ctx.userId, body)
    logCreate('compare_options', option.id, ctx.userId)
    return { option }
  })
})
