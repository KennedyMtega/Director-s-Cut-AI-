// Pure timing model shared by calculateMetadata (Node) and the composition (browser).
// One post = Part A (the quote) + Part C (closing card), joined by a curtain wipe. Always ≥ 31 s.

export const FPS = 30
export const CURT = 16 // frames for a curtain to cover or reveal the frame
export const DROP = 16 // frames for the ball to fall onto the first word
export const MIN_TOTAL = 31 * FPS

export type Tok = { text: string; hl: boolean; g: number; punct: string }

/** "Polepole [ndio mwendo]." → words, with highlight groups. A final "." is dropped: the ball becomes the full stop. */
export function tokenize(src: string): { toks: Tok[]; period: boolean } {
  const toks: Tok[] = []
  let inGroup = false
  let group = -1
  for (const raw of src.trim().split(/\s+/)) {
    let w = raw
    if (w.startsWith('[')) { inGroup = true; group++; w = w.slice(1) }
    const hl = inGroup
    const close = w.indexOf(']')
    if (close >= 0) { w = w.slice(0, close) + w.slice(close + 1); inGroup = false }
    if (!w) continue
    const punct = (w.match(/[.,;:!?…—–”’»)]+$/) || [''])[0]
    toks.push({ text: w, hl, g: hl ? group : -1, punct })
  }
  if (!toks.some((t) => t.hl) && toks.length) {
    // Never ship a post without an accent: highlight the longest word.
    let best = 0
    toks.forEach((t, i) => { if (letters(t.text) > letters(toks[best].text)) best = i })
    toks[best] = { ...toks[best], hl: true, g: 0 }
  }
  let period = true
  const last = toks[toks.length - 1]
  if (last) {
    if (/[?!…]$/.test(last.text)) period = false
    else if (/\.$/.test(last.text) && !/\.\.$/.test(last.text)) {
      const text = last.text.slice(0, -1)
      toks[toks.length - 1] = { ...last, text, punct: last.punct.slice(0, -1) }
    }
  }
  return { toks, period }
}

export const letters = (s: string) => s.replace(/[^A-Za-z0-9À-ɏḀ-ỿ]/g, '').length
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Landing frame for every word. Slow, readable pace with breaths after punctuation. */
export function landings(toks: Tok[], t0: number, pace = 1): number[] {
  const out: number[] = []
  let t = t0
  toks.forEach((tk, i) => {
    if (i > 0) {
      let hop = Math.round(clamp(11 + 0.95 * letters(tk.text), 14, 26) * pace)
      const prev = toks[i - 1].punct
      if (/[.!?…]/.test(prev)) hop += 12
      else if (/[,;:—–]/.test(prev)) hop += 7
      t += hop
    }
    out.push(t)
  })
  return out
}

export type Card = { toks: Tok[]; period: boolean; lands: number[]; tPeriod: number; tHandle: number; len: number }
/** A second reading during the hold: the ball leaves the full stop, re-bounces on the highlighted words, returns. */
export type Reprise = { start: number; idx: number[]; lands: number[]; back: number }
export type Plan = {
  toks: Tok[]
  period: boolean
  lands: number[]
  tPeriod: number // ball settles as the full stop
  tBeat: number // delayed accents (circles, underlines, arrows)
  tCredit: number
  tSecondary: number
  focus: [number, number][] // moments where only the highlighted words stay lit
  reprises: Reprise[]
  A: number // length of the quote part; its last CURT frames are covered by the curtain
  card: Card
  total: number
}

export function buildPlan(p: { text: string; cta: string; secondary?: string }): Plan {
  const { toks, period } = tokenize(p.text)
  const t0 = CURT + DROP + 2
  const lands = landings(toks, t0)
  const last = lands[lands.length - 1] ?? t0
  const tPeriod = period ? last + 16 : last
  const tBeat = tPeriod + 8
  const tCredit = tPeriod + 20
  const tSecondary = tCredit + (p.secondary ? 16 : 0)
  const readyAt = tSecondary + 24
  let holdEnd = readyAt + Math.max(105, Math.round(toks.length * 7))

  const c = tokenize(p.cta)
  const cLands = landings(c.toks, CURT + DROP + 2, 0.9)
  const cLast = cLands[cLands.length - 1] ?? 0
  const cPeriod = c.period ? cLast + 14 : cLast
  const tHandle = cPeriod + 8
  const card: Card = { toks: c.toks, period: c.period, lands: cLands, tPeriod: cPeriod, tHandle, len: Math.max(165, tHandle + 90 + CURT) }

  let A = holdEnd + CURT
  if (A + card.len < MIN_TOTAL) {
    const extra = MIN_TOTAL - (A + card.len)
    holdEnd += extra
    A += extra
  }
  const avail = holdEnd - readyAt
  const focus: [number, number][] = []
  if (avail >= 200) {
    const fs = readyAt + Math.min(90, Math.round(avail * 0.3))
    focus.push([fs, fs + 100])
  }
  if (avail >= 460) focus.push([holdEnd - 170, holdEnd - 70])
  const hlIdx = toks.map((t, i) => (t.hl ? i : -1)).filter((i) => i >= 0).slice(0, 4)
  const reprises: Reprise[] = focus.map(([a]) => {
    const start = a + 12
    const rl = hlIdx.map((_, k) => start + 18 + k * 17)
    return { start, idx: hlIdx, lands: rl, back: (rl[rl.length - 1] ?? start) + 18 }
  })
  return { toks, period, lands, tPeriod, tBeat, tCredit, tSecondary, focus, reprises, A, card, total: A + card.len }
}
