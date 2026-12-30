import { translate, type Lang, type TranslationKey } from './i18n'

const KNOWN_CODES = new Set<string>([
  'not_allowed',
  'pin_not_found',
  'locked',
  'removed',
  'invalid_nickname',
  'nickname_taken',
  'session_full',
  'active_session',
  'invalid_quiz',
  'invalid_options',
  'closed',
  'no_participants',
  'stale_state',
  'powerup_used',
  'network',
  'server_unavailable',
])

export function errorText(error: unknown, lang: Lang = 'id'): string {
  const raw = (error as { message?: string } | null)?.message ?? ''
  if (KNOWN_CODES.has(raw)) {
    return translate(lang, `err.${raw}` as TranslationKey)
  }
  if (!raw) return translate(lang, 'err.generic')
  return lang === 'en' ? `Error: ${raw}` : `Terjadi kesalahan: ${raw}`
}

export const errorCode = (error: unknown) => (error as { message?: string } | null)?.message
