import { exportXml, exportCsv } from '@rabbitry/core/exchange'
import type { Herd } from '@rabbitry/core/model'

export type ExportFormat = 'json' | 'xml' | 'csv'

export function downloadHerd(herd: Herd, kind: ExportFormat) {
  const text =
    kind === 'json'
      ? JSON.stringify({ schema: 'rabbitry-1', data: herd })
      : kind === 'xml'
        ? exportXml(herd)
        : exportCsv(herd)
  const a = document.createElement('a')
  a.download = 'RabbitTree-' + new Date().toISOString().slice(0, 10) + '.' + kind
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
