import Link from 'next/link'
import { connection } from 'next/server'
import { Header } from '@/components/admin/Header'
import { Platforms, StatusBadge } from '@/components/admin/SolitudeBits'
import { eat, label, loadReels, num, posted, videoUrl } from '@/lib/solitude'
import type { Reel } from '@/lib/solitude'
import { hold, pauseAll, resume, resumeAll, retry, saveCaption } from './actions'

// Every Reel with its video, caption, schedule and where it is posted. Buttons: hold, resume, retry, edit caption.

const FILTERS = { upcoming: 'Upcoming', voice: 'Voice series', posted: 'Posted', problems: 'Problems' } as const
type Filter = keyof typeof FILTERS

const btn = 'rounded bg-zinc-800 px-3 py-1 text-xs text-zinc-100 hover:bg-zinc-700'

function Act({ action, slot, text }: { action: (f: FormData) => Promise<void>; slot: number; text: string }) {
  return (
    <form action={action}>
      <input type="hidden" name="slot" value={slot} />
      <button className={btn}>{text}</button>
    </form>
  )
}

function Media({ r }: { r: Reel }) {
  if (r.status !== 'posted') {
    return <video src={`${videoUrl(r)}#t=2`} controls preload="metadata" playsInline className="aspect-[9/16] w-full bg-black object-cover" />
  }
  return (
    <a href={r.permalink ?? '#'} target="_blank" rel="noreferrer" className="block aspect-[9/16] w-full bg-zinc-900">
      {r.stats?.thumb ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={r.stats.thumb} alt={r.quote} className="h-full w-full object-cover" />
      ) : (
        <span className="flex h-full items-center justify-center p-6 text-center text-sm text-zinc-400">{r.quote}<br />Open on Instagram</span>
      )}
    </a>
  )
}

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  await connection() // always show live data
  const f = ((await searchParams).f ?? 'upcoming') as Filter
  const { reels, error } = await loadReels()
  const lists: Record<Filter, () => Reel[]> = {
    upcoming: () => reels.filter((r) => ['queued', 'processing', 'held'].includes(r.status)).slice(0, 30),
    voice: () => reels.filter((r) => r.series === 'voice'),
    posted: () => posted(reels).slice(0, 30),
    problems: () => reels.filter((r) => r.status === 'failed' || r.status === 'held' || (r.status !== 'posted' && r.last_error) || r.xpost?.state === 'failed'),
  }
  const list = (lists[f] ?? lists.upcoming)()
  const anyHeld = reels.some((r) => r.status === 'held')

  return (
    <div>
      <Header title="Content" description="Every Reel: video, caption, schedule (EAT) and where it is posted" />
      {error && <p className="mb-4 text-sm text-red-400">Could not load the Reels: {error}</p>}

      <div className="mb-5 flex flex-wrap items-center gap-2">
        {(Object.keys(FILTERS) as Filter[]).map((k) => (
          <Link key={k} href={`?f=${k}`} className={`rounded-full border px-3 py-1 text-xs ${k === f ? 'border-zinc-500 bg-zinc-800 text-white' : 'border-zinc-800 text-zinc-400 hover:text-zinc-200'}`}>
            {FILTERS[k]}
          </Link>
        ))}
        <form action={anyHeld ? resumeAll : pauseAll} className="ml-auto">
          <button className={btn}>{anyHeld ? 'Resume all held' : 'Pause all posting'}</button>
        </form>
      </div>

      {!list.length && <p className="text-sm text-zinc-500">Nothing here.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((r) => (
          <article key={r.slot} className="overflow-hidden rounded-lg border border-zinc-800 bg-zinc-950">
            <Media r={r} />
            <div className="space-y-2 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                <span>{label(r)}</span>
                <span className="uppercase">{r.lang}</span>
                <span className="capitalize">{r.series === 'voice' ? r.byline : r.theme}</span>
                <StatusBadge s={r.status} />
              </div>
              <p className="text-zinc-100">{r.quote}</p>
              <p className="text-xs text-zinc-500">{r.status === 'posted' ? `Posted ${eat(r.posted_at)}` : `Due ${eat(r.due_at)}`}</p>
              <Platforms r={r} />
              {r.stats && (
                <p className="text-xs text-zinc-400">
                  {num(r.stats.views)} views · {num(r.stats.likes)} likes · {num(r.stats.comments)} comments · {num(r.stats.saves)} saves
                </p>
              )}
              {r.status !== 'posted' && r.last_error && <p className="break-words text-xs text-amber-300/80">{r.last_error}</p>}
              {r.xpost?.error && r.xpost.state !== 'skipped' && <p className="break-words text-xs text-amber-300/80">TikTok/YouTube: {r.xpost.error}</p>}
              <details className="text-xs">
                <summary className="cursor-pointer text-zinc-400">Caption</summary>
                {r.status === 'posted' ? (
                  <p className="mt-2 whitespace-pre-wrap text-zinc-300">{r.caption}</p>
                ) : (
                  <form action={saveCaption} className="mt-2 space-y-2">
                    <input type="hidden" name="slot" value={r.slot} />
                    <textarea name="caption" defaultValue={r.caption} rows={8} className="w-full rounded border border-zinc-800 bg-black p-2 text-zinc-200" />
                    <button className={btn}>Save caption</button>
                  </form>
                )}
              </details>
              <div className="flex gap-2">
                {r.status === 'queued' && <Act action={hold} slot={r.slot} text="Hold" />}
                {r.status === 'held' && <Act action={resume} slot={r.slot} text="Resume" />}
                {r.status === 'failed' && <Act action={retry} slot={r.slot} text="Retry" />}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
