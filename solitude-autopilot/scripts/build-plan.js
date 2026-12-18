// Writes src/data/solitude/plan.json (in the website app): every video in one full cycle of the
// library, both languages, in posting order. The website's /solitude page reads it.
// Run after editing data/library.json:  node scripts/build-plan.js
'use strict'

const fs = require('fs')
const path = require('path')
const { postFor, LIBRARY } = require('./post-data')

const total = LIBRARY.length * 2
const items = []
for (let slot = 0; slot < total; slot++) {
  const p = postFor(slot)
  const [quote, byline = ''] = p.caption.split('\n')
  items.push({
    slot,
    lang: p.lang,
    entryId: p.entryId,
    theme: p.props.theme,
    quote: quote.replace(/^“|”$/g, ''),
    byline: byline.replace(/^— /, ''),
    music: p.props.music,
    background: p.props.background || null,
    caption: p.caption,
  })
}

const out = path.join(__dirname, '..', '..', 'src', 'data', 'solitude', 'plan.json')
fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify({ total, items }, null, 1) + '\n')
console.log(`Wrote ${items.length} videos to ${path.relative(process.cwd(), out)}`)
