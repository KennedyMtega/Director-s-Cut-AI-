// Text layout engine: measures real glyphs with canvas, fits the largest size into a box,
// balances the rag, and returns absolute positions for every word (so the ball can land on each one).
import type { Tok } from './timeline'

export type FontSpec = { family: string; weight: number; italic?: boolean; ls?: number /* em */ }
export type Box = { x: number; y: number; w: number; h: number }
export type Align = 'left' | 'right' | 'center'
export type TextSpec = {
  font: FontSpec
  hlFont?: FontSpec
  upper?: boolean
  lh: number // line height, × size
  gap: number // word gap, × size
  min: number
  max: number
  align: Align
  valign?: 'top' | 'center' | 'bottom'
  perLine?: number
  balance?: boolean
}
export type LWord = { text: string; hl: boolean; g: number; x: number; w: number; asc: number; line: number; font: FontSpec }
export type LLine = { top: number; base: number; x: number; w: number; idx: number[] }
export type Layout = {
  size: number; lhPx: number; capH: number; xH: number; desc: number
  lines: LLine[]; words: LWord[]
  top: number; bottom: number; left: number; right: number
}

let ctx: CanvasRenderingContext2D | null = null
const c2d = () => (ctx ??= document.createElement('canvas').getContext('2d') as CanvasRenderingContext2D)

export const fontStyle = (f: FontSpec, size: number) => ({
  fontFamily: `"${f.family}"`,
  fontWeight: f.weight,
  fontStyle: f.italic ? 'italic' : 'normal',
  fontSize: size,
  letterSpacing: (f.ls ?? 0) * size,
})

export function measure(text: string, f: FontSpec, size: number) {
  const c = c2d()
  c.font = `${f.italic ? 'italic ' : ''}${f.weight} ${size}px "${f.family}"`
  ;(c as unknown as { letterSpacing: string }).letterSpacing = `${(f.ls ?? 0) * size}px`
  const m = c.measureText(text)
  return { w: m.width, asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent, fa: m.fontBoundingBoxAscent, fd: m.fontBoundingBoxDescent }
}

function wrap(toks: Tok[], spec: TextSpec, size: number, width: number) {
  const ws = toks.map((t) => {
    const font = t.hl && spec.hlFont ? spec.hlFont : spec.font
    const text = spec.upper ? t.text.toUpperCase() : t.text
    const m = measure(text, font, size)
    return { text, font, w: m.w, asc: m.asc }
  })
  const gap = spec.gap * size
  const lines: number[][] = []
  let cur: number[] = []
  let cw = 0
  ws.forEach((w, i) => {
    const next = cur.length ? cw + gap + w.w : w.w
    if (cur.length && (next > width || (spec.perLine !== undefined && cur.length >= spec.perLine))) {
      lines.push(cur)
      cur = [i]
      cw = w.w
    } else {
      cur.push(i)
      cw = next
    }
  })
  if (cur.length) lines.push(cur)
  const widths = lines.map((l) => l.reduce((s, i, k) => s + ws[i].w + (k ? gap : 0), 0))
  return { ws, lines, widths }
}

export function layoutText(toks: Tok[], spec: TextSpec, box: Box): Layout {
  const fits = (size: number, width: number) => {
    const r = wrap(toks, spec, size, width)
    return r.widths.every((w) => w <= width + 0.5) && r.lines.length * spec.lh * size <= box.h
  }
  let lo = spec.min
  let hi = spec.max
  let size = spec.min
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (fits(mid, box.w)) { size = mid; lo = mid + 1 } else hi = mid - 1
  }
  let width = box.w
  let r = wrap(toks, spec, size, width)
  if (spec.balance && r.lines.length > 1) {
    // Narrowest width that keeps the same line count → even lines, no orphans.
    const L = r.lines.length
    let a = box.w * 0.5
    let b = box.w
    for (let k = 0; k < 14; k++) {
      const m = (a + b) / 2
      const t = wrap(toks, spec, size, m)
      if (t.lines.length === L && t.widths.every((w) => w <= m + 0.5)) b = m
      else a = m
    }
    width = b
    r = wrap(toks, spec, size, width)
  }

  const lhPx = spec.lh * size
  const ref = measure('Hxg', spec.font, size)
  const capH = measure('H', spec.font, size).asc
  const xH = measure('x', spec.font, size).asc
  const gap = spec.gap * size
  const H = r.lines.length * lhPx
  const top = box.y + (spec.valign === 'bottom' ? box.h - H : spec.valign === 'top' ? 0 : (box.h - H) / 2)
  const words: LWord[] = []
  let left = Infinity
  let right = -Infinity
  const lines: LLine[] = r.lines.map((idx, k) => {
    const lt = top + k * lhPx
    const base = lt + (lhPx - (ref.fa + ref.fd)) / 2 + ref.fa
    const lw = r.widths[k]
    const x0 = spec.align === 'left' ? box.x : spec.align === 'right' ? box.x + box.w - lw : box.x + (box.w - lw) / 2
    let x = x0
    idx.forEach((i) => {
      const w = r.ws[i]
      words[i] = { text: w.text, hl: toks[i].hl, g: toks[i].g, x, w: w.w, asc: w.asc, line: k, font: w.font }
      x += w.w + gap
    })
    left = Math.min(left, x0)
    right = Math.max(right, x0 + lw)
    return { top: lt, base, x: x0, w: lw, idx }
  })
  return { size, lhPx, capH, xH, desc: ref.desc, lines, words, top, bottom: top + H, left, right }
}
