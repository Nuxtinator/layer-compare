// Thin wrapper over $fetch for the compare endpoints: every failure becomes
// a toast and resolves to undefined, so call sites can `if (!res) return`.

export function compareErrorMessage(e: unknown): string {
  const err = e as { data?: { statusMessage?: string }, statusMessage?: string, message?: string }
  return err?.data?.statusMessage ?? err?.statusMessage ?? err?.message ?? 'Something went wrong'
}

export function useCompareApi() {
  const toast = useToast()

  async function call<T>(fn: () => Promise<T>): Promise<T | undefined> {
    try {
      return await fn()
    } catch (e) {
      toast.add({ title: compareErrorMessage(e), color: 'error' })
      return undefined
    }
  }

  return { call }
}
