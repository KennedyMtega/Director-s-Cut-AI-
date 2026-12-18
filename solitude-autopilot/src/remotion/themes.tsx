// Seven art-directed looks, all sharing one type system and one motion language.
// poster · editorial · highlighter · handwritten · sun · dusk · cinematic
import React from 'react'
import { Img, Video, staticFile } from 'remotion'
import { Gif } from '@remotion/gif'
import type { Align, Box, FontSpec, Layout, TextSpec } from './engine/measure'
import { measure } from './engine/measure'
import type { KStyle } from './engine/KineticText'
import { circleGeom, circleRun, easeInOut, easeOut, handArrow } from './engine/KineticText'
import type { Plan } from './engine/timeline'
import { Acacia, Birds, Grain, GridLines, Paper, Ridge, Rule, Stars, Toggle, Txt, VLabel } from './engine/primitives'

export type ThemeId = 'poster' | 'editorial' | 'highlighter' | 'handwritten' | 'sun' | 'dusk' | 'cinematic'
export type PostProps = {
  theme: ThemeId
  variant: number
  lang: 'sw' | 'en'
  text: string // quote, with [highlight] markup
  credit: string
  meta: string
  secondary: string // original-language line, when the source is neither English nor Swahili
  tag: string // one-word theme, e.g. SUBIRA / PATIENCE
  index: number // post number → "Nº 014"
  cta: string
  ctaIcon: 'save' | 'send' | 'follow'
  kicker: string
  handle: string
  background: string // file in public/backgrounds
  music: string // file in public/music
}
export type Pal = { [k: string]: string }
export type Scene = { spec: TextSpec; box: Box; k: KStyle }
export type Ctx = { p: PostProps; pal: Pal; frame: number; len: number; plan: Plan; L: Layout; part: 'quote' | 'card' }
export type ThemeDef = {
  pal: (v: number) => Pal
  curtain: (pal: Pal) => [string, string]
  quote: (p: PostProps, pal: Pal) => Scene
  card: (p: PostProps, pal: Pal) => Scene
  ink: (pal: Pal) => { ink: string; muted: string }
  Bg: React.FC<{ c: Ctx }>
  Extras: React.FC<{ c: Ctx }>
}

const ANTON: FontSpec = { family: 'Anton', weight: 400, ls: 0.004 }
const pf = (weight: number, italic = false, ls = -0.004): FontSpec => ({ family: 'Playfair Display', weight, italic, ls })
const inter = (weight: number, ls = 0): FontSpec => ({ family: 'Inter', weight, ls })
const caveat = (weight: number): FontSpec => ({ family: 'Caveat', weight, ls: 0 })
const LABEL = inter(600, 0.3)
export const num = (n: number) => `Nº ${String(n).padStart(3, '0')}`
const words = (t: string) => t.trim().split(/\s+/).length
const ax = (b: Box, a: Align) => (a === 'left' ? b.x : a === 'right' ? b.x + b.w : b.x + b.w / 2)
const quoted = (s: string) => `“${s}”`

const Media: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) => {
  const url = staticFile(`backgrounds/${src}`)
  const st: React.CSSProperties = { position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, objectFit: 'cover', ...style }
  if (/\.gif$/i.test(src)) return <Gif src={url} width={1080} height={1920} fit="cover" style={st} />
  if (/\.(mp4|webm|mov)$/i.test(src)) return <Video src={url} muted loop style={st} />
  return <Img src={url} style={st} />
}

