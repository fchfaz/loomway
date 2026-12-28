import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const configured = Boolean(url && key)

const make = (storageKey: string): SupabaseClient =>
  createClient(url || 'http://localhost:54321', key || 'missing-key', { auth: { storageKey } })

// Sesi pengajar dan peserta disimpan terpisah, sehingga keduanya bisa dipakai di satu browser.
export const teacherClient = make('loomway-teacher')
export const playerClient = make('loomway-player')
