import { AwsClient } from 'aws4fetch'
import { maxUploadBytes } from '@rabbitry/core/model'

export interface ImageBucket {
  put(key: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>
  get(key: string): Promise<Response>
  remove(key: string): Promise<void>
}

export function r2Bucket(env: NodeJS.ProcessEnv): ImageBucket | null {
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = env
  if (!R2_ACCOUNT_ID || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) return null
  const client = new AwsClient({
    accessKeyId: R2_ACCESS_KEY_ID,
    secretAccessKey: R2_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'auto',
    retries: 2,
  })
  const base = `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/`
  const request = (key: string, method: string, body?: Uint8Array<ArrayBuffer>) =>
    client.fetch(base + key, {
      method,
      body,
      headers: body ? { 'Content-Type': 'image/webp' } : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
    })
  return {
    async put(key, bytes) {
      const result = await request(key, 'PUT', bytes)
      if (!result.ok) throw new Error('R2 upload failed')
    },
    get: (key) => request(key, 'GET'),
    async remove(key) {
      const result = await request(key, 'DELETE')
      if (!result.ok) throw new Error('R2 deletion failed')
    },
  }
}

// Decode only raster formats and re-encode without EXIF or location metadata.
export async function prepareImage(file: File, logo: boolean) {
  if (!file.size || file.size > maxUploadBytes) return null
  const bytes = Buffer.from(await file.arrayBuffer())
  const type = file.type
  if (
    !(type === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8) &&
    !(type === 'image/png' && bytes.toString('hex', 0, 8) === '89504e470d0a1a0a') &&
    !(
      type === 'image/webp' &&
      bytes.toString('ascii', 0, 4) === 'RIFF' &&
      bytes.toString('ascii', 8, 12) === 'WEBP'
    )
  )
    return null
  const { default: sharp } = await import('sharp')
  const size = logo ? 512 : 1600
  const output = await sharp(bytes, { limitInputPixels: 50_000_000 })
    .autoOrient()
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: logo ? 90 : 82 })
    .toBuffer()
    .catch(() => null)
  return output && output.length <= maxUploadBytes ? output : null
}
