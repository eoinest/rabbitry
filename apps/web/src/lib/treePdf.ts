import regular from '@fontsource/inter/files/inter-latin-400-normal.woff?inline'
import semibold from '@fontsource/inter/files/inter-latin-600-normal.woff?inline'
import type { Pedigree } from '@pedigree/iagarb'
import { renderTreePdf, type Signer } from '@pedigree/iagarb/tree'

export function treePdf(pedigree: Pedigree, signer: Signer) {
  return renderTreePdf(pedigree, { regular, semibold }, signer)
}