/** Credit, meta and original-language line, stacked under the quote and aligned with it. */
const Byline: React.FC<{
  c: Ctx; x: number; y: number; align: Align; color: string; muted: string
  creditFont?: FontSpec; creditSize?: number; upper?: boolean; dash?: boolean; maxW?: number
}> = ({ c, x, y, align, color, muted, creditFont = inter(600, 0.26), creditSize = 21, upper = true, dash = true, maxW = 820 }) => {
  const { p, frame, plan } = c
  let yy = y
  const out: React.ReactNode[] = []
  if (p.secondary) {
    out.push(<Txt key="s" x={x} y={yy} f={inter(500, 0)} size={28} color={muted} frame={frame} at={plan.tSecondary} align={align} maxW={maxW} lh={1.35}>{quoted(p.secondary)}</Txt>)
    yy += 28 * 1.35 * Math.ceil(measure(quoted(p.secondary), inter(500), 28).w / maxW) + 26
  }
  if (p.credit) {
    const dx = dash ? 62 : 0
    if (dash) out.push(<Rule key="d" x={align === 'right' ? x - 44 : x} y={yy + creditSize * 0.62} w={44} color={color} frame={frame} at={plan.tCredit} thick={2} alignRight={align === 'right'} />)
    out.push(<Txt key="c" x={align === 'right' ? x - dx : x + dx} y={yy} f={creditFont} size={creditSize} color={color} frame={frame} at={plan.tCredit} align={align === 'center' ? 'left' : align} upper={upper}>{p.credit}</Txt>)
    if (p.meta) out.push(<Txt key="m" x={align === 'right' ? x - dx : x + dx} y={yy + creditSize * 1.55} f={inter(500, 0.1)} size={19} color={muted} frame={frame} at={plan.tCredit + 8} align={align === 'center' ? 'left' : align} upper>{p.meta}</Txt>)
  }
  return <>{out}</>
}

// ─────────────────────────────────────────── poster
const POSTER: Pal[] = [
  { bg: '#D52B27', ink: '#121212', hl: '#F4ECDF', bt: '#D52B27', dark: '' },
  { bg: '#121212', ink: '#EFE7DA', hl: '#E8572A', bt: '#121212', dark: '1' },
  { bg: '#EDE6DA', ink: '#141414', hl: '#D52B27', bt: '#EDE6DA', dark: '' },
  { bg: '#1F3FBF', ink: '#F2EDE4', hl: '#F4C430', bt: '#1F3FBF', dark: '1' },
  { bg: '#12372A', ink: '#EDE6DA', hl: '#E9C46A', bt: '#12372A', dark: '1' },
  { bg: '#E9B92F', ink: '#141414', hl: '#F7F2E8', bt: '#141414', dark: '' },
]
const poster: ThemeDef = {
  pal: (v) => ({ ...POSTER[v % POSTER.length], align: v % 2 ? 'right' : 'left' }),
  curtain: (pal) => [pal.ink, pal.hl],
  ink: (pal) => ({ ink: pal.ink, muted: pal.ink }),
  quote: (p, pal) => ({
    spec: { font: ANTON, upper: true, lh: 0.92, gap: 0.22, min: 80, max: 290, align: pal.align as Align, valign: 'center', perLine: words(p.text) <= 6 ? 2 : 3 },
    box: { x: 90, y: 290, w: 840, h: 960 },
    k: { color: pal.ink, hlColor: pal.ink, accent: pal.hl, blockText: pal.bt, hl: 'block', reveal: 'mask', ball: pal.hl, ballK: 0.075 },
  }),
  card: (p, pal) => ({
    spec: { font: ANTON, upper: true, lh: 0.94, gap: 0.22, min: 70, max: 180, align: pal.align as Align, valign: 'center', perLine: 2 },
    box: { x: 90, y: 600, w: 840, h: 560 },
    k: { color: pal.ink, hlColor: pal.ink, accent: pal.hl, blockText: pal.bt, hl: 'block', reveal: 'mask', ball: pal.hl, ballK: 0.08 },
  }),
  Bg: ({ c }) => <Paper color={c.pal.bg} ink={c.pal.ink} grain={c.pal.dark ? 0.12 : 0.26} />,
  Extras: ({ c }) => {
    const { p, pal, frame, plan, L } = c
    const right = pal.align === 'right'
    const tag = (p.tag || '').toUpperCase()
    const tagSize = tag ? Math.min(150, (470 / Math.max(1, measure(tag + '.', ANTON, 100).w)) * 100) : 0
    const tp = easeOut((frame - plan.tCredit - 6) / 12)
    return (
      <>
        <Txt x={90} y={166} f={inter(800, 0.02)} size={30} color={pal.ink} frame={frame} at={8}>{num(p.index)}</Txt>
        <Txt x={990} y={172} f={LABEL} size={21} color={pal.ink} frame={frame} at={12} align="right">SOLITUDE SCRIPT</Txt>
        <Rule x={90} y={226} w={900} color={pal.ink} frame={frame} at={10} thick={3} />
        <Byline c={c} x={right ? 930 : 90} y={Math.max(L.bottom + 46, 1290)} align={right ? 'right' : 'left'} color={pal.ink} muted={pal.ink} creditFont={inter(700, 0.16)} creditSize={23} maxW={520} />
        {tag ? (
          <div style={{ position: 'absolute', top: 1520 - tagSize * 1.05, height: tagSize * 1.1, overflow: 'hidden', ...(right ? { left: 90 } : { right: 150 }) }}>
            <div style={{ fontFamily: '"Anton"', fontSize: tagSize, lineHeight: `${tagSize * 1.1}px`, color: pal.ink, whiteSpace: 'pre', transform: `translateY(${(1 - tp) * tagSize * 1.1}px)` }}>
              {tag}<span style={{ color: pal.hl }}>.</span>
            </div>
          </div>
        ) : null}
      </>
    )
  },
}

