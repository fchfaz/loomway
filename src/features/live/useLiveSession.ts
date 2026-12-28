import type { SupabaseClient } from '@supabase/supabase-js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { errorCode, errorText } from '../../lib/errors'
import { remainingMs } from '../../lib/time'
import type { SessionState } from '../../lib/types'

export interface Snapshot { state: SessionState; receivedAt: number }

/** Database adalah sumber kebenaran; pesan Realtime hanya sinyal untuk mengambil snapshot baru. */
export function useLiveSession(client: SupabaseClient, sessionId: string, isHost: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removed, setRemoved] = useState(false)
  const latest = useRef(0)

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
    const topics = [`session:${sessionId}`, ...(isHost ? [`session:${sessionId}:host`] : [])]
    const channels: ReturnType<SupabaseClient['channel']>[] = []
    void refetch()
    void client.realtime.setAuth().then(() => {
      if (cancelled) return
      for (const topic of topics) {
        channels.push(client.channel(topic, { config: { private: true } })
          .on('broadcast', { event: 'changed' }, () => void refetch())
          .subscribe((status) => { if (status === 'SUBSCRIBED') void refetch() }))
      }
    })
    const poll = window.setInterval(() => void refetch(), 10_000)
    const onVisible = () => { if (document.visibilityState === 'visible') void refetch() }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      cancelled = true
      window.clearInterval(poll)
      document.removeEventListener('visibilitychange', onVisible)
      channels.forEach((c) => void client.removeChannel(c))
    }
  }, [client, sessionId, isHost, refetch])

  // Ambil soal begitu hitung mundur selesai (server baru mengirimnya saat itu).
  useEffect(() => {
    const s = snapshot?.state
    if (!s || s.status !== 'question' || s.question || !s.opens_at) return
    const wait = remainingMs(s.opens_at, s.server_now, snapshot.receivedAt, performance.now())
    const timer = window.setTimeout(() => void refetch(), wait + 150)
    return () => window.clearTimeout(timer)
  }, [snapshot, refetch])

  return { snapshot, error, removed, refetch }
}

/** Sisa milidetik menuju waktu server `target`; diperbarui 4x per detik. */
export function useCountdown(snapshot: Snapshot | null, target: string | null | undefined): number | null {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 250)
    return () => window.clearInterval(timer)
  }, [])
  if (!snapshot || !target) return null
  return remainingMs(target, snapshot.state.server_now, snapshot.receivedAt, Math.max(now, snapshot.receivedAt))
}
