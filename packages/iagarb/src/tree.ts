import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, grayscale, rgb, type PDFFont } from 'pdf-lib'
import { ANCESTOR_SLOTS, type Pedigree, type PedigreeRabbit } from './types'

const margin = 22
const columnGap = 12
const buck = { band: rgb(0.46, 0.83, 0.86), fill: rgb(0.88, 0.97, 0.98) }
const doe = { band: rgb(1, 0.66, 0.81), fill: rgb(1, 0.92, 0.96) }
const neutral = { band: rgb(0.84, 0.86, 0.88), fill: rgb(0.96, 0.97, 0.98) }
const ink = grayscale(0.09)
const muted = grayscale(0.35)
const rule = grayscale(0.78)

// SVG paths run down from the top left. Text positions use PDF baselines.
function roundedRect(w: number, h: number, r: number) {
  return `M ${r} 0 H ${w - r} Q ${w} 0 ${w} ${r}
    V ${h - r} Q ${w} ${h} ${w - r} ${h}
    H ${r} Q 0 ${h} 0 ${h - r}
    V ${r} Q 0 0 ${r} 0 Z`
}

export async function renderTreePdf(
  { rabbit, ancestors }: Pedigree,
  fonts: { regular: string; semibold: string },
) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([792, 612])
  doc.registerFontkit(fontkit)
  const options = { subset: true, features: { tnum: true, cv11: true } }
  const regular = await doc.embedFont(fonts.regular, options)
  const semibold = await doc.embedFont(fonts.semibold, options)
  const width = (page.getWidth() - 2 * margin - 3 * columnGap) / 4
  const row = (page.getHeight() - 2 * margin) / 8
  const height = row - 6

  function text(value: string, x: number, y: number, max: number, font: PDFFont, size: number) {
    let line = value.trim().replace(/\s+/g, ' ')
    if (!line) return
    const fitted = Math.min(size, max / font.widthOfTextAtSize(line, 1))
    if (fitted < 6.5) {
      let prefix = ''
      for (const char of line) {
        if (font.widthOfTextAtSize(prefix + char + '…', 6.5) > max) break
        prefix += char
      }
      line = prefix + '…'
    }
    page.drawText(line, { x, y, font, size: Math.max(6.5, fitted), color: ink })
  }

  function box(r: PedigreeRabbit, key: string) {
    // Start at the middle of the page. Each step halves the distance to the next parent.
    let center = page.getHeight() / 2
    for (const [level, side] of [...key].entries()) {
      center += ((side === 'S' ? 1 : -1) * (2 * row)) / 2 ** level
    }
    const x = margin + key.length * (width + columnGap)
    const y = center - height / 2
    const sire = key.endsWith('S')
    const gender = key ? (sire ? 'Buck' : 'Doe') : rabbit.gender
    const colors = gender === 'Buck' ? buck : gender === 'Doe' ? doe : neutral
    const relation = key
      ? (sire ? ['Sire', 'Grandsire', 'Great-grandsire'] : ['Dam', 'Granddam', 'Great-granddam'])[
          key.length - 1
        ]!
      : gender || 'Rabbit'

    if (key.length < 3) {
      const right = x + width
      const mid = right + columnGap / 2
      const dy = (2 * row) / 2 ** key.length
      const line = (x1: number, y1: number, x2: number, y2: number) =>
        page.drawLine({
          start: { x: x1, y: y1 },
          end: { x: x2, y: y2 },
          color: rule,
          thickness: 0.8,
        })
      line(right, center, mid, center)
      line(mid, center - dy, mid, center + dy)
      for (const end of [center - dy, center + dy]) line(mid, end, right + columnGap, end)
    }

    page.drawSvgPath(roundedRect(width, height, 7), {
      x,
      y: y + height,
      color: colors.fill,
      borderColor: colors.band,
      borderWidth: 0.6,
    })
    const badge = semibold.widthOfTextAtSize(relation, 7) + 11
    const badgeX = x + width - badge - 6
    page.drawSvgPath(roundedRect(badge, 13, 6.5), {
      x: badgeX,
      y: y + height - 4,
      color: colors.band,
    })
    page.drawText(relation, {
      x: badgeX + 5.5,
      y: y + height - 13,
      font: semibold,
      size: 7,
      color: ink,
    })
    text(r.name, x + 8, y + height - 14, width - badge - 19, semibold, 10.5)

    function field(label: string, value: string, line: number, second = false) {
      const left = x + (second ? 99 : 8)
      const baseline = y + 36.5 - line * 10.2
      page.drawText(label, { x: left, y: baseline, font: regular, size: 7, color: muted })
      text(value, left + (second ? 27 : 23), baseline, second ? width - 133 : 63, regular, 7.6)
    }
    field('Breed', r.breed, 0)
    field('Color', r.color, 1)
    field('Ear #', r.tattoo, 2)
    field('Legs', '', 3)
    field('Weight', r.weight ? r.weight + ' g' : '', 0, true)
    field('DOB', r.dob, 1, true)
    field('Reg #', r.registration, 2, true)
    field('GC #', '', 3, true)
  }

  page.drawText('Rabbit pedigree', {
    x: margin,
    y: page.getHeight() - margin - 26,
    font: semibold,
    size: 24,
    color: ink,
  })
  box(rabbit, '')
  ANCESTOR_SLOTS.forEach(({ key }, i) => box(ancestors[i]!, key))
  doc.setTitle(`Horizontal pedigree – ${rabbit.name}`)
  return doc.save()
}
