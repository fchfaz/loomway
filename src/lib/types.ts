export type Status = 'waiting' | 'question' | 'reveal' | 'finished'
export type QuestionType =
  | 'multiple_choice'
  | 'multi_select'
  | 'true_false'
  | 'fill_blank'
  | 'poll'
  | 'open_ended'
  | 'slide'
export type SessionMode = 'live' | 'self_paced' | 'test'

export interface Quiz { id: string; title: string; description: string | null; updated_at: string }
export interface Option { id: string; text: string; position: number; is_correct: boolean }
export interface Question {
  id: string
  type: QuestionType
  prompt: string
  position: number
  time_limit_s: number
  points: number
  explanation?: string | null
  image_url?: string | null
  accepted_answers?: string[] | null
  answer_options: Option[]
}
export interface Standing {
  nickname: string
  score: number
  rank: number
  streak?: number
  team?: string | null
  avatar?: string | null
}
export interface TeamStanding {
  team: string
  score: number
  total_score: number
  members: number
  rank: number
}
export interface ParticipantInfo {
  id: string
  nickname: string
  team?: string | null
  avatar?: string | null
  answered_total?: number
  total_questions?: number
  finished?: boolean
}
export interface SessionSettings {
  mode: SessionMode
  team_mode: boolean
  team_count: number
  instant_transition: boolean
  show_leaderboard: boolean
  allow_powerups: boolean
  deadline_at: string | null
}
export interface TextResponse {
  nickname: string
  text: string
  is_correct: boolean
}
export interface SelfReviewItem {
  position: number
  prompt: string
  type: QuestionType
  explanation?: string | null
  image_url?: string | null
  is_correct: boolean
  score: number
  user_answer: string | null
  correct_answer: string | null
}
export interface SessionState {
  server_now: string
  title: string
  pin: string
  status: Status
  mode?: SessionMode
  team_mode?: boolean
  show_leaderboard?: boolean
  allow_powerups?: boolean
  deadline_at?: string | null
  position: number
  total: number
  opens_at: string | null
  closes_at: string | null
  version: number
  locked: boolean
  question?: {
    id: string
    prompt: string
    type: QuestionType
    points: number
    explanation?: string | null
    image_url?: string | null
    accepted_answers?: string[] | null
    options: { id: string; text: string }[]
    correct_option_id: string | null
    correct_option_ids?: string[] | null
  }
  participants?: ParticipantInfo[]
  answered_count?: number
  distribution?: Record<string, number>
  text_responses?: TextResponse[]
  leaderboard?: Standing[]
  team_leaderboard?: TeamStanding[]
  me?: {
    nickname: string
    team?: string | null
    avatar?: string | null
    answer_option_id: string | null
    answer_option_ids?: string[] | null
    text_answer?: string | null
    is_correct: boolean | null
    gained: number | null
    score?: number
    rank?: number
    correct_count?: number
    streak?: number
    streak_bonus?: number
    answered_total?: number
    self_paced_done?: boolean
    used_5050?: boolean
    review?: SelfReviewItem[]
  }
}

export interface LiveReaction {
  id: string
  emoji: string
  nickname: string
}
