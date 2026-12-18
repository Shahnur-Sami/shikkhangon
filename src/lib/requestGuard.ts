/**
 * Tracks the latest async request token for a component or scoped effect so
 * stale responses from an earlier centre or unmounted effect cannot commit UI state.
 */
export interface RequestToken {
  isCurrent: () => boolean
}

export class StaleRequestGuard {
  private currentId = 0

  /** Start a new tracked request, invalidating any earlier in-flight requests. */
  begin(): RequestToken {
    const id = ++this.currentId
    return {
      isCurrent: () => id === this.currentId,
    }
  }

  /** Invalidate all currently tracked requests (e.g., on effect cleanup or unmount). */
  invalidate(): void {
    this.currentId += 1
  }
}
