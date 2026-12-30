import type { Session, SupabaseClient } from '@supabase/supabase-js'

type DbError = { message: string; status?: number }
type QueryResult = { data: unknown; error: DbError | null }
type StoredAuth = { token: string; session: Session }

const memoryStore = new Map<string, string>()

function getStore(sessionScoped: boolean): Storage | null {
  try {
    return sessionScoped ? window.sessionStorage : window.localStorage
  } catch {
    return null
  }
}

function readStoredAuth(storageKey: string, sessionScoped: boolean): StoredAuth | null {
  const store = getStore(sessionScoped)
  const raw = store ? store.getItem(storageKey) : (memoryStore.get(storageKey) ?? null)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as StoredAuth
    if (!parsed || typeof parsed.token !== 'string' || !parsed.session?.user) return null
    return parsed
  } catch {
    return null
  }
}

function writeStoredAuth(storageKey: string, sessionScoped: boolean, value: StoredAuth): void {
  const raw = JSON.stringify(value)
  const store = getStore(sessionScoped)
  if (store) {
    try {
      store.setItem(storageKey, raw)
      return
    } catch {
      // fall through to memoryStore
    }
  }
  memoryStore.set(storageKey, raw)
}

function clearStoredAuth(storageKey: string, sessionScoped: boolean): void {
  const store = getStore(sessionScoped)
  if (store) {
    try {
      store.removeItem(storageKey)
    } catch {
      // ignore
    }
  }
  memoryStore.delete(storageKey)
}

interface QueryFilter {
  op: 'eq' | 'not_null'
  col: string
  value?: unknown
}

class RemoteQueryBuilder implements PromiseLike<QueryResult> {
  private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private payload: Record<string, unknown> | null = null
  private filters: QueryFilter[] = []
  private orderBy: { col: string; ascending: boolean } | null = null
  private maxRows: number | null = null
  private wantSingle = false

  constructor(
    private table: string,
    private apiFetch: (path: string, body: unknown) => Promise<QueryResult>,
  ) {}

