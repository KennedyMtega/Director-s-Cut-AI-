// Visual building blocks. Everything is flat colour + paper texture — no glows, no soft shadows.
import React from 'react'
import { CURT } from './timeline'
import { clamp, easeInOut, easeOut, rng } from './KineticText'
import type { Align, FontSpec } from './measure'
import { fontStyle } from './measure'

const W = 1080
const H = 1920
const abs: React.CSSProperties = { position: 'absolute', left: 0, top: 0 }

/** Paper or film texture: noise mapped to alpha, so it reads as fibre/grain instead of a grey veil. */
export const Grain: React.FC<{ amount: number; light?: boolean; seed?: number; freq?: number }> = ({ amount, light, seed = 3, freq = 0.85 }) => {
  const c = light ? 1 : 0
  const id = `grain${seed}${light ? 'l' : 'd'}`
  return (
    <svg width={W} height={H} style={{ ...abs, opacity: amount }}>
      <filter id={id} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency={freq} numOctaves={2} seed={seed} stitchTiles="stitch" />
        <feColorMatrix type="matrix" values={`0 0 0 0 ${c}  0 0 0 0 ${c}  0 0 0 0 ${c}  1.7 0 0 0 -0.6`} />
      </filter>
      <rect width={W} height={H} filter={`url(#${id})`} />
    </svg>
  )
}

export const Specks: React.FC<{ color: string; seed?: number; count?: number }> = ({ color, seed = 11, count = 46 }) => {
  const r = rng(seed)
  return (
    <svg width={W} height={H} style={abs}>
      {Array.from({ length: count }, (_, i) => (
        <circle key={i} cx={r() * W} cy={r() * H} r={0.6 + r() * 1.6} fill={color} opacity={0.12 + r() * 0.25} />
      ))}
    </svg>
  )
}

export const Paper: React.FC<{ color: string; ink: string; grain?: number; seed?: number }> = ({ color, ink, grain = 0.22, seed = 5 }) => (
  <>
    <div style={{ ...abs, width: W, height: H, background: color }} />
    <Grain amount={grain} seed={seed} />
    <Specks color={ink} seed={seed + 3} />
  </>
)

/** Two-tone curtain wipe with a curved leading edge. kind 'cover' enters from the left, 'reveal' exits to the right. */
export const Curtain: React.FC<{ t: number; kind: 'cover' | 'reveal'; main: string; accent: string }> = ({ t, kind, main, accent }) => {
  const bulge = 170
  const edge = (e: number, side: 'left' | 'right') => {
    const pts: string[] = []
    for (let i = 0; i <= 24; i++) {
      const y = (H * i) / 24
      pts.push(`${(e + bulge * Math.sin((Math.PI * i) / 24)).toFixed(1)} ${y.toFixed(1)}`)
    }
    const x0 = side === 'left' ? -20 : W + 20
    return `M${x0} -10 L${pts.join(' L')} L${x0} ${H + 10} Z`
  }
  const span = (p: number) => -bulge - 10 + (W + bulge + 30) * easeInOut(p)
  const lead = clamp(t / (CURT - 5))
  const lag = clamp((t - 4) / (CURT - 5))
  if (kind === 'cover') {
    return (
      <svg width={W} height={H} style={abs}>
        <path d={edge(span(lead), 'left')} fill={accent} />
        <path d={edge(span(lag), 'left')} fill={main} />
      </svg>
    )
  }
  return (
    <svg width={W} height={H} style={abs}>
      <path d={edge(span(lag), 'right')} fill={accent} />
      <path d={edge(span(lead), 'right')} fill={main} />
    </svg>
  )
}

