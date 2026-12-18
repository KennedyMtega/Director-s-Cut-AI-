// Kinetic typography: every word is revealed as the ball lands on it, highlighted words get an accent,
// and the ball finally settles as the full stop. No glow, no blur: flat ink, real shapes.
import React from 'react'
import type { Layout } from './measure'
import { fontStyle } from './measure'
import { DROP } from './timeline'
import type { Reprise } from './timeline'

export type HlType = 'block' | 'swipe' | 'circle' | 'underline' | 'ink'
export type Reveal = 'rise' | 'mask' | 'write' | 'fade'
export type KStyle = {
  color: string
  hlColor: string // colour of highlighted words
  accent: string // colour of drawn accents (circle, underline, block)
  swipes?: string[] // marker colours, cycled per highlight group
  blockText?: string // word colour on top of a block
  hl: HlType
  reveal: Reveal
  ghost?: number // words pre-printed faintly before the ball reaches them
  ball: string
  ballK?: number
  jitter?: boolean // handwriting wobble
}

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t), 3)
export const easeInOut = (t: number) => { const x = clamp(t); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 }
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** 0 → 1 → 0 envelope over [a, b] with soft edges. */
export const envelope = (f: number, a: number, b: number, edge = 12) => clamp(Math.min((f - a) / edge, (b - f) / edge))

export type Run = { g: number; line: number; i0: number; i1: number; x0: number; x1: number }
export function runsOf(L: Layout): Run[] {
  const runs: Run[] = []
  L.words.forEach((w, i) => {
    if (!w.hl) return
    const prev = runs[runs.length - 1]
    if (prev && prev.g === w.g && prev.line === w.line && prev.i1 === i - 1) { prev.i1 = i; prev.x1 = w.x + w.w }
    else runs.push({ g: w.g, line: w.line, i0: i, i1: i, x0: w.x, x1: w.x + w.w })
  })
  return runs
}
/** The run that gets a hand-drawn circle: the first group, if it sits on one line. */
export function circleRun(L: Layout): Run | null {
  const runs = runsOf(L)
  const first = runs[0]
  if (!first || runs.some((r) => r !== first && r.g === first.g)) return null
  return first
}
export function circleGeom(L: Layout, run: Run) {
  const base = L.lines[run.line].base
  const top = base - L.capH
  const bottom = base + L.desc * 0.5
  return { cx: (run.x0 + run.x1) / 2, cy: (top + bottom) / 2, rx: (run.x1 - run.x0) / 2 + L.size * 0.3, ry: (bottom - top) / 2 + L.size * 0.3 }
}

