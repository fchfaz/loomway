import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { createLocalSupabaseClient } from './localBackend'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const isLocalMode = !Boolean(url && key)
export const configured = true

const make = (storageKey: string): SupabaseClient =>
  isLocalMode
    ? createLocalSupabaseClient(storageKey)
    : createClient(url, key, { auth: { storageKey } })

// Sesi pengajar dan peserta disimpan terpisah, sehingga keduanya bisa dipakai di satu browser.
export const teacherClient = make('loomway-teacher')
export const playerClient = make('loomway-player')
