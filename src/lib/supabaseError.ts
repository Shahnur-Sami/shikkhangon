export interface SupabaseLikeError {
  code?: string
  message?: string
  details?: string | null
  hint?: string | null
  status?: number
  statusCode?: string | number
}

/**
 * Logs structured Supabase / PostgREST error details in the browser console
 * without leaking credentials, and returns a descriptive message for UI display.
 */
export function logSupabaseError(context: string, err: unknown, fallbackBn: string): string {
  const e = (err && typeof err === 'object' ? err : {}) as SupabaseLikeError
  const code = e.code ?? (e.statusCode !== undefined ? String(e.statusCode) : undefined)
  const message = err instanceof Error ? err.message : e.message
  const details = e.details ?? null
  const hint = e.hint ?? null

  console.error(`[Supabase Error] ${context}`, {
    code: code ?? 'UNKNOWN',
    message: message ?? String(err),
    details,
    hint,
    status: e.status ?? null,
  })

  if (code || message) {
    const technical = [code ? `Code ${code}` : null, message].filter(Boolean).join(': ')
    return `${fallbackBn} (${technical})`
  }
  return fallbackBn
}
