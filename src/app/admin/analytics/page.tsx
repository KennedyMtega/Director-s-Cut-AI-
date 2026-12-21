import { connection } from 'next/server'
import { Header } from '@/components/admin/Header'
import { label, loadFollowers, loadReels, num, posted } from '@/lib/solitude'
import type { Reel, Stats } from '@/lib/solitude'

// Instagram numbers per Reel (refreshed hourly by Supabase) and what works best: language, series, design, time.

type Row = { key: string; n: number; views: number; likes: number; saves: number }

const avg = (rs: Reel[], k: keyof Stats) => rs.reduce((s, r) => s + Number(r.stats?.[k] ?? 0), 0) / Math.max(1, rs.length)
const score = (r: Reel) => Number(r.stats?.views ?? 0) || Number(r.stats?.likes ?? 0)
const hourEat = (iso: string | null) =>
  iso ? `${new Date(iso).toLocaleString('en-GB', { timeZone: 'Africa/Nairobi', hour: '2-digit', hour12: false })}:00` : '—'

function by(rs: Reel[], key: (r: Reel) => string): Row[] {
  const m = new Map<string, Reel[]>()
  for (const r of rs) m.set(key(r), [...(m.get(key(r)) ?? []), r])
  return [...m.entries()]
    .map(([k, g]) => ({ key: k, n: g.length, views: avg(g, 'views'), likes: avg(g, 'likes'), saves: avg(g, 'saves') }))
    .sort((a, b) => b.views - a.views || b.likes - a.likes)
}

function Table({ title, rows }: { title: string; rows: Row[] }) {
  return (
    <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
      <h2 className="mb-2 text-sm text-zinc-300">{title}</h2>
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-zinc-500">
          <tr><th className="py-1">Group</th><th>Posts</th><th>Avg views</th><th>Avg likes</th><th>Avg saves</th></tr>
        </thead>
        <tbody className="text-zinc-300">
          {rows.map((r) => (
            <tr key={r.key} className="border-t border-zinc-900">
              <td className="py-1 capitalize">{r.key}</td><td>{r.n}</td><td>{num(r.views)}</td><td>{num(r.likes)}</td><td>{num(r.saves)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default async function AnalyticsPage() {
  await connection() // always show live data
  const [{ reels }, followers] = await Promise.all([loadReels(), loadFollowers()])
  const done = posted(reels).filter((r) => r.stats)
  const sum = (k: keyof Stats) => done.reduce((s, r) => s + Number(r.stats?.[k] ?? 0), 0)
  const top = [...done].sort((a, b) => score(b) - score(a)).slice(0, 10)
  const totals: [string, number][] = [['Views', sum('views')], ['Reach', sum('reach')], ['Likes', sum('likes')], ['Comments', sum('comments')], ['Saves', sum('saves')], ['Shares', sum('shares')]]

  return (
    <div>
      <Header title="Analytics" description={`Instagram numbers for ${done.length} posted Reels · refreshed hourly`} />
      {!done.length && <p className="mb-6 text-sm text-zinc-500">The first numbers arrive within an hour of the stats job running.</p>}

      <div className="mb-6 grid grid-cols-3 gap-3 md:grid-cols-6">
        {totals.map(([k, v]) => (
          <div key={k} className="rounded-lg border border-zinc-800 bg-zinc-950 p-3">
            <p className="text-xs uppercase tracking-wide text-zinc-500">{k}</p>
            <p className="mt-1 text-lg text-white">{num(v)}</p>
          </div>
        ))}
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <Table title="Language" rows={by(done, (r) => (r.lang === 'sw' ? 'Swahili' : 'English'))} />
        <Table title="Series" rows={by(done, (r) => (r.series === 'voice' ? 'Voice' : 'Quotes'))} />
        <Table title="Design" rows={by(done, (r) => (r.series === 'voice' ? `voice · ${r.theme}` : r.theme))} />
        <Table title="Time posted (EAT)" rows={by(done, (r) => hourEat(r.posted_at))} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4 lg:col-span-2">
          <h2 className="mb-2 text-sm text-zinc-300">Top 10 Reels</h2>
          <ol className="space-y-2 text-sm">
            {top.map((r) => (
              <li key={r.slot} className="flex gap-3">
                <span className="w-10 shrink-0 text-xs text-zinc-500">{label(r)}</span>
                <a href={r.permalink ?? '#'} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-zinc-200 hover:underline">{r.quote}</a>
                <span className="shrink-0 text-xs text-zinc-400">{num(r.stats?.views)} views · {num(r.stats?.likes)} likes</span>
              </li>
            ))}
          </ol>
        </section>
        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <h2 className="mb-2 text-sm text-zinc-300">Followers</h2>
          {!followers.length && <p className="text-xs text-zinc-500">Recorded once a day from now on.</p>}
          <ul className="space-y-1 text-sm">
            {followers.slice(0, 14).map((f) => (
              <li key={f.day} className="flex justify-between text-zinc-300"><span className="text-zinc-500">{f.day}</span><span>{num(f.followers)}</span></li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
