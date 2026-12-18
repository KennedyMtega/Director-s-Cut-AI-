// Brand type system, embedded as base64 @font-face CSS (see scripts/build-fonts.js).
// Anton (posters) · Playfair Display (serif, roman + bold italic) · Inter (labels) · Caveat (handwriting)
import { useEffect, useState } from 'react'
import { continueRender, delayRender } from 'remotion'
import { FONT_CSS } from './font-data'

// Probe text touches every subset we embed (latin, latin-ext, vietnamese) so all files are decoded up front.
const PROBE = 'AaĀāŞşẸẹṣḥ'
const FACES = [
  '400 40px "Anton"',
  '500 40px "Playfair Display"', '700 40px "Playfair Display"', '800 40px "Playfair Display"',
  'italic 500 40px "Playfair Display"', 'italic 700 40px "Playfair Display"', 'italic 800 40px "Playfair Display"',
  '400 40px "Inter"', '500 40px "Inter"', '600 40px "Inter"', '800 40px "Inter"',
  '500 40px "Caveat"', '700 40px "Caveat"',
]

let loaded = false

function inject() {
  if (document.getElementById('brand-fonts')) return
  const style = document.createElement('style')
  style.id = 'brand-fonts'
  style.textContent = FONT_CSS
  document.head.appendChild(style)
}

/** Blocks rendering until every brand face is decoded, so text measurement and frames are exact. */
export function useFontsReady(): boolean {
  const [handle] = useState(() => (loaded ? null : delayRender('Loading brand fonts')))
  const [ready, setReady] = useState(loaded)

  useEffect(() => {
    if (loaded) { setReady(true); return }
    inject()
    let done = false
    const finish = () => { if (!done) { done = true; loaded = true; setReady(true) } }
    Promise.all(FACES.map((f) => document.fonts.load(f, PROBE))).then(() => document.fonts.ready).then(finish, finish)
    const t = setTimeout(finish, 8000)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    if (ready && handle !== null) continueRender(handle)
  }, [ready, handle])

  return ready
}
