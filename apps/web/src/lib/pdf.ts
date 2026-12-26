import type { Pedigree } from '@pedigree/iagarb'

let template: Promise<ArrayBuffer> | null = null

export async function downloadPedigreePdf(pedigree: Pedigree) {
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
  const bytes = await renderPedigreePdf(pedigree, form)
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/pdf' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${pedigree.rabbit.name || 'pedigree'} – IAGARB.pdf`.replace(/[\\/:*?"<>|]/g, '')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