// ─────────────────────────────────────────── editorial
const ED_ACCENT = ['#E8572A', '#2C5BC6', '#1F8A5B']
const editorial: ThemeDef = {
  pal: (v) => ({ paper: '#EEEBE5', ink: '#161616', line: '#DCD7CE', muted: '#6E675E', accent: ED_ACCENT[v % 3], align: v % 2 ? 'right' : 'left' }),
  curtain: (pal) => [pal.ink, pal.accent],
  ink: (pal) => ({ ink: pal.ink, muted: pal.muted }),
  quote: (p, pal) => ({
    spec: { font: pf(500), hlFont: pf(800, true, 0.004), lh: 1.12, gap: 0.27, min: 58, max: 128, align: pal.align as Align, valign: 'center', balance: true },
    box: { x: 90, y: 380, w: 840, h: 860 },
    k: { color: pal.ink, hlColor: pal.ink, accent: pal.accent, hl: 'circle', reveal: 'rise', ball: pal.accent, ballK: 0.085 },
  }),
  card: (p, pal) => ({
    spec: { font: pf(500), hlFont: pf(800, true, 0.004), lh: 1.12, gap: 0.27, min: 56, max: 104, align: pal.align as Align, valign: 'center', balance: true },
    box: { x: 90, y: 640, w: 840, h: 520 },
    k: { color: pal.ink, hlColor: pal.ink, accent: pal.accent, hl: 'circle', reveal: 'rise', ball: pal.accent, ballK: 0.085 },
  }),
  Bg: ({ c }) => (
    <>
      <Paper color={c.pal.paper} ink={c.pal.ink} grain={0.2} />
      <GridLines frame={c.frame} color={c.pal.line} />
    </>
  ),
  Extras: ({ c }) => {
    const { p, pal, frame, plan, L } = c
    const right = pal.align === 'right'
    const credit = p.credit ? `— ${p.credit}` : ''
    const cw = credit ? measure(credit, pf(700, true), 40).w : 0
    const run = circleRun(L)
    let arrow: React.ReactNode = null
    if (run && credit) {
      const g = circleGeom(L, run)
      const sx = g.cx + (right ? 0.3 : -0.3) * g.rx
      const sy = g.cy + g.ry + 16
      const ex = right ? 930 - cw - 30 : 90 + cw + 30
      const ey = 1404
      if (ey - sy > 110) {
        const a = handArrow(sx, sy, ex, ey)
        const pr = easeInOut((frame - plan.tBeat - 24) / 18)
        if (pr > 0)
          arrow = (
            <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0 }}>
              <path d={a.body.d} fill="none" stroke={pal.accent} strokeWidth={5} strokeLinecap="round" strokeDasharray={a.body.len} strokeDashoffset={a.body.len * (1 - pr)} />
              {pr > 0.92 ? <path d={a.head} fill="none" stroke={pal.accent} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" /> : null}
            </svg>
          )
      }
    }
    return (
      <>
        <Txt x={90} y={174} f={LABEL} size={21} color={pal.ink} frame={frame} at={10}>{`${num(p.index)} — SOLITUDE SCRIPT`}</Txt>
        <Toggle x={912} y={160} frame={frame} at={24} ink={pal.ink} paper={pal.paper} />
        {p.secondary ? <Txt x={right ? 930 : 90} y={L.bottom + 40} f={inter(500)} size={29} color={pal.muted} frame={frame} at={plan.tSecondary} align={right ? 'right' : 'left'} maxW={760}>{quoted(p.secondary)}</Txt> : null}
        {credit ? <Txt x={right ? 930 : 90} y={1380} f={pf(700, true)} size={40} color={pal.ink} frame={frame} at={plan.tCredit} align={right ? 'right' : 'left'}>{credit}</Txt> : null}
        {p.meta ? <Txt x={right ? 930 : 90} y={1442} f={inter(600, 0.24)} size={18} color={pal.muted} frame={frame} at={plan.tCredit + 8} align={right ? 'right' : 'left'} upper>{p.meta}</Txt> : null}
        <Txt x={right ? 90 : 930} y={1386} f={inter(600, 0.24)} size={18} color={pal.muted} frame={frame} at={plan.tCredit + 12} align={right ? 'left' : 'right'} lh={1.6}>{'MADE BY\n@SOLITUDE_SCRIPT'}</Txt>
        {arrow}
      </>
    )
  },
}

