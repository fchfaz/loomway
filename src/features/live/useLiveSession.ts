import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorCode, errorText } from '../../lib/errors'
import { remainingMs } from '../../lib/time'
import type { LiveReaction, SessionState } from '../../lib/types'

export interface Snapshot { state: SessionState; receivedAt: number }

const MAX_REACTIONS = 8
const REACTION_TTL_MS = 2600

/** Database adalah sumber kebenaran; pesan Realtime hanya sinyal untuk mengambil snapshot baru. */
export function useLiveSession(client: SupabaseClient, sessionId: string, isHost: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removed, setRemoved] = useState(false)
  const [reactions, setReactions] = useState<LiveReaction[]>([])
  const latest = useRef(0)
  const hostChannelRef = useRef<ReturnType<SupabaseClient['channel']> | null>(null)
  const reactionTimersRef = useRef<Set<number>>(new Set())

  const refetch = useCallback(async () => {
    const request = ++latest.current
    const { data, error } = await client.rpc('get_session_state', { p_session_id: sessionId })
    if (request !== latest.current) return // ada permintaan yang lebih baru
    if (error) {
      if (errorCode(error) === 'removed') setRemoved(true)
      else setError(errorText(error))
      return
    }
    setError(null)
    setSnapshot({ state: data as SessionState, receivedAt: performance.now() })
  }, [client, sessionId])

  useEffect(() => {
    let cancelled = false
    setSnapshot(null)
    setError(null)
    setRemoved(false)
    setReactions([])
    const topics = [`session:${sessionId}`, ...(isHost ? [`session:${sessionId}:host`] : [])]
    const channels: ReturnType<SupabaseClient['channel']>[] = []
    const timers = reactionTimersRef.current
    void refetch()
    void client.realtime.setAuth()
      .then(() => {
        if (cancelled) return
        for (const topic of topics) {
          const ch = client.channel(topic, { config: { private: true } })
            .on('broadcast', { event: 'changed' }, () => void refetch())
          if (isHost && topic.endsWith(':host')) {
            ch.on('broadcast', { event: 'reaction' }, (msg) => {
              const payload = (msg as { payload?: { emoji?: unknown; nickname?: unknown } })?.payload
              const emoji = typeof payload?.emoji === 'string' ? payload.emoji : ''
              const nickname = typeof payload?.nickname === 'string' ? payload.nickname.slice(0, 20) : ''
              if (!emoji) return
              const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
              setReactions((prev) => [...prev.slice(-(MAX_REACTIONS - 1)), { id, emoji, nickname }])
              const timer = window.setTimeout(() => {
                timers.delete(timer)
                setReactions((prev) => prev.filter((item) => item.id !== id))
              }, REACTION_TTL_MS)
              timers.add(timer)
            })
          }
          ch.subscribe((status) => { if (status === 'SUBSCRIBED') void refetch() })
          channels.push(ch)
        }
        if (!isHost) {
          const reactCh = client.channel(`session:${sessionId}:host`, { config: { private: true } })
          reactCh.subscribe()
          hostChannelRef.current = reactCh
          channels.push(reactCh)
        }
      })
      .catch(() => {
        // Polling fallback keeps session state synced if realtime auth fails transiently.
      })
    const poll = window.setInterval(() => void refetch(), 10_000)
    const onVisible = () => { if (document.visibilityState === 'visible') void refetch() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      hostChannelRef.current = null
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      timers.forEach((timer) => window.clearTimeout(timer))
      timers.clear()
      channels.forEach((c) => void client.removeChannel(c))
    }
  }, [client, sessionId, isHost, refetch])

  const sendReaction = useCallback((emoji: string, nickname: string) => {
    const ch = hostChannelRef.current
    if (!ch) return
    void ch.send({
      type: 'broadcast',
      event: 'reaction',
      payload: { emoji, nickname: nickname.slice(0, 20) },
    })
  }, [])

  // Ambil soal begitu hitung mundur selesai (server baru mengirimnya saat itu).
  useEffect(() => {
    const s = snapshot?.state
    if (!s || s.status !== 'question' || s.question || !s.opens_at) return
    const wait = remainingMs(s.opens_at, s.server_now, snapshot.receivedAt, performance.now())
    const timer = window.setTimeout(() => void refetch(), wait + 150)
    return () => window.clearTimeout(timer)
  }, [snapshot, refetch])

  return { snapshot, error, removed, refetch, reactions, sendReaction }
}

/** Sisa milidetik menuju waktu server `target`; hanya berjalan saat target aktif. */
export function useCountdown(snapshot: Snapshot | null, target: string | null | undefined): number | null {
  const [now, setNow] = useState(() => performance.now())
  const active = Boolean(snapshot && target)
  useEffect(() => {
    if (!active) return
    setNow(performance.now())
    const timer = window.setInterval(() => setNow(performance.now()), 250)
    return () => window.clearInterval(timer)
  }, [active, target])
  if (!snapshot || !target) return null
  return remainingMs(target, snapshot.state.server_now, snapshot.receivedAt, Math.max(now, snapshot.receivedAt))
}
