import type { Pedigree } from '@pedigree/iagarb'
import type { Signer } from '@pedigree/iagarb/tree'

let template: Promise<ArrayBuffer> | null = null

export type PdfFormat = 'IAGARB' | 'Horizontal tree'

async function iagarbPdf(pedigree: Pedigree) {
  template ??= fetch('/iagarb-template.pdf')
    .then((r) => {
      if (!r.ok) throw new Error('Template missing')
      return r.arrayBuffer()
    })
    .catch(() => {
      template = null
      throw new Error('Could not load the IAGARB form. Try again.')
    })
  const [{ renderPedigreePdf }, form] = await Promise.all([
    import('@pedigree/iagarb/pdf'),
    template,
  ])
  return renderPedigreePdf(pedigree, form)
}

export async function downloadPedigreePdf(pedigree: Pedigree, format: PdfFormat, signer: Signer) {
  const bytes =
    format === 'IAGARB'
      ? await iagarbPdf(pedigree)
      : await (await import('./treePdf')).treePdf(pedigree, signer)
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${pedigree.rabbit.name || 'pedigree'} – ${format}.pdf`.replace(/[\\/:*?"<>|]/g, '')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
