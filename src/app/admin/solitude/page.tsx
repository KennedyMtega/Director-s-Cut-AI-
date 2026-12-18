import { connection } from 'next/server'
import { Header } from '@/components/admin/Header'
import { createAdminClient } from '@/lib/supabase/admin'

// Every Solitude Script Reel: what is posted, what is next, and any problem.
// Data: public.solitude_reels, kept up to date by the Supabase function solitude-post.

type Reel = {
  slot: number
  lang: string
  theme: string
  quote: string
  byline: string | null
  video_path: string
  due_at: string | null
  status: 'queued' | 'processing' | 'posted' | 'failed'
  permalink: string | null
  posted_at: string | null
  last_error: string | null
}

const STATUS_STYLE: Record<Reel['status'], string> = {
  posted: 'border-emerald-900 bg-emerald-950 text-emerald-300',
  processing: 'border-amber-900 bg-amber-950 text-amber-300',
  queued: 'border-zinc-800 bg-zinc-900 text-zinc-400',
  failed: 'border-red-900 bg-red-950 text-red-300',
}

function eat(iso: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Africa/Nairobi', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

export default async function SolitudePage() {
  await connection() // always show live data
  const { data, error } = await createAdminClient()
    .from('solitude_reels')
    .select('slot, lang, theme, quote, byline, video_path, due_at, status, permalink, posted_at, last_error')
    .order('slot', { ascending: true })

  const reels = (data ?? []) as Reel[]
  const count = (status: Reel['status']) => reels.filter((r) => r.status === status).length
  const next = reels.find((r) => r.status === 'queued' || r.status === 'processing')
  const problem = reels.find((r) => r.status !== 'posted' && r.last_error)
  const storage = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/solitude/`
  const stats: [string, string][] = [
    ['Posted', `${count('posted')} / ${reels.length}`],
    ['Waiting', String(count('queued') + count('processing'))],
    ['Next post', next ? eat(next.due_at) : 'All posted'],
    ['Failed', String(count('failed'))],
  ]

  return (
    <div>
      <Header
        title="Solitude Reels"
        description="Instagram @solitude_script · posted automatically by Supabase at 08:00, 12:00, 16:00 and 20:00 EAT"
      />

      {error && <p className="mb-6 text-sm text-red-400">Could not load the Reels: {error.message}</p>}

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
            <p className="text-xs uppercase tracking-wide text-zinc-500">{label}</p>
            <p className="mt-1 text-lg text-white">{value}</p>
          </div>
        ))}
      </div>

      {problem && (
        <div className="mb-6 rounded-lg border border-amber-900 bg-amber-950/40 p-4 text-sm">
          <p className="text-amber-200">Latest problem (Reel {problem.slot + 1})</p>
          <p className="mt-1 break-words text-amber-300/80">{problem.last_error}</p>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-zinc-800">
        <table className="w-full text-sm">
          <thead className="bg-zinc-950 text-left text-xs uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Quote</th>
              <th className="px-3 py-2">Lang</th>
              <th className="px-3 py-2">Design</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">When (EAT)</th>
              <th className="px-3 py-2">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-900">
            {reels.map((r) => (
              <tr key={r.slot} className="text-zinc-300">
                <td className="px-3 py-2 text-zinc-500">{r.slot + 1}</td>
                <td className="max-w-md px-3 py-2">
                  <p className="truncate" title={r.quote}>{r.quote}</p>
                  {r.byline && <p className="truncate text-xs text-zinc-500">{r.byline}</p>}
                </td>
                <td className="px-3 py-2 uppercase">{r.lang}</td>
                <td className="px-3 py-2 capitalize">{r.theme}</td>
                <td className="px-3 py-2">
                  <span className={`rounded border px-2 py-0.5 text-xs ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-2">{eat(r.status === 'posted' ? r.posted_at : r.due_at)}</td>
                <td className="whitespace-nowrap px-3 py-2">
                  {r.permalink ? (
                    <a href={r.permalink} target="_blank" rel="noreferrer" className="text-sky-400 hover:underline">Instagram</a>
                  ) : (
                    <a href={storage + r.video_path} target="_blank" rel="noreferrer" className="text-zinc-400 hover:underline">Preview</a>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
