import Link from 'next/link'
import { connection } from 'next/server'
import { Header } from '@/components/admin/Header'
import { Platforms } from '@/components/admin/SolitudeBits'
import { ago, eat, label, loadFollowers, loadReels, loadRuns, num, posted, videoUrl, waiting } from '@/lib/solitude'

// Overview: what posts next, what went out, whether every job is running, and the headline numbers.

function Card({ title, value, sub }: { title: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
      <p className="text-xs uppercase tracking-wide text-zinc-500">{title}</p>
      <p className="mt-1 text-lg text-white">{value}</p>
      {sub && <p className="mt-0.5 truncate text-xs text-zinc-500">{sub}</p>}
    </div>
  )
}

export default async function OverviewPage() {
  await connection() // always show live data
  const [{ reels, error }, runs, followers] = await Promise.all([loadReels(), loadRuns(), loadFollowers()])
  const queue = waiting(reels)
  const done = posted(reels)
  const next = queue[0]
  const published = (p: string) => reels.filter((r) => r.xpost?.platforms?.[p]?.status === 'published').length
  const total = (k: 'views' | 'likes' | 'saves') => done.reduce((s, r) => s + Number(r.stats?.[k] ?? 0), 0)
  const f0 = followers[0]
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)
  const f7 = followers.find((f) => f.day <= weekAgo)
  const until = (series: string) => eat(queue.filter((r) => r.series === series).at(-1)?.due_at)
  const run = (mode: string) => runs.find((r) => r.mode === mode)
  const fresh = (mode: string, minutes: number) => {
    const r = run(mode)
    return !!r?.ok && Date.now() - Date.parse(r.at) < minutes * 60e3
  }
  const xOff = run('xpost')?.note?.includes('ZERNIO_API_KEY')
  const health: [string, boolean, string][] = [
    ['Instagram poster (every 10 min)', fresh('post', 30), run('post') ? `last run ${ago(run('post')!.at)}${run('post')!.ok ? '' : ' · failed'}` : 'no run logged yet'],
    ['TikTok + YouTube via Zernio', !xOff && fresh('xpost', 30), xOff ? 'off: ZERNIO_API_KEY missing in Supabase' : run('xpost') ? `last run ${ago(run('xpost')!.at)}${run('xpost')!.ok ? '' : ' · failed'}` : 'no run logged yet'],
    ['Instagram numbers (hourly)', fresh('stats', 120), run('stats') ? `last run ${ago(run('stats')!.at)}` : 'no run logged yet'],
    ['Queue', queue.length >= 8, `${queue.length} waiting · quotes until ${until('quotes')} · voice until ${until('voice')}`],
  ]
  const toApprove = reels.filter((r) => r.series === 'voice' && r.status === 'held').length
  const problems = reels.filter((r) => r.status === 'failed' || (r.status !== 'posted' && r.last_error))
  const lastFail = runs.find((r) => !r.ok)
  const week = queue.filter((r) => r.due_at && Date.parse(r.due_at) < Date.now() + 7 * 864e5)

  return (
    <div>
      <Header title="Overview" description="Solitude Script autopilot · Instagram, TikTok and YouTube · times in EAT" />
      {error && <p className="mb-4 text-sm text-red-400">Could not load the Reels: {error}</p>}

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        <Card title="Next post" value={next ? eat(next.due_at) : 'Queue empty'} sub={next ? `${label(next)} · ${next.lang.toUpperCase()} · ${next.quote}` : undefined} />
        <Card title="Posted" value={`${done.length} on Instagram`} sub={`TikTok ${published('tiktok')} · YouTube ${published('youtube')}`} />
        <Card title="Instagram views" value={num(total('views'))} sub={`${num(total('likes'))} likes · ${num(total('saves'))} saves`} />
        <Card title="Followers" value={num(f0?.followers)} sub={f0 && f7 ? `${f0.followers - f7.followers >= 0 ? '+' : ''}${f0.followers - f7.followers} in 7 days` : 'tracked daily from now'} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <h2 className="mb-3 text-sm text-zinc-300">Health</h2>
          <ul className="space-y-2 text-sm">
            {health.map(([name, ok, text]) => (
              <li key={name} className="flex gap-2">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span><span className="text-zinc-200">{name}</span> <span className="text-zinc-500">· {text}</span></span>
              </li>
            ))}
          </ul>
          {toApprove > 0 && (
            <p className="mt-4 rounded border border-sky-900 bg-sky-950/40 p-3 text-xs text-sky-200">
              {toApprove} voice Reel(s) wait for your approval: <Link href="/admin/solitude?f=voice" className="underline">watch them and press Resume</Link>
            </p>
          )}
          {(problems.length > 0 || lastFail) && (
            <div className="mt-4 rounded border border-amber-900 bg-amber-950/40 p-3 text-xs text-amber-200">
              {problems.length > 0 && <p>{problems.length} Reel(s) need a look: <Link href="/admin/solitude?f=problems" className="underline">open Problems</Link></p>}
              {lastFail && <p className="mt-1 break-words text-amber-300/80">Last failed job ({lastFail.mode}, {ago(lastFail.at)}): {lastFail.note}</p>}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <h2 className="mb-3 text-sm text-zinc-300">Up next</h2>
          {next ? (
            <div className="flex gap-4">
              <video src={`${videoUrl(next)}#t=2`} controls preload="metadata" playsInline className="aspect-[9/16] w-32 shrink-0 rounded bg-black object-cover" />
              <div className="min-w-0 space-y-2 text-sm">
                <p className="text-zinc-100">{next.quote}</p>
                <p className="text-xs text-zinc-500">{label(next)} · {next.lang.toUpperCase()} · {next.series === 'voice' ? next.byline : next.theme} · {eat(next.due_at)}</p>
                <Platforms r={next} />
                <Link href="/admin/solitude" className="text-xs text-sky-400 hover:underline">All content →</Link>
              </div>
            </div>
          ) : <p className="text-sm text-zinc-500">Nothing waiting.</p>}
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <h2 className="mb-3 text-sm text-zinc-300">Next 7 days ({week.length})</h2>
          <ul className="divide-y divide-zinc-900 text-sm">
            {week.map((r) => (
              <li key={r.slot} className="flex gap-3 py-1.5">
                <span className="w-32 shrink-0 text-xs text-zinc-500">{eat(r.due_at)}</span>
                <span className="w-10 shrink-0 text-xs uppercase text-zinc-500">{r.series === 'voice' ? '🎙️' : ''}{r.lang}</span>
                <span className="truncate text-zinc-300">{r.quote}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-zinc-800 bg-zinc-950 p-4">
          <h2 className="mb-3 text-sm text-zinc-300">Latest posts</h2>
          <ul className="space-y-3 text-sm">
            {done.slice(0, 6).map((r) => (
              <li key={r.slot} className="space-y-1">
                <p className="truncate text-zinc-200">{r.quote}</p>
                <p className="text-xs text-zinc-500">
                  {eat(r.posted_at)}{r.stats ? ` · ${num(r.stats.views)} views · ${num(r.stats.likes)} likes` : ''}
                </p>
                <Platforms r={r} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