// ─────────────────────────────────────────── highlighter (book page)
const SWIPES = ['#F4D449', '#B9DB6F', '#9DCBEA', '#F3AFC2']
const hlScene = (p: PostProps, pal: Pal, box: Box, max: number): Scene => {
  const v = Number(pal.v)
  return {
    spec: { font: pf(700, false, -0.002), lh: 1.3, gap: 0.27, min: 44, max, align: 'left', valign: 'center' },
    box,
    k: { color: pal.ink, hlColor: pal.ink, accent: SWIPES[v % 4], swipes: [0, 1, 2, 3].map((i) => SWIPES[(i + v) % 4]), hl: 'swipe', reveal: 'fade', ghost: 0.13, ball: pal.ink, ballK: 0.1 },
  }
}
const highlighter: ThemeDef = {
  pal: (v) => ({ paper: '#ECE6D8', ink: '#1B1B1B', muted: '#857C6D', v: String(v), sw: SWIPES[v % 4] }),
  curtain: (pal) => [pal.ink, pal.sw],
  ink: (pal) => ({ ink: pal.ink, muted: pal.muted }),
  quote: (p, pal) => hlScene(p, pal, { x: 110, y: 340, w: 820, h: 920 }, 128),
  card: (p, pal) => hlScene(p, pal, { x: 110, y: 640, w: 820, h: 500 }, 96),
  Bg: ({ c }) => (
    <>
      <Paper color={c.pal.paper} ink={c.pal.ink} grain={0.22} />
      <Txt x={540} y={176} f={pf(500, true)} size={26} color={c.pal.muted} frame={c.frame} at={8} align="center">Solitude Script</Txt>
      <Rule x={110} y={226} w={820} color={c.pal.muted} frame={c.frame} at={10} thick={1.5} />
    </>
  ),
  Extras: ({ c }) => {
    const { p, pal, frame, plan, L } = c
    let y = L.bottom + 44
    const out: React.ReactNode[] = []
    if (p.secondary) {
      out.push(<Txt key="s" x={110} y={y} f={inter(500)} size={29} color={pal.muted} frame={frame} at={plan.tSecondary} maxW={800}>{quoted(p.secondary)}</Txt>)
      y += 29 * 1.3 * Math.ceil(measure(quoted(p.secondary), inter(500), 29).w / 800) + 30
    }
    if (p.credit) out.push(<Txt key="c" x={930} y={y} f={pf(700, true)} size={40} color={pal.ink} frame={frame} at={plan.tCredit} align="right">{`— ${p.credit}`}</Txt>)
    if (p.meta) out.push(<Txt key="m" x={930} y={y + 60} f={inter(600, 0.22)} size={18} color={pal.muted} frame={frame} at={plan.tCredit + 8} align="right" upper>{p.meta}</Txt>)
    out.push(<Txt key="n" x={540} y={1478} f={pf(500)} size={26} color={pal.muted} frame={frame} at={12} align="center">{`— ${p.index} —`}</Txt>)
    return <>{out}</>
  },
}

