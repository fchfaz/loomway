export interface AvatarOption {
  id: string
  emoji: string
  label: string
  bg: string
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: 'fox', emoji: '🦊', label: 'Fox', bg: 'bg-amber-100 dark:bg-amber-900/50' },
  { id: 'panda', emoji: '🐼', label: 'Panda', bg: 'bg-slate-200 dark:bg-slate-700' },
  { id: 'owl', emoji: '🦉', label: 'Owl', bg: 'bg-indigo-100 dark:bg-indigo-900/50' },
  { id: 'cat', emoji: '🐱', label: 'Cat', bg: 'bg-orange-100 dark:bg-orange-900/50' },
  { id: 'frog', emoji: '🐸', label: 'Frog', bg: 'bg-emerald-100 dark:bg-emerald-900/50' },
  { id: 'rabbit', emoji: '🐰', label: 'Rabbit', bg: 'bg-pink-100 dark:bg-pink-900/50' },
  { id: 'tiger', emoji: '🐯', label: 'Tiger', bg: 'bg-yellow-100 dark:bg-yellow-900/50' },
  { id: 'penguin', emoji: '🐧', label: 'Penguin', bg: 'bg-sky-100 dark:bg-sky-900/50' },
  { id: 'koala', emoji: '🐨', label: 'Koala', bg: 'bg-zinc-200 dark:bg-zinc-700' },
  { id: 'lion', emoji: '🦁', label: 'Lion', bg: 'bg-amber-200 dark:bg-amber-800/50' },
  { id: 'octopus', emoji: '🐙', label: 'Octopus', bg: 'bg-rose-100 dark:bg-rose-900/50' },
  { id: 'rocket', emoji: '🚀', label: 'Rocket', bg: 'bg-violet-100 dark:bg-violet-900/50' },
]

const AVATAR_KEY = 'loomway-avatar'

export function getAvatar(id: string | null | undefined): AvatarOption | null {
  if (!id) return null
  return AVATAR_OPTIONS.find((a) => a.id === id) ?? null
}

export function readSavedAvatar(): string {
  try {
    const saved = window.localStorage.getItem(AVATAR_KEY)
    if (saved && AVATAR_OPTIONS.some((a) => a.id === saved)) return saved
  } catch {
    // ignore storage errors
  }
  return AVATAR_OPTIONS[0].id
}

export function saveAvatar(id: string): void {
  try {
    window.localStorage.setItem(AVATAR_KEY, id)
  } catch {
    // ignore storage errors
  }
}