/** Ink-wash mountain ridge: sharp crest, fading downward into the paper. */
export const Ridge: React.FC<{ seed: number; y: number; amp: number; color: string; opacity: number; fade?: number; drift?: number }> = ({ seed, y, amp, color, opacity, fade = 420, drift = 0 }) => {
  const r = rng(seed)
  const ph = [r() * 6, r() * 6, r() * 6, r() * 6]
  const fr = [1 / (420 + r() * 120), 1 / (120 + r() * 40), 1 / (38 + r() * 12), 1 / (170 + r() * 60)]
  const pts: string[] = []
  for (let x = -60; x <= W + 60; x += 10) {
    const X = x + drift
    const ridge = 1 - Math.abs(Math.sin(X * fr[3] + ph[3]))
    const h = 0.3 * Math.sin(X * fr[0] + ph[0]) + 0.16 * Math.sin(X * fr[1] + ph[1]) + 0.045 * Math.sin(X * fr[2] + ph[2]) + 0.62 * ridge * ridge
    pts.push(`${x} ${(y - amp * h).toFixed(1)}`)
  }
  const id = `ridge${seed}`
  return (
    <svg width={W} height={H} style={abs}>
      <defs>
        <linearGradient id={id} x1="0" y1={y - amp} x2="0" y2={y + fade} gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={color} stopOpacity={opacity} />
          <stop offset="0.55" stopColor={color} stopOpacity={opacity * 0.55} />
          <stop offset="1" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`M-60 ${H} L${pts.join(' L')} L${W + 60} ${H} Z`} fill={`url(#${id})`} />
    </svg>
  )
}

/** Flat acacia silhouette (umbrella canopy), anchored at its trunk base. */
export const Acacia: React.FC<{ x: number; y: number; s: number; color: string; flip?: boolean }> = ({ x, y, s, color, flip }) => (
  <svg width={W} height={H} style={abs}>
    <g transform={`translate(${x} ${y}) scale(${flip ? -s : s} ${s})`} fill={color} stroke={color} strokeLinecap="round">
      <path d="M-9 0 C-6 -70 -12 -130 -4 -190 L6 -190 C10 -130 8 -70 11 0 Z" stroke="none" />
      <path d="M0 -180 C-30 -230 -90 -270 -150 -300" fill="none" strokeWidth={9} />
      <path d="M2 -185 C10 -240 -10 -290 -30 -330" fill="none" strokeWidth={8} />
      <path d="M3 -180 C40 -235 110 -270 165 -300" fill="none" strokeWidth={9} />
      <path d="M4 -200 C40 -250 70 -290 70 -322" fill="none" strokeWidth={6} />
      <ellipse cx={-10} cy={-318} rx={250} ry={34} stroke="none" />
      <ellipse cx={-130} cy={-305} rx={120} ry={30} stroke="none" />
      <ellipse cx={135} cy={-308} rx={140} ry={32} stroke="none" />
      <ellipse cx={-40} cy={-345} rx={150} ry={26} stroke="none" />
      <ellipse cx={70} cy={-340} rx={120} ry={24} stroke="none" />
      <ellipse cx={-235} cy={-298} rx={50} ry={16} stroke="none" />
      <ellipse cx={240} cy={-302} rx={55} ry={17} stroke="none" />
    </g>
  </svg>
)

export const Birds: React.FC<{ frame: number; color: string; seed?: number; count?: number; y?: number }> = ({ frame, color, seed = 2, count = 4, y = 560 }) => {
  const r = rng(seed)
  return (
    <svg width={W} height={H} style={abs}>
      {Array.from({ length: count }, (_, i) => {
        const x0 = r() * 700 - 120
        const y0 = y + (r() - 0.5) * 220
        const sp = 0.9 + r() * 0.8
        const sc = 0.7 + r() * 0.7
        const ph = r() * 6
        const x = x0 + frame * sp
        const yy = y0 + Math.sin(frame / 40 + ph) * 12
        const flap = Math.sin(frame / 4 + ph * 3) * 7
        return <path key={i} d={`M${x - 14 * sc} ${yy} Q${x - 7 * sc} ${yy - 8 * sc + flap} ${x} ${yy} Q${x + 7 * sc} ${yy - 8 * sc + flap} ${x + 14 * sc} ${yy}`} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" />
      })}
    </svg>
  )
}

export const Stars: React.FC<{ frame: number; color: string; seed?: number }> = ({ frame, color, seed = 9 }) => {
  const r = rng(seed)
  return (
    <svg width={W} height={H} style={abs}>
      {Array.from({ length: 60 }, (_, i) => {
        const x = r() * W
        const y = r() * 820
        const ph = r() * 6
        return <circle key={i} cx={x} cy={y} r={0.8 + r() * 1.6} fill={color} opacity={0.35 + 0.35 * Math.sin(frame / 18 + ph)} />
      })}
    </svg>
  )
}

/** Vertical grid lines that draw in from the top. */
export const GridLines: React.FC<{ frame: number; color: string; from?: number }> = ({ frame, color, from = 6 }) => (
  <svg width={W} height={H} style={abs}>
    {Array.from({ length: 9 }, (_, i) => {
      const x = 90 + i * 112.5
      const p = easeOut((frame - from - i * 2) / 26)
      return <line key={i} x1={x} y1={0} x2={x} y2={H * p} stroke={color} strokeWidth={1.5} />
    })}
  </svg>
)