function polyline(pts: [number, number][]) {
  let len = 0
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
  return { d: 'M' + pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L'), len }
}
export function handEllipse(cx: number, cy: number, rx: number, ry: number, seed: number) {
  const r = rng(seed)
  const a0 = Math.PI * (1.05 + r() * 0.15)
  const turns = 1.1 + r() * 0.06
  const ph = r() * 6
  const pts: [number, number][] = []
  for (let i = 0; i <= 90; i++) {
    const t = i / 90
    const a = a0 + t * Math.PI * 2 * turns
    const wob = 1 + 0.03 * Math.sin(a * 2 + ph) + 0.06 * t
    pts.push([cx + Math.cos(a) * rx * wob, cy + Math.sin(a) * ry * wob * (1 - 0.05 * t)])
  }
  return polyline(pts)
}
export function squiggle(x0: number, x1: number, y: number, amp: number, seed: number) {
  const r = rng(seed)
  const pts: [number, number][] = []
  const waves = Math.max(2, Math.round((x1 - x0) / 140))
  const ph = r() * Math.PI
  for (let i = 0; i <= 60; i++) {
    const t = i / 60
    pts.push([x0 + (x1 - x0) * t, y + Math.sin(t * Math.PI * 2 * waves + ph) * amp - t * amp * 0.8])
  }
  return polyline(pts)
}
export function handArrow(sx: number, sy: number, ex: number, ey: number) {
  const c1 = [sx + (ex - sx) * 0.1, sy + (ey - sy) * 0.65]
  const c2 = [ex + (sx - ex) * 0.55, ey + (sy - ey) * 0.05]
  const pts: [number, number][] = []
  for (let i = 0; i <= 40; i++) {
    const t = i / 40
    const u = 1 - t
    pts.push([
      u * u * u * sx + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * ex,
      u * u * u * sy + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * ey,
    ])
  }
  const ang = Math.atan2(ey - c2[1], ex - c2[0])
  const head = 26
  const h1: [number, number] = [ex - head * Math.cos(ang - 0.5), ey - head * Math.sin(ang - 0.5)]
  const h2: [number, number] = [ex - head * Math.cos(ang + 0.5), ey - head * Math.sin(ang + 0.5)]
  return { body: polyline(pts), head: `M${h1[0].toFixed(1)} ${h1[1].toFixed(1)} L${ex} ${ey} L${h2[0].toFixed(1)} ${h2[1].toFixed(1)}` }
}

export const ballRadius = (L: Layout, s: KStyle) => clamp(L.size * (s.ballK ?? 0.09), 9, 30)

type Props = {
  L: Layout
  lands: number[]
  period: boolean
  tPeriod: number
  tBeat: number
  focus: [number, number][]
  reprises?: Reprise[]
  frame: number
  s: KStyle
  seed?: number
}

export const KineticText: React.FC<Props> = ({ L, lands, period, tPeriod, tBeat, focus, reprises = [], frame, s, seed = 7 }) => {
  const size = L.size
  const r = ballRadius(L, s)
  const runs = runsOf(L)
  const circ = s.hl === 'circle' ? circleRun(L) : null
  const ghost = s.ghost ?? 0
  const fp = Math.max(0, ...focus.map(([a, b]) => envelope(frame, a, b, 14)))
  const jr = rng(seed * 31 + 5)
  const jit = L.words.map(() => (s.jitter ? { rot: (jr() - 0.5) * 3.2, dy: (jr() - 0.5) * 7 } : { rot: 0, dy: 0 }))

  // ── ball path: contact points on top of every word, the full stop, then any reprises ──
  const contact = (i: number) => ({ x: L.words[i].x + L.words[i].w / 2, y: L.lines[L.words[i].line].base - L.words[i].asc - 3 })
  const pts = L.words.map((_, i) => contact(i))
  const ts = [...lands]
  if (period && L.words.length) {
    const lw = L.words[L.words.length - 1]
    pts.push({ x: lw.x + lw.w + r + size * 0.05, y: L.lines[lw.line].base })
    ts.push(tPeriod)
  }
  const dips: number[][] = lands.map((t) => [t])
  if (pts.length) {
    const rest = pts[pts.length - 1]
    for (const rp of reprises) {
      if (rp.start <= ts[ts.length - 1]) continue
      pts.push(rest)
      ts.push(rp.start)
      rp.idx.forEach((wi, k) => {
        if (!L.words[wi]) return
        pts.push(contact(wi))
        ts.push(rp.lands[k])
        dips[wi].push(rp.lands[k])
      })
      pts.push(rest)
      ts.push(rp.back)
    }
  }
  const same = (a: { x: number; y: number }, b: { x: number; y: number }) => a.x === b.x && a.y === b.y
  let ball: { x: number; y: number; sx: number; sy: number } | null = null
  if (pts.length && frame >= ts[0] - DROP) {
    let x = pts[0].x
    let y = pts[0].y
    let since = -1
    let until = Infinity
    let restFor = -1
    if (frame < ts[0]) {
      const p = (frame - (ts[0] - DROP)) / DROP
      const y0 = -2 * r - 60
      y = y0 + (pts[0].y - y0) * p * p
      until = ts[0] - frame
    } else {
      let i = ts.length - 1
      for (let k = 0; k < ts.length - 1; k++) if (frame < ts[k + 1]) { i = k; break }
      if (i === 0 || !same(pts[i - 1], pts[i])) since = frame - ts[i]
      if (i < ts.length - 1 && !same(pts[i], pts[i + 1])) {
        const a = pts[i]
        const b = pts[i + 1]
        const p = (frame - ts[i]) / (ts[i + 1] - ts[i])
        const h = Math.min(240, Math.max(70, 50 + Math.hypot(b.x - a.x, b.y - a.y) * 0.28))
        x = a.x + (b.x - a.x) * p
        y = a.y + (b.y - a.y) * p - 4 * h * p * (1 - p)
        until = ts[i + 1] - frame
      } else {
        x = pts[i].x
        y = pts[i].y
        let k = i
        while (k > 0 && same(pts[k - 1], pts[k])) k--
        restFor = frame - ts[k]
      }
    }
    let sx = 1
    let sy = 1
    if (since >= 0 && since < 10) {
      sy = 1 - 0.3 * Math.exp(-since * 0.5) * Math.cos(since * 0.85)
      sx = 1 + (1 - sy) * 0.8
    } else if (until <= 3) {
      sy = 1.12
      sx = 0.92
    } else if (restFor > 24) {
      const ph = (restFor - 24) % 75
      if (ph < 16) { const k = 1 + 0.08 * Math.sin((Math.PI * ph) / 16); sx = k; sy = k }
    }
    ball = { x, y, sx, sy }
  }

  // ── accents behind the words ──
  const under: React.ReactNode[] = []
  const over: React.ReactNode[] = []
  const inRunNext = (i: number) => runs.some((rn) => i >= rn.i0 && i < rn.i1)
  if (s.hl === 'block' || s.hl === 'swipe') {
    L.words.forEach((w, i) => {
      if (!w.hl) return
      const base = L.lines[w.line].base
      const ext = inRunNext(i) ? L.words[i + 1].x - (w.x + w.w) : 0
      const p = easeOut((frame - (lands[i] - 3)) / (s.hl === 'block' ? 8 : 11))
      if (p <= 0) return
      if (s.hl === 'block') {
        const pad = size * 0.1
        const top = base - L.capH - size * 0.13
        const bottom = base + Math.max(size * 0.12, L.desc * 0.95)
        under.push(<div key={`b${i}`} style={{ position: 'absolute', left: w.x - pad, top, width: w.w + (ext ? ext + 2 : pad * 2), height: bottom - top, background: s.accent, transform: `scaleX(${p})`, transformOrigin: '0 50%' }} />)
      } else {
        const sw = s.swipes ?? [s.accent]
        const top = base - L.xH * 1.22
        const bottom = base + size * 0.17
        const full = w.w + ext + size * 0.12
        under.push(
          <div key={`s${i}`} style={{ position: 'absolute', left: w.x - size * 0.06, top, width: full * p, height: bottom - top, background: sw[Math.max(0, w.g) % sw.length], opacity: 0.9, mixBlendMode: 'multiply', borderRadius: `${size * 0.08}px ${size * 0.2}px ${size * 0.1}px ${size * 0.22}px`, transform: 'rotate(-1.2deg)', transformOrigin: '0 50%' }} />,
        )
      }
    })
  }
  if (s.hl === 'circle' || s.hl === 'underline') {
    const sw = Math.min(11, Math.max(4, size * 0.05))
    let k = 0
    runs.forEach((rn, ri) => {
      if (circ && rn.i0 === circ.i0 && rn.i1 === circ.i1) {
        const g = circleGeom(L, rn)
        const path = handEllipse(g.cx, g.cy, g.rx, g.ry, seed + ri)
        const p = easeInOut((frame - tBeat) / 22)
        if (p > 0) over.push(<path key={`c${ri}`} d={path.d} fill="none" stroke={s.accent} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={path.len} strokeDashoffset={path.len * (1 - p)} />)
        return
      }
      const base = L.lines[rn.line].base
      const path = squiggle(rn.x0 - size * 0.04, rn.x1 + size * 0.04, base + size * 0.2, size * 0.03, seed + ri * 7)
      const start = s.hl === 'underline' ? lands[rn.i1] + 2 : tBeat + 14 + 10 * k++
      const p = easeInOut((frame - start) / 14)
      if (p > 0) over.push(<path key={`u${ri}`} d={path.d} fill="none" stroke={s.accent} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={path.len} strokeDashoffset={path.len * (1 - p)} />)
    })
  }

  // ── words ──
  const dip = Math.min(9, Math.max(3, size * 0.045))
  const words = L.words.map((w, i) => {
    const land = lands[i]
    const line = L.lines[w.line]
    let d = -1
    for (const t of dips[i]) if (frame >= t) d = frame - t
    let p = 0
    let ty = 0
    let clip: string | undefined
    if (s.reveal === 'rise') { p = easeOut((frame - (land - 7)) / 12); ty = (1 - p) * size * 0.22 }
    else if (s.reveal === 'fade') { p = easeOut((frame - (land - 8)) / 16); ty = (1 - p) * size * 0.06 }
    else if (s.reveal === 'mask') { p = easeOut((frame - (land - 6)) / 10); ty = (1 - p) * (L.capH + size * 0.3) }
    else {
      const dur = Math.min(22, Math.max(8, w.text.length * 2.2 + 4))
      p = clamp((frame - (land - 5)) / dur)
      clip = `inset(-40% ${Math.max(-12, (1 - p) * 112 - 12)}% -50% -12%)`
    }
    if (d >= 0 && d < 9) ty += dip * Math.sin((Math.PI * d) / 9)
    let opacity = s.reveal === 'write' ? (p > 0 ? 1 : ghost) : ghost + (1 - ghost) * p
    if (!w.hl) opacity *= 1 - 0.72 * fp
    let color = w.hl ? s.hlColor : s.color
    if (s.hl === 'block' && w.hl && easeOut((frame - (lands[i] - 3)) / 8) > 0.55) color = s.blockText ?? color
    const text = (
      <span
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          whiteSpace: 'pre',
          lineHeight: `${L.lhPx}px`,
          color,
          ...fontStyle(w.font, size),
          transform: `translateY(${ty + jit[i].dy}px) rotate(${jit[i].rot}deg)`,
          clipPath: clip,
        }}
      >
        {w.text}
      </span>
    )
    if (s.reveal === 'mask') {
      const top = line.base - L.capH - size * 0.2
      return (
        <div key={i} style={{ position: 'absolute', left: w.x - size * 0.05, top, width: w.w + size * 0.1, height: line.base + size * 0.28 - top, overflow: 'hidden', opacity }}>
          <div style={{ position: 'absolute', left: size * 0.05, top: line.top - top }}>{text}</div>
        </div>
      )
    }
    return <div key={i} style={{ position: 'absolute', left: w.x, top: line.top, opacity }}>{text}</div>
  })

  return (
    <>
      {under}
      {words}
      {over.length ? (
        <svg width={1080} height={1920} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>{over}</svg>
      ) : null}
      {ball ? (
        <div style={{ position: 'absolute', left: ball.x - r, top: ball.y - 2 * r, width: 2 * r, height: 2 * r, borderRadius: '50%', background: s.ball, transform: `scale(${ball.sx}, ${ball.sy})`, transformOrigin: '50% 100%' }} />
      ) : null}
    </>
  )
}
