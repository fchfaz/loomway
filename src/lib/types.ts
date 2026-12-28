export type Status = 'waiting' | 'question' | 'reveal' | 'finished'
export type QuestionType = 'multiple_choice' | 'true_false'
export type SessionMode = 'live' | 'self_paced'

export interface Quiz { id: string; title: string; description: string | null; updated_at: string }
export interface Option { id: string; text: string; position: number; is_correct: boolean }
export interface Question {
  id: string; type: QuestionType; prompt: string; position: number
  time_limit_s: number; points: number; answer_options: Option[]
}
export interface Standing { nickname: string; score: number; rank: number; streak?: number; team?: string | null }
export interface TeamStanding { team: string; score: number; total_score: number; members: number; rank: number }
export interface ParticipantInfo {
  id: string
  nickname: string
  team?: string | null
  answered_total?: number
  total_questions?: number
  finished?: boolean
}
export interface SessionState {
  server_now: string; title: string; pin: string; status: Status
  mode?: SessionMode
  team_mode?: boolean
  position: number; total: number; opens_at: string | null; closes_at: string | null
  version: number; locked: boolean
  question?: {
    id: string; prompt: string; type: QuestionType; points: number
    options: { id: string; text: string }[]; correct_option_id: string | null
  }
  participants?: ParticipantInfo[]
  answered_count?: number
  distribution?: Record<string, number>
  leaderboard?: Standing[]
  team_leaderboard?: TeamStanding[]
  me?: {
    nickname: string; team?: string | null; answer_option_id: string | null; is_correct: boolean | null
    gained: number | null; score?: number; rank?: number; correct_count?: number
    streak?: number; streak_bonus?: number
    answered_total?: number; self_paced_done?: boolean
  }
}