// ─────────────────────────────────────────── handwritten (notebook)
const handwritten: ThemeDef = {
  pal: (v) => ({ paper: '#F4F1EA', ink: '#1E2A44', pen: v % 2 ? '#C8432B' : '#2C5BC6', rule: '#C7D4E8', margin: '#E5A6A6', muted: '#6B7489' }),
  curtain: (pal) => [pal.ink, pal.pen],
  ink: (pal) => ({ ink: pal.ink, muted: pal.muted }),
  quote: (p, pal) => ({
    spec: { font: caveat(700), lh: 1.16, gap: 0.26, min: 70, max: 150, align: 'left', valign: 'center', balance: true },
    box: { x: 180, y: 400, w: 750, h: 860 },
    k: { color: pal.ink, hlColor: pal.pen, accent: pal.pen, hl: 'underline', reveal: 'write', ball: pal.pen, ballK: 0.075, jitter: true },
  }),
  card: (p, pal) => ({
    spec: { font: caveat(700), lh: 1.16, gap: 0.26, min: 64, max: 124, align: 'left', valign: 'center', balance: true },
    box: { x: 180, y: 640, w: 750, h: 500 },
    k: { color: pal.ink, hlColor: pal.pen, accent: pal.pen, hl: 'underline', reveal: 'write', ball: pal.pen, ballK: 0.075, jitter: true },
  }),
  Bg: ({ c }) => {
    const { L, pal, frame } = c
    const off = L.size * 0.12
    const base0 = (L.lines[0]?.base ?? 600) + off
    const step = L.lhPx
    const ys: number[] = []
    for (let y = base0 - Math.floor((base0 - 250) / step) * step; y < 1640; y += step) ys.push(y)
    const p = easeOut((frame - 4) / 30)
    return (
      <>
        <Paper color={pal.paper} ink={pal.ink} grain={0.2} />
        <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0 }}>
          {ys.map((y, i) => <line key={i} x1={0} x2={1080 * p} y1={y} y2={y} stroke={pal.rule} strokeWidth={2} />)}
          <line x1={140} x2={140} y1={0} y2={1920 * p} stroke={pal.margin} strokeWidth={2.5} />
          {[380, 960, 1540].map((y) => <circle key={y} cx={62} cy={y} r={19} fill="#E3DED4" />)}
        </svg>
      </>
    )
  },
  Extras: ({ c }) => {
    const { p, pal, frame, plan, L } = c
    const last = L.lines[L.lines.length - 1]
    let y = (last?.base ?? L.bottom) + L.lhPx * 0.35
    const out: React.ReactNode[] = []
    out.push(<Txt key="h" x={180} y={186} f={inter(600, 0.26)} size={20} color={pal.muted} frame={frame} at={8}>{`${num(p.index)} · SOLITUDE SCRIPT`}</Txt>)
    out.push(<Txt key="q" x={150} y={L.top - L.size * 0.62} f={caveat(700)} size={L.size * 1.5} color={pal.pen} frame={frame} at={20} lh={1}>{'“'}</Txt>)
    if (p.secondary) {
      out.push(<Txt key="s" x={180} y={y} f={caveat(500)} size={50} color={pal.muted} frame={frame} at={plan.tSecondary} maxW={750} lh={1.1}>{quoted(p.secondary)}</Txt>)
      y += 50 * 1.1 * Math.ceil(measure(quoted(p.secondary), caveat(500), 50).w / 750) + 18
    }
    if (p.credit) out.push(<Txt key="c" x={930} y={y} f={caveat(700)} size={60} color={pal.ink} frame={frame} at={plan.tCredit} align="right" lh={1.1}>{`— ${p.credit}`}</Txt>)
    if (p.meta) out.push(<Txt key="m" x={180} y={1492} f={inter(600, 0.22)} size={18} color={pal.muted} frame={frame} at={plan.tCredit + 8} upper>{p.meta}</Txt>)
    return <>{out}</>
  },
}

