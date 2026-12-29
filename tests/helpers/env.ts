/**
 * Minimal browser-like environment for the Node test runner. Only implements
 * the pieces the stats/auth code touches: localStorage, window/document event
 * targets, and anchor downloads for the JSON export.
 */

type Listener = (event: unknown) => void

export class MemoryStorage {
  private data = new Map<string, string>()

  get length(): number {
    return this.data.size
  }

  key(index: number): string | null {
    return Array.from(this.data.keys())[index] ?? null
  }

  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null
  }

  setItem(key: string, value: string): void {
    this.data.set(String(key), String(value))
  }

  removeItem(key: string): void {
    this.data.delete(key)
  }

  clear(): void {
    this.data.clear()
  }

  snapshot(): Record<string, string> {
    return Object.fromEntries(this.data)
  }
}

export interface FakeAnchor {
  tagName: string
  href: string
  download: string
  style: Record<string, string>
  clickCount: number
  removed: boolean
  click: () => void
  remove: () => void
}

function makeEventTarget() {
  const listeners = new Map<string, Set<Listener>>()
  return {
    addEventListener(type: string, listener: Listener | null) {
      if (!listener) return
      let set = listeners.get(type)
      if (!set) {
        set = new Set()
        listeners.set(type, set)
      }
      set.add(listener)
    },
    removeEventListener(type: string, listener: Listener | null) {
      if (!listener) return
      listeners.get(type)?.delete(listener)
    },
    dispatchEvent(event: { type?: string }) {
      const set = listeners.get(event.type ?? '')
      if (set) {
        for (const listener of [...set]) {
          try {
            listener(event)
          } catch {
            // Listener errors do not stop other listeners in real EventTargets.
          }
        }
      }
      return true
    },
    listenerCount(type: string) {
      return listeners.get(type)?.size ?? 0
    },
  }
}

export interface FakeBrowser {
  storage: MemoryStorage
  window: Record<string, unknown>
  document: Record<string, unknown>
  anchors: FakeAnchor[]
  restore: () => void
}

export function installBrowser(): FakeBrowser {
  const storage = new MemoryStorage()
  const winTarget = makeEventTarget()
  const docTarget = makeEventTarget()
  const anchors: FakeAnchor[] = []

  const win: Record<string, unknown> = {
    localStorage: storage,
    addEventListener: winTarget.addEventListener,
    removeEventListener: winTarget.removeEventListener,
    dispatchEvent: winTarget.dispatchEvent,
  }
  const doc: Record<string, unknown> = {
    addEventListener: docTarget.addEventListener,
    removeEventListener: docTarget.removeEventListener,
    dispatchEvent: docTarget.dispatchEvent,
    visibilityState: 'visible',
    hidden: false,
    body: {
      appendChild(node: unknown) {
        return node
      },
    },
    createElement(tag: string) {
      const anchor: FakeAnchor = {
        tagName: tag.toUpperCase(),
        href: '',
        download: '',
        style: {},
        clickCount: 0,
        removed: false,
        click() {
          this.clickCount += 1
        },
        remove() {
          this.removed = true
        },
      }
      anchors.push(anchor)
      return anchor
    },
  }

  const g = globalThis as Record<string, unknown>
  const prevWindow = g.window
  const prevDocument = g.document
  g.window = win
  g.document = doc

  return {
    storage,
    window: win,
    document: doc,
    anchors,
    restore() {
      if (prevWindow === undefined) delete g.window
      else g.window = prevWindow
      if (prevDocument === undefined) delete g.document
      else g.document = prevDocument
    },
  }
}

/** Fails the test with a clear message if `fn` does not become truthy in time. */
export async function waitFor<T>(
  fn: () => T | Promise<T>,
  options: { timeout?: number; interval?: number; label?: string } = {},
): Promise<T> {
  const timeout = options.timeout ?? 2000
  const interval = options.interval ?? 10
  const started = Date.now()
  let lastError: unknown = null
  for (;;) {
    try {
      const value = await fn()
      if (value) return value
    } catch (error) {
      lastError = error
    }
    if (Date.now() - started > timeout) {
      const detail = lastError instanceof Error ? ` (${lastError.message})` : ''
      throw new Error(`Timed out after ${timeout}ms waiting for ${options.label ?? 'condition'}${detail}`)
    }
    await new Promise((resolve) => setTimeout(resolve, interval))
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
