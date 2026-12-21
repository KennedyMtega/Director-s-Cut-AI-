// Small shared pieces for the Solitude dashboard: status badge and the per-platform chips.
import type { Reel } from '@/lib/solitude'

const STATUS_STYLE: Record<Reel['status'], string> = {
  posted: 'border-emerald-900 bg-emerald-950 text-emerald-300',
  processing: 'border-amber-900 bg-amber-950 text-amber-300',
  queued: 'border-zinc-800 bg-zinc-900 text-zinc-400',
  held: 'border-sky-900 bg-sky-950 text-sky-300',
  failed: 'border-red-900 bg-red-950 text-red-300',
}

export function StatusBadge({ s }: { s: Reel['status'] }) {
  return <span className={`rounded border px-2 py-0.5 text-xs ${STATUS_STYLE[s]}`}>{s}</span>
}

const TONE = {
  ok: 'border-emerald-900 text-emerald-300',
  busy: 'border-amber-900 text-amber-300',
  bad: 'border-red-900 text-red-300',
  wait: 'border-zinc-800 text-zinc-500',
}

function Chip({ name, text, tone, href }: { name: string; text: string; tone: keyof typeof TONE; href?: string | null }) {
  const cls = `rounded-full border px-2 py-0.5 ${TONE[tone]}`
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={`${cls} hover:underline`}>{name} · {text}</a>
  ) : (
    <span className={cls}>{name} · {text}</span>
  )
}

export function Platforms({ r }: { r: Reel }) {
  const x = r.xpost
  const other = (key: string, name: string) => {
    const v = x?.platforms?.[key]
    if (v) return <Chip name={name} href={v.url} text={v.status} tone={v.status === 'published' ? 'ok' : v.status === 'failed' ? 'bad' : 'busy'} />
    if (x?.state === 'sent') return <Chip name={name} text="sending" tone="busy" />
    if (x?.state === 'skipped') return <Chip name={name} text="skipped" tone="wait" />
    if (x?.state === 'retry') return <Chip name={name} text="retrying" tone="busy" />
    if (x?.state === 'failed') return <Chip name={name} text="failed" tone="bad" />
    return <Chip name={name} text={r.status === 'posted' ? 'next' : 'after Instagram'} tone="wait" />
  }
  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      <Chip
        name="Instagram" href={r.permalink}
        text={r.status === 'posted' ? 'posted' : r.status === 'processing' ? 'uploading' : r.status}
        tone={r.status === 'posted' ? 'ok' : r.status === 'processing' ? 'busy' : r.status === 'failed' ? 'bad' : 'wait'}
      />
      {other('tiktok', 'TikTok')}
      {other('youtube', 'YouTube')}
    </div>
  )
}