// ─────────────────────────────────────────── sun (Japanese-minimal ink)
const SUNS = ['#E8572A', '#C8432B', '#D9822B']
const sunBox = (pal: Pal, y: number, h: number): Box => (pal.side === 'left' ? { x: 585, y, w: 405, h } : { x: 95, y, w: 405, h })
const sunScene = (pal: Pal, box: Box, max: number): Scene => ({
  spec: { font: pf(500), hlFont: pf(800, true, 0.004), lh: 1.24, gap: 0.27, min: 40, max, align: 'left', valign: 'top', balance: true },
  box,
  k: { color: pal.ink, hlColor: pal.sun, accent: pal.sun, hl: 'ink', reveal: 'rise', ball: pal.sun, ballK: 0.12 },
})
const sun: ThemeDef = {
  pal: (v) => ({ paper: '#EFE8DA', ink: '#22201D', muted: '#7C756B', sun: SUNS[v % 3], side: v % 2 ? 'right' : 'left' }),
  curtain: (pal) => [pal.ink, pal.sun],
  ink: (pal) => ({ ink: pal.ink, muted: pal.muted }),
  quote: (p, pal) => sunScene(pal, sunBox(pal, 300, 620), 84),
  card: (p, pal) => sunScene(pal, sunBox(pal, 380, 480), 76),
  Bg: ({ c }) => {
    const { pal, frame, len, p } = c
    const t = frame / len
    const cx = pal.side === 'left' ? 300 : 780
    const ink = /^ink-/i.test(p.background)
    return (
      <>
        <Paper color={pal.paper} ink={pal.ink} grain={0.24} />
        <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0 }}>
          <circle cx={cx} cy={700 - 90 * t - 40 * easeOut(frame / 40)} r={205} fill={pal.sun} />
        </svg>
        {ink ? (
          <Media src={p.background} style={{ top: 860, height: 1060, mixBlendMode: 'multiply' }} />
        ) : (
          <>
            <Ridge seed={21} y={1270} amp={230} color="#9C9486" opacity={0.42} fade={360} drift={frame * 0.12} />
            <Ridge seed={33} y={1400} amp={260} color="#57524A" opacity={0.7} fade={340} drift={frame * 0.25} />
            <Ridge seed={47} y={1560} amp={190} color="#1E1C19" opacity={0.9} fade={300} drift={frame * 0.45} />
          </>
        )}
      </>
    )
  },
  Extras: ({ c }) => {
    const { p, pal, frame } = c
    const box = sunBox(pal, 300, 620)
    return (
      <>
        <Txt x={box.x} y={236} f={LABEL} size={20} color={pal.muted} frame={frame} at={10}>{num(p.index)}</Txt>
        <Byline c={c} x={box.x} y={c.L.bottom + 40} align="left" color={pal.ink} muted={pal.muted} maxW={405} />
        {p.tag ? (pal.side === 'left'
          ? <VLabel x={56} y={1180} text={p.tag} color={pal.ink} frame={frame} at={30} />
          : <VLabel x={1004} y={820} text={p.tag} color={pal.ink} frame={frame} at={30} />) : null}
      </>
    )
  },
}

// ─────────────────────────────────────────── dusk (flat landscape)
const DUSK: Pal[] = [
  { s0: '#F6CBA8', s1: '#F2A985', s2: '#EA8A70', s3: '#DC6C62', sun: '#FFE7C4', hills: '#7A4257', ground: '#2A1A27', text: '#F7EBDD', hl: '#FFC98B', head: '#2A1A27', night: '' },
  { s0: '#F5DFDF', s1: '#E9C9D5', s2: '#D2B8DA', s3: '#AE9FCB', sun: '#FFF4E3', hills: '#5D557F', ground: '#262540', text: '#F3EEF6', hl: '#F8CDA0', head: '#262540', night: '' },
  { s0: '#151C2F', s1: '#1F2A47', s2: '#2C3C63', s3: '#41557F', sun: '#F1E6CF', hills: '#1B2440', ground: '#0C111E', text: '#EEE7DA', hl: '#F2D49B', head: '#EEE7DA', night: '1' },
]
const duskScene = (pal: Pal): Scene => ({
  spec: { font: pf(700), hlFont: pf(800, true, 0.004), lh: 1.16, gap: 0.26, min: 44, max: 92, align: pal.align as Align, valign: 'center', balance: true },
  box: { x: 110, y: 1080, w: 820, h: 380 },
  k: { color: pal.text, hlColor: pal.hl, accent: pal.hl, hl: 'ink', reveal: 'rise', ball: pal.hl, ballK: 0.1 },
})
const dusk: ThemeDef = {
  pal: (v) => ({ ...DUSK[v % 3], align: Math.floor(v / 3) % 2 ? 'left' : 'center', side: v % 2 ? 'left' : 'right' }),
  curtain: (pal) => [pal.ground, pal.sun],
  ink: (pal) => ({ ink: pal.text, muted: pal.text }),
  quote: (p, pal) => duskScene(pal),
  card: (p, pal) => duskScene(pal),
  Bg: ({ c }) => {
    const { pal, frame, len } = c
    const t = frame / len
    const tx = pal.side === 'right' ? 830 : 250
    const hills = []
    for (let x = -20; x <= 1100; x += 20) hills.push(`${x} ${(950 - 26 * Math.sin(x / 170 + 1.3) - 14 * Math.sin(x / 61)).toFixed(1)}`)
    return (
      <>
        <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0 }}>
          <rect width={1080} height={400} fill={pal.s0} />
          <rect y={400} width={1080} height={250} fill={pal.s1} />
          <rect y={650} width={1080} height={180} fill={pal.s2} />
          <rect y={830} width={1080} height={200} fill={pal.s3} />
        </svg>
        {pal.night ? <Stars frame={frame} color={pal.sun} /> : null}
        <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0 }}>
          <circle cx={pal.side === 'right' ? 420 : 660} cy={960 - 140 * easeOut(t * 1.4)} r={140} fill={pal.sun} />
          <path d={`M-20 1100 L${hills.join(' L')} L1100 1100 Z`} fill={pal.hills} />
          <path d="M-20 1920 L-20 1000 Q540 975 1100 1000 L1100 1920 Z" fill={pal.ground} />
        </svg>
        <Acacia x={tx} y={1002} s={0.85} color={pal.ground} flip={pal.side === 'left'} />
        <Birds frame={frame} color={pal.night ? pal.text : pal.hills} y={540} />
        <Grain amount={0.14} light />
      </>
    )
  },
  Extras: ({ c }) => {
    const { p, pal, frame, L } = c
    const a = pal.align as Align
    return (
      <>
        <Txt x={540} y={178} f={LABEL} size={21} color={pal.head} frame={frame} at={10} align="center" opacity={0.8}>{`${num(p.index)} · SOLITUDE SCRIPT`}</Txt>
        <Byline c={c} x={a === 'center' ? 540 - 200 : 110} y={L.bottom + 36} align="left" color={pal.text} muted={pal.text} maxW={a === 'center' ? 400 : 820} dash={a !== 'center'} />
      </>
    )
  },
}

