export interface BusyKeyState {
  add: (key: string) => void
  remove: (key: string) => void
  has: (key: string) => boolean
  clear: () => void
  snapshot: () => ReadonlySet<string>
}

export function addBusyKey(current: ReadonlySet<string>, key: string): Set<string> {
  const next = new Set(current)
  next.add(key)
  return next
}

export function removeBusyKey(current: ReadonlySet<string>, key: string): Set<string> {
  if (!current.has(key)) return new Set(current)
  const next = new Set(current)
  next.delete(key)
  return next
}

/**
 * Tracks active centre version independently from per-item download keys so
 * concurrent downloads in the same centre do not cancel each other's feedback,
 * while switching centres invalidates all in-flight operations immediately.
 */
export function createCentreOperationTracker() {
  let version = 0

  return {
    begin(): { isCurrentCentre: () => boolean } {
      const captured = version
      return {
        isCurrentCentre: () => version === captured,
      }
    },
    invalidateAll(): void {
      version += 1
    },
    getVersion(): number {
      return version
    },
  }
}
