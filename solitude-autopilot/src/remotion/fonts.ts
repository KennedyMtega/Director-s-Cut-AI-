import { useEffect, useState } from 'react'
import { continueRender, delayRender } from 'remotion'
import { BEBAS, INTER_SEMIBOLD, PLAYFAIR_ITALIC, PLAYFAIR_SEMIBOLD_ITALIC } from './font-data'

export const FONT_HOOK = "'Bebas Neue', Impact, sans-serif"
export const FONT_BODY = "'Playfair Display', Georgia, serif"
export const FONT_UI = "'Inter', Arial, sans-serif"

const face = (family: string, data: string, weight: number, style = 'normal') =>
  `@font-face{font-family:'${family}';src:url(data:font/woff2;base64,${data}) format('woff2');font-weight:${weight};font-style:${style};font-display:block;}`

const CSS = [
  face('Bebas Neue', BEBAS, 400),
  face('Playfair Display', PLAYFAIR_ITALIC, 400, 'italic'),
  face('Playfair Display', PLAYFAIR_SEMIBOLD_ITALIC, 600, 'italic'),
  face('Inter', INTER_SEMIBOLD, 600),
].join('')

const PROBES = ['118px "Bebas Neue"', 'italic 400 46px "Playfair Display"', 'italic 600 46px "Playfair Display"', '600 30px "Inter"']

export function injectBrandFonts() {
  if (typeof document === 'undefined' || document.getElementById('brand-fonts')) return
  const el = document.createElement('style')
  el.id = 'brand-fonts'
  el.textContent = CSS
  document.head.appendChild(el)
}

export function useBrandFonts() {
  const [handle] = useState(() => delayRender('Loading brand fonts'))
  useEffect(() => {
    injectBrandFonts()
    let done = false
    const finish = () => {
      if (done) return
      done = true
      continueRender(handle)
    }
    Promise.all(PROBES.map((p) => document.fonts.load(p))).then(finish, finish)
    const t = setTimeout(finish, 5000)
    return () => clearTimeout(t)
  }, [handle])
}