// ─────────────────────────────────────────── cinematic (photo)
const cineScene = (pal: Pal, box: Box, max: number): Scene => ({
  spec: { font: pf(700), lh: 1.14, gap: 0.26, min: 52, max, align: pal.align as Align, valign: 'center', balance: true },
  box,
  k: { color: pal.text, hlColor: pal.text, accent: pal.text, blockText: '#14161B', hl: 'block', reveal: 'rise', ball: pal.text, ballK: 0.09 },
})
const cinematic: ThemeDef = {
  pal: (v) => ({ text: '#F3EDE2', dark: '#0E1014', align: v % 2 ? 'right' : 'left' }),
  curtain: (pal) => [pal.dark, pal.text],
  ink: (pal) => ({ ink: pal.text, muted: pal.text }),
  quote: (p, pal) => cineScene(pal, { x: 90, y: 300, w: 880, h: 600 }, 108),
  card: (p, pal) => cineScene(pal, { x: 90, y: 640, w: 880, h: 480 }, 96),
  Bg: ({ c }) => {
    const { p, frame, len, part } = c
    const t = frame / len
    return (
      <>
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, background: '#0E1014' }} />
        {p.background ? <Media src={p.background} style={{ transform: `scale(${1.04 + 0.08 * t}) translateY(${-12 * t}px)`, transformOrigin: '50% 45%' }} /> : null}
        <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, background: 'linear-gradient(180deg, rgba(10,12,16,0.66) 0%, rgba(10,12,16,0.42) 38%, rgba(10,12,16,0.12) 62%, rgba(10,12,16,0.5) 100%)' }} />
        {part === 'card' ? <div style={{ position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, background: 'rgba(10,12,16,0.45)' }} /> : null}
        <Grain amount={0.1} light seed={3} />
      </>
    )
  },
  Extras: ({ c }) => {
    const { p, pal, frame, L } = c
    const a = pal.align as Align
    const x = a === 'right' ? 970 : 90
    return (
      <>
        <Txt x={x} y={212} f={LABEL} size={21} color={pal.text} frame={frame} at={10} align={a} opacity={0.82}>{`${num(p.index)} · SOLITUDE SCRIPT`}</Txt>
        <Byline c={c} x={x} y={L.bottom + 44} align={a} color={pal.text} muted="rgba(243,237,226,0.78)" />
      </>
    )
  },
}

export const THEMES: Record<ThemeId, ThemeDef> = { poster, editorial, highlighter, handwritten, sun, dusk, cinematic }
export { ax }
