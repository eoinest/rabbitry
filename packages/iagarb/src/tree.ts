import fontkit from '@pdf-lib/fontkit'
import { PDFDocument, breakTextIntoLines, grayscale, rgb, type PDFFont } from 'pdf-lib'
import { ANCESTOR_SLOTS, type Pedigree, type PedigreeRabbit } from './types'

const margin = 22
const columnGap = 12
const buck = { border: rgb(0.46, 0.83, 0.86), fill: rgb(0.88, 0.97, 0.98) }
const doe = { border: rgb(1, 0.66, 0.81), fill: rgb(1, 0.92, 0.96) }
const neutral = { border: rgb(0.84, 0.86, 0.88), fill: rgb(0.96, 0.97, 0.98) }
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

export type Signer = { name: string; address: string; phone: string }

export async function renderTreePdf(
  { rabbit, ancestors }: Pedigree,
  fonts: { regular: string; semibold: string },
  signer?: Signer,
) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([792, 612])
  doc.registerFontkit(fontkit)
  const options = { subset: true, features: { tnum: true, cv11: true } }
  const regular = await doc.embedFont(fonts.regular, options)
  const semibold = await doc.embedFont(fonts.semibold, options)
  const width = (page.getWidth() - 2 * margin - 3 * columnGap) / 4
  const header = 56
  const row = (page.getHeight() - 2 * margin - header) / 8
  const height = row - 5

  function text(
    value: string,
    x: number,
    y: number,
    max: number,
    font: PDFFont,
    size: number,
    centered = false,
  ) {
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
    const fontSize = Math.max(6.5, fitted)
    if (centered) x += (max - font.widthOfTextAtSize(line, fontSize)) / 2
    page.drawText(line, { x, y, font, size: fontSize, color: ink })
  }

  function box(r: PedigreeRabbit, key: string) {
    // Start at the middle of the tree. Each step halves the distance to the next parent.
    let center = margin + 4 * row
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
      borderColor: colors.border,
      borderWidth: 0.6,
    })
    const relationWidth = semibold.widthOfTextAtSize(relation, 7)
    const headerY = y + height - 12
    page.drawText(relation, {
      x: x + width - 8 - relationWidth,
      y: headerY,
      font: semibold,
      size: 7,
      color: muted,
    })
    text(r.name, x + 8, headerY, width - relationWidth - 22, semibold, 10.5)

    function field(label: string, value: string, line: number, second = false) {
      const left = x + (second ? 99 : 8)
      const baseline = y + 34.5 - line * 9.5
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

  const top = page.getHeight() - margin
  const middle = margin + width + columnGap
  const span = 2 * width + columnGap
  page.drawText('Tattoo #', { x: margin, y: top - 8, font: semibold, size: 9, color: muted })
  text(rabbit.tattoo, margin, top - 31, width, semibold, 20)
  function blankField(label: string, y: number) {
    page.drawText(label, { x: middle, y, font: regular, size: 9, color: muted })
    page.drawLine({
      start: { x: middle + 84, y: y - 1 },
      end: { x: middle + span, y: y - 1 },
      color: rule,
      thickness: 0.8,
    })
  }

  if (rabbit.breeder.trim()) text(rabbit.breeder, middle, top - 10, span, semibold, 13, true)
  else blankField('Breeder name', top - 10)
  const title = rabbit.breed.trim() ? `${rabbit.breed.trim()} Pedigree` : 'Pedigree'
  text(title, middle, top - 32, span, semibold, 20, true)
  const breederAddress = rabbit.address.trim().replace(/\s*\n\s*/g, ', ')
  if (breederAddress)
    text(breederAddress, margin, top - 47, page.getWidth() - 2 * margin, regular, 10, true)
  else blankField('Breeder address', top - 47)

  const certification =
    'I hereby certify that this pedigree is correct to the best of my knowledge and belief.'
  const lines = breakTextIntoLines(certification, [' '], width, (word) =>
    regular.widthOfTextAtSize(word, 10),
  )
  const certificationY = margin + 173
  lines.forEach((line, i) => text(line, margin, certificationY - i * 14, width, regular, 10))
  text('Signed:', margin, certificationY - lines.length * 14, width, semibold, 10)

  if (signer) {
    const contactY = margin + 60
    text(signer.name, margin, contactY, span, semibold, 11)
    const address = breakTextIntoLines(signer.address.trim(), [' '], span, (word) =>
      regular.widthOfTextAtSize(word, 10),
    )
    // Keep the phone inside the print margin even for a long mailing address.
    if (address.length > 3) address[2] = address.slice(2).join(' ')
    const contactLines = [...address.slice(0, 3), signer.phone]
    contactLines.forEach((line, i) => text(line, margin, contactY - 14 - i * 13, span, regular, 10))
  }
  box(rabbit, '')
  ANCESTOR_SLOTS.forEach(({ key }, i) => box(ancestors[i]!, key))
  doc.setTitle(`Horizontal pedigree – ${rabbit.name}`)
  return doc.save()
}
