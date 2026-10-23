// PATCH /api/compare/options/:id  { name, url?, summary_md?, answers? } — every field optional
import { withOrgPermission } from '#tenant/server'
import { logUpdate } from '#core/server/utils/activity-logger'
import { OptionPatch, parseBody, requireId, updateOption } from '../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  const body = parseBody(OptionPatch, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx, ctx) => {
    const option = await updateOption(tx, ctx.userId, id, body)
    logUpdate('compare_options', id, ctx.userId, { fields: Object.keys(body) })
    return { option }
  })
})
