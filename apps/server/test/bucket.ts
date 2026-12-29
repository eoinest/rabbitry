import type { ImageBucket } from '../src/images'

export function testBucket() {
  const files = new Map<string, Uint8Array<ArrayBuffer>>()
  const bucket: ImageBucket = {
    async put(key, bytes) {
      files.set(key, bytes)
    },
    async get(key) {
      const bytes = files.get(key)
      return bytes ? new Response(bytes) : new Response(null, { status: 404 })
    },
    async remove(key) {
      files.delete(key)
    },
  }
  return { bucket, files }
}
