// Registers the compare MCP tools. Requires the MCP layer (`#mcp-layer`).
//
// Permissions are registered here as well because the MCP registry only
// accepts scopes already in the permission registry, and this file sorts
// before `register-compare.ts`. `registerPermissions` is idempotent.

import { getRegistry, type McpToolDef } from '#mcp-layer'
import { registerPermissions } from '#core/server/utils/permissions-registry'
import { compareMcpTools } from '../mcp/compare-tools'
import { COMPARE_PERMISSIONS, COMPARE_PERMISSION_META } from '../../app/utils/permissions'

export default defineNitroPlugin(() => {
  registerPermissions(COMPARE_PERMISSIONS, COMPARE_PERMISSION_META)

  const registry = getRegistry()
  for (const tool of compareMcpTools) {
    registry.register(tool as McpToolDef<unknown, unknown>)
  }
})
