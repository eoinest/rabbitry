import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'

const revision = 'd69be17bf043496cc98a473e5af01680f506815f'
const source = `https://raw.githubusercontent.com/eoinest/iagarb-pedigree/${revision}/apps/web/public/iagarb-template.pdf`
const expected = 'ecc394c27534a4bff7ee2c828a49c477f4a5bb93529a1747f71a4572a253ac3b'
const directory = new URL('../apps/web/public/', import.meta.url)
const target = new URL('iagarb-template.pdf', directory)

function verify(bytes, origin) {
  if (createHash('sha256').update(bytes).digest('hex') !== expected) {
    throw new Error(`IAGARB template checksum mismatch at ${origin}. Expected SHA-256 ${expected}.`)
  }
}

async function ensureTemplate() {
  try {
    verify(await readFile(target), target.pathname)
    return
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }

  const response = await fetch(source, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw new Error(`Cannot fetch ${source} (HTTP ${response.status})`)
  const bytes = new Uint8Array(await response.arrayBuffer())
  verify(bytes, source)
  await mkdir(directory, { recursive: true })
  await writeFile(target, bytes, { flag: 'wx' })
}

await ensureTemplate()