export const Rule: React.FC<{ x: number; y: number; w: number; color: string; frame: number; at: number; thick?: number; alignRight?: boolean }> = ({ x, y, w, color, frame, at, thick = 2, alignRight }) => (
  <div style={{ position: 'absolute', left: x, top: y, width: w, height: thick, background: color, transform: `scaleX(${easeOut((frame - at) / 24)})`, transformOrigin: alignRight ? '100% 50%' : '0 50%' }} />
)

/** Small toggle switch that flips on — an editorial micro-detail. */
export const Toggle: React.FC<{ x: number; y: number; frame: number; at: number; ink: string; paper: string }> = ({ x, y, frame, at, ink, paper }) => {
  const p = easeInOut((frame - at) / 10)
  return (
    <div style={{ position: 'absolute', left: x, top: y, width: 78, height: 42, borderRadius: 21, border: `3px solid ${ink}`, background: p > 0.5 ? ink : 'transparent', boxSizing: 'border-box' }}>
      <div style={{ position: 'absolute', top: 5, left: 5 + p * 36, width: 26, height: 26, borderRadius: 13, background: p > 0.5 ? paper : ink }} />
    </div>
  )
}

/** Text that fades/rises in at frame `at`. */
export const Txt: React.FC<{
  x: number; y: number; f: FontSpec; size: number; color: string; frame: number; at: number
  align?: Align; upper?: boolean; maxW?: number; lh?: number; opacity?: number; children: React.ReactNode
}> = ({ x, y, f, size, color, frame, at, align = 'left', upper, maxW, lh = 1.3, opacity = 1, children }) => {
  const p = easeOut((frame - at) / 16)
  const style: React.CSSProperties = {
    position: 'absolute', top: y, ...fontStyle(f, size), color, lineHeight: lh, opacity: p * opacity,
    transform: `translateY(${(1 - p) * 14}px)`, whiteSpace: maxW ? 'normal' : 'pre', textTransform: upper ? 'uppercase' : undefined, textAlign: align,
  }
  if (align === 'right') { style.right = W - x; if (maxW) style.width = maxW }
  else if (align === 'center') { style.left = x - (maxW ?? 1000) / 2; style.width = maxW ?? 1000 }
  else { style.left = x; if (maxW) style.width = maxW }
  return <div style={style}>{children}</div>
}

/** Rotated label with a hairline and a dot (reads bottom → top). */
export const VLabel: React.FC<{ x: number; y: number; text: string; color: string; frame: number; at: number }> = ({ x, y, text, color, frame, at }) => {
  const p = easeOut((frame - at) / 20)
  return (
    <div style={{ position: 'absolute', left: x, top: y, transform: 'rotate(-90deg)', transformOrigin: '0 0', display: 'flex', alignItems: 'center', gap: 18, opacity: p }}>
      <div style={{ width: 10, height: 10, borderRadius: 5, background: color }} />
      <div style={{ width: 90 * p, height: 2, background: color }} />
      <div style={{ ...fontStyle({ family: 'Inter', weight: 600, ls: 0.42 }, 22), color, whiteSpace: 'pre', textTransform: 'uppercase' }}>{text}</div>
    </div>
  )
}

/** Line icons for the closing card, drawn on with a pen stroke. */
export const Icon: React.FC<{ kind: 'save' | 'send' | 'follow'; x: number; y: number; size: number; color: string; frame: number; at: number }> = ({ kind, x, y, size, color, frame, at }) => {
  const p = easeInOut((frame - at) / 18)
  const d = kind === 'save'
    ? 'M14 6 L34 6 Q38 6 38 10 L38 42 L24 32 L10 42 L10 10 Q10 6 14 6 Z'
    : kind === 'send'
      ? 'M6 22 L42 6 L30 42 L22 27 Z M22 27 L42 6'
      : 'M24 22 A8 8 0 1 0 24 6 A8 8 0 1 0 24 22 Z M8 42 Q8 28 24 28 Q32 28 36 33 M38 34 L38 46 M32 40 L44 40'
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" style={{ position: 'absolute', left: x, top: y, overflow: 'visible' }}>
      <path d={d} fill="none" stroke={color} strokeWidth={3.4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
    </svg>
  )
}
