// POST /api/compare/topics/:id/reorder  { kind: 'options' | 'questions' | 'scenarios', ids }
import { withOrgPermission } from '#tenant/server'
import { Reorder, parseBody, reorder, requireId } from '../../../../../lib/compare-store'

export default defineEventHandler(async (event) => {
  const id = requireId(event)
  const body = parseBody(Reorder, await readBody(event))
  return await withOrgPermission(event, { appId: 'compare' }, 'compare.write', async (tx) => {
    await reorder(tx, id, body)
    return { ok: true }
  })
})
