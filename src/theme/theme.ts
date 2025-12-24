export const theme = {
  bgDeep: '#0C1220',
  bgIndigo: '#1E2A78',
  accentViolet: '#8E54FF',
  accentPink: '#FF6AA3',
  accentCyan: '#00D1FF',
  softWhite: '#F6F8FA',
  neutralSurface: 'rgba(255,255,255,0.04)'
} as const

export type Emotion = 'joy' | 'calm' | 'sad' | 'angry' | 'love'

export const emotionGlow: Record<Emotion, string> = {
  joy: '#FFD97A',
  calm: '#7FFFD4',
  sad: '#4DA3FF',
  angry: '#FF6B6B',
  love: '#FF6AA3'
}