  select(_cols?: string) { return this }
  insert(values: Record<string, unknown>) { this.op = 'insert'; this.payload = values; return this }
  update(values: Record<string, unknown>) { this.op = 'update'; this.payload = values; return this }
  delete() { this.op = 'delete'; return this }
  eq(col: string, value: unknown) { this.filters.push({ op: 'eq', col, value }); return this }
  not(col: string, operator: string, value: unknown) {
    if (operator === 'is' && value === null) {
      this.filters.push({ op: 'not_null', col })
    }
    return this
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: opts?.ascending !== false }
    return this
  }
  limit(n: number) { this.maxRows = n; return this }
  single() { this.wantSingle = true; return this }

  then<TResult1 = QueryResult, TResult2 = never>(
    onfulfilled?: ((value: QueryResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.apiFetch('/api/local/query', {
      table: this.table,
      op: this.op,
      payload: this.payload,
      filters: this.filters,
      orderBy: this.orderBy,
      maxRows: this.maxRows,
      wantSingle: this.wantSingle,
    }).then(onfulfilled, onrejected)
  }
}

type BroadcastMessage = { event: string; payload?: unknown }
type BroadcastHandler = (msg: BroadcastMessage) => void

export function createLocalSupabaseClient(
  storageKey: string,
  options?: { sessionScoped?: boolean },
): SupabaseClient {
  const sessionScoped = Boolean(options?.sessionScoped)
  const listeners = new Set<(event: string, session: Session | null) => void>()

  const getToken = () => readStoredAuth(storageKey, sessionScoped)?.token ?? null
  const getCurrentSession = () => readStoredAuth(storageKey, sessionScoped)?.session ?? null

  const emitAuth = (event: string, session: Session | null) => {
    listeners.forEach((cb) => cb(event, session))
  }

  const apiFetch = async (path: string, body?: unknown, method: 'GET' | 'POST' = 'POST'): Promise<QueryResult> => {
    const token = getToken()
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (token) headers.Authorization = `Bearer ${token}`
    const payload = body !== undefined ? JSON.stringify(body) : undefined

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(path, {
          method,
          headers,
          body: payload,
          credentials: 'same-origin',
          cache: 'no-store',
        })
        if (attempt === 0 && (res.status === 502 || res.status === 503 || res.status === 504)) {
          await new Promise((r) => window.setTimeout(r, 600))
          continue
        }
        const text = await res.text()
        if (!text) {
          return { data: null, error: { message: 'server_unavailable', status: res.status } }
        }
        try {
          return JSON.parse(text) as QueryResult
        } catch {
          return { data: null, error: { message: 'server_unavailable', status: res.status } }
        }
      } catch {
        if (attempt === 0) {
          await new Promise((r) => window.setTimeout(r, 600))
          continue
        }
        return { data: null, error: { message: 'network' } }
      }
    }
    return { data: null, error: { message: 'network' } }
  }

  // Per-client SSE stream synced across tabs, incognito browsers, and separate devices
  const topicHandlers = new Map<string, Set<BroadcastHandler>>()
  const channelEntries = new Map<object, { topic: string; handler: BroadcastHandler }[]>()
  let sseController: AbortController | null = null
  let sseRestartTimer: number | null = null
  let sseReconnectDelay = 500
  let sseActiveTopicsKey = ''

  const dispatchEvent = (topic: string, event: string, payload?: unknown) => {
    topicHandlers.get(topic)?.forEach((fn) => fn({ event, payload }))
  }

  const stopSse = () => {
    if (sseRestartTimer !== null) {
      window.clearTimeout(sseRestartTimer)
      sseRestartTimer = null
    }
    if (sseController) {
      sseController.abort()
      sseController = null
    }
    sseActiveTopicsKey = ''
  }

  const connectSse = () => {
    const topics = Array.from(topicHandlers.entries())
      .filter(([, handlers]) => handlers.size > 0)
      .map(([topic]) => topic)
      .sort()
    const nextKey = topics.join(',')
    const token = getToken()
    if (!token || topics.length === 0) {
      stopSse()
      return
    }
    if (nextKey === sseActiveTopicsKey && sseController) return

    stopSse()
    sseActiveTopicsKey = nextKey
    const controller = new AbortController()
    sseController = controller

    const url = `/api/local/events?topics=${encodeURIComponent(nextKey)}`
    void (async () => {
      try {
        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: controller.signal,
        })
        if (!res.ok || !res.body) {
          throw new Error('sse_unavailable')
        }
        sseReconnectDelay = 500
        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        while (!controller.signal.aborted) {
          const { value, done } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          let boundary = buffer.indexOf('\n\n')
          while (boundary !== -1) {
            const rawEvent = buffer.slice(0, boundary)
            buffer = buffer.slice(boundary + 2)
            for (const line of rawEvent.split('\n')) {
              if (!line.startsWith('data: ')) continue
              try {
                const msg = JSON.parse(line.slice(6)) as { topic?: string; event?: string; payload?: unknown }
                if (typeof msg.topic === 'string' && typeof msg.event === 'string') {
                  dispatchEvent(msg.topic, msg.event, msg.payload)
                }
              } catch {
                // ignore malformed frame
              }
            }
            boundary = buffer.indexOf('\n\n')
          }
        }
      } catch {
        // Reconnect below if still active
      } finally {
        if (sseController === controller) {
          sseController = null
          sseActiveTopicsKey = ''
          if (!controller.signal.aborted && getToken()) {
            const delay = sseReconnectDelay
            sseReconnectDelay = Math.min(5000, delay * 2)
            sseRestartTimer = window.setTimeout(() => {
              sseRestartTimer = null
              connectSse()
            }, delay)
          }
        }
      }
    })()
  }

  const rpc = (fn: string, args: Record<string, unknown> = {}) =>
    apiFetch('/api/local/rpc', { fn, args })

  const client = {
    auth: {
      onAuthStateChange(cb: (event: string, session: Session | null) => void) {
        listeners.add(cb)
        window.setTimeout(() => cb('INITIAL_SESSION', getCurrentSession()), 0)
        return { data: { subscription: { unsubscribe: () => { listeners.delete(cb) } } } }
      },
      async getSession() {
        return { data: { session: getCurrentSession() }, error: null }
      },
      async getUser() {
        const token = getToken()
        if (!token) {
          return { data: { user: null }, error: { message: 'not_authenticated', status: 401 } }
        }
        const res = await apiFetch('/api/local/auth/user', undefined, 'GET')
        if (res.error) {
          if (res.error.status === 401) clearStoredAuth(storageKey, sessionScoped)
          return { data: { user: null }, error: res.error }
        }
        return res
      },
      async signUp({ email, password, options }: { email: string; password: string; options?: { data?: { display_name?: string } } }) {
        const res = await apiFetch('/api/local/auth/signup', {
          email,
          password,
          display_name: options?.data?.display_name,
        })
        const data = res.data as { user: Session['user'] | null; session: Session | null } | null
        if (!res.error && data?.session?.access_token) {
          writeStoredAuth(storageKey, sessionScoped, { token: data.session.access_token, session: data.session })
          emitAuth('SIGNED_IN', data.session)
        }
        return { data: data ?? { user: null, session: null }, error: res.error }
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const res = await apiFetch('/api/local/auth/signin', { email, password })
        const data = res.data as { user: Session['user'] | null; session: Session | null } | null
        if (!res.error && data?.session?.access_token) {
          writeStoredAuth(storageKey, sessionScoped, { token: data.session.access_token, session: data.session })
          emitAuth('SIGNED_IN', data.session)
        }
        return { data: data ?? { user: null, session: null }, error: res.error }
      },
      async signInWithOAuth() {
        return {
          data: { provider: 'google', url: null },
          error: { message: 'Login Google memerlukan konfigurasi Supabase. Gunakan email & kata sandi di mode lokal.' },
        }
      },
      async signInAnonymously() {
        const res = await apiFetch('/api/local/auth/anonymous', {})
        const data = res.data as { user: Session['user'] | null; session: Session | null } | null
        if (!res.error && data?.session?.access_token) {
          writeStoredAuth(storageKey, sessionScoped, { token: data.session.access_token, session: data.session })
          emitAuth('SIGNED_IN', data.session)
        }
        return { data: data ?? { user: null, session: null }, error: res.error }
      },
      async signOut() {
        stopSse()
        const token = getToken()
        if (token) {
          await apiFetch('/api/local/auth/signout', {})
        }
        clearStoredAuth(storageKey, sessionScoped)
        emitAuth('SIGNED_OUT', null)
        return { error: null }
      },
    },
    from(table: string) {
      return new RemoteQueryBuilder(table, (path, body) => apiFetch(path, body))
    },
    rpc,
    realtime: { async setAuth() { return null } },
    channel(topic: string) {
      const entries: { topic: string; handler: BroadcastHandler }[] = []
      const ch = {
        on(_type: string, filter: { event?: string }, cb: (msg: BroadcastMessage) => void) {
          const handler: BroadcastHandler = (msg) => {
            if (!filter?.event || filter.event === msg.event) cb(msg)
          }
          let set = topicHandlers.get(topic)
          if (!set) { set = new Set(); topicHandlers.set(topic, set) }
          set.add(handler)
          entries.push({ topic, handler })
          return ch
        },
        async send(args: { type: string; event: string; payload?: unknown }) {
          await apiFetch('/api/local/broadcast', {
            topic,
            event: args.event,
            payload: args.payload,
          })
          return 'ok'
        },
        subscribe(statusCb?: (status: string) => void) {
          if (entries.length > 0) connectSse()
          window.setTimeout(() => statusCb?.('SUBSCRIBED'), 0)
          return ch
        },
      }
      channelEntries.set(ch, entries)
      return ch
    },
    async removeChannel(ch: object) {
      const entries = channelEntries.get(ch)
      if (!entries) return 'ok'
      for (const { topic, handler } of entries) {
        const set = topicHandlers.get(topic)
        set?.delete(handler)
        if (set && set.size === 0) topicHandlers.delete(topic)
      }
      channelEntries.delete(ch)
      connectSse()
      return 'ok'
    },
  }

  return client as unknown as SupabaseClient
}
