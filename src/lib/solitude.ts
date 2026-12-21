// Data helpers for the Solitude dashboard (server only). The data comes from Supabase:
// solitude_reels (every Reel and where it is posted), solitude_runs (job log), solitude_state (followers per day).
import { createAdminClient } from '@/lib/supabase/admin'

export type Platform = { status: string; url: string | null; error: string | null }
export type Stats = {
  views?: number | null; reach?: number | null; likes?: number | null; comments?: number | null
  saves?: number | null; shares?: number | null; thumb?: string | null
}
export type Reel = {
  slot: number; series: string; lang: string; theme: string; quote: string; byline: string | null; caption: string
  video_path: string; due_at: string | null; status: 'queued' | 'processing' | 'posted' | 'failed' | 'held'
  permalink: string | null; posted_at: string | null; last_error: string | null
  xpost: { state: string; error?: string; platforms?: Record<string, Platform> } | null
  stats: Stats | null
}
export type Run = { at: string; mode: string; ok: boolean; note: string | null }

export async function loadReels() {
  const { data, error } = await createAdminClient()
    .from('solitude_reels')
    .select('slot, series, lang, theme, quote, byline, caption, video_path, due_at, status, permalink, posted_at, last_error, xpost, stats')
    .order('due_at', { ascending: true, nullsFirst: false })
  return { reels: (data ?? []) as Reel[], error: error?.message }
}

export async function loadRuns() {
  const { data } = await createAdminClient().from('solitude_runs').select('at, mode, ok, note').order('at', { ascending: false }).limit(200)
  return (data ?? []) as Run[]
}

export async function loadFollowers() {
  const { data } = await createAdminClient()
    .from('solitude_state').select('key, value').like('key', 'followers:%').order('key', { ascending: false }).limit(60)
  return (data ?? []).map((r) => ({ day: String(r.key).slice(10), followers: Number((r.value as { followers?: number } | null)?.followers ?? 0) }))
}

export const videoUrl = (r: Reel) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/solitude/${r.video_path}`
export const label = (r: Reel) => (r.series === 'voice' ? `V${r.slot - 999}` : `#${r.slot + 1}`)
export const waiting = (rs: Reel[]) => rs.filter((r) => r.status === 'queued' || r.status === 'processing')
export const posted = (rs: Reel[]) =>
  rs.filter((r) => r.status === 'posted').sort((a, b) => Date.parse(b.posted_at ?? '') - Date.parse(a.posted_at ?? ''))

export function num(n: number | null | undefined) {
  if (n == null) return '—'
  if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (n >= 1e4) return `${Math.round(n / 1e3)}k`
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`
  return String(Math.round(n))
}

export function eat(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Nairobi', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export function ago(iso: string | null | undefined) {
  if (!iso) return 'never'
  const m = Math.round((Date.now() - Date.parse(iso)) / 60e3)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  if (m < 48 * 60) return `${Math.round(m / 60)} h ago`
  return `${Math.round(m / 1440)} days ago`
}
