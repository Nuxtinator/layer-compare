import { registerPermissions } from '#core/server/utils/permissions-registry'
import { registerDefaultGrants } from '#core/server/utils/default-grants-registry'
import { registerApp } from '#core/server/utils/app-registry'
import { registerNavItem } from '#core/server/utils/nav-registry'
import {
  COMPARE_PERMISSIONS,
  COMPARE_PERMISSION_META,
  COMPARE_DEFAULT_GRANTS
} from '../../app/utils/permissions'

export default defineNitroPlugin(() => {
  registerPermissions(COMPARE_PERMISSIONS, COMPARE_PERMISSION_META)
  registerDefaultGrants('compare', COMPARE_DEFAULT_GRANTS)

  // Paths are single-tenant-shape; the tenancy layer adds the /@:orgSlug alias.
  registerApp({
    id: 'compare',
    title: 'Compare',
    path: '/compare',
    icon: 'i-lucide-scale',
    requiredPermission: 'compare.access',
    order: 45
  })

  registerNavItem({
    appId: 'compare',
    title: 'Comparisons',
    path: '/compare',
    icon: 'i-lucide-columns-3',
    requiredPermission: 'compare.read',
    order: 10
  })
})
