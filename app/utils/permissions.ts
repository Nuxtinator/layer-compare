export const COMPARE_PERMISSIONS = [
  'compare.access',
  'compare.read',
  'compare.write'
] as const

export type ComparePermission = typeof COMPARE_PERMISSIONS[number]

export const COMPARE_PERMISSION_META: Record<string, { title: string, description: string }> = {
  'compare.access': {
    title: 'Access Compare',
    description: 'Required to open the Compare app.'
  },
  'compare.read': {
    title: 'Read comparisons',
    description: 'View comparisons, their answers, use cases and research.'
  },
  'compare.write': {
    title: 'Edit comparisons',
    description: 'Create comparisons, add options and questions, answer, and record research.'
  }
}

export const COMPARE_DEFAULT_GRANTS: Record<'member' | 'admin', ComparePermission[]> = {
  member: [...COMPARE_PERMISSIONS],
  admin: [...COMPARE_PERMISSIONS]
}

declare module '#permissions' {
  interface PermissionRegistry extends Record<ComparePermission, true> {}
}
