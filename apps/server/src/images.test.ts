import assert from 'node:assert/strict'
import { test } from 'node:test'
import sharp from 'sharp'
import { prepareImage, r2Bucket } from './images'

test('photos and transparent logos are resized, oriented and stripped of metadata', async () => {
  const source = sharp({
    create: { width: 2000, height: 1000, channels: 4, background: '#00ff0080' },
  })
  for (const format of ['png', 'jpeg', 'webp'] as const) {
    const bytes = await source.clone().withMetadata({ orientation: 6 }).toFormat(format).toBuffer()
    const file = new File([bytes], 'upload', { type: 'image/' + format })
    for (const logo of [true, false]) {
      const output = await prepareImage(file, logo)
      assert.ok(output)
      const metadata = await sharp(output).metadata()
      assert.equal(metadata.format, 'webp')
      assert.equal(metadata.exif, undefined)
      assert.equal(metadata.height, logo ? 512 : 1600)
      assert.equal(metadata.width, metadata.height / 2)
      assert.equal(metadata.hasAlpha, format !== 'jpeg')
    }
  }
})

test('R2 adapter signs private requests and fails closed without configuration', async (t) => {
  assert.equal(r2Bucket({}), null)
  const bucket = r2Bucket({
    R2_ACCOUNT_ID: 'example',
    R2_BUCKET: 'test',
    R2_ACCESS_KEY_ID: 'test-key',
    R2_SECRET_ACCESS_KEY: 'test-secret',
  })!
  const methods: string[] = []
  t.mock.method(globalThis, 'fetch', async (request: Request) => {
    assert.equal(request.url, 'https://example.r2.cloudflarestorage.com/test/account/id.webp')
    assert.match(
      request.headers.get('authorization')!,
      /^AWS4-HMAC-SHA256 Credential=test-key\/\d+\/auto\/s3\//,
    )
    methods.push(request.method)
    if (request.method === 'PUT') {
      assert.equal(request.headers.get('content-type'), 'image/webp')
      assert.equal(await request.text(), 'bytes')
    }
    return new Response(null, { status: 200 })
  })
  const key = 'account/id.webp'
  await bucket.put(key, new TextEncoder().encode('bytes'))
  assert.equal((await bucket.get(key)).status, 200)
  await bucket.remove(key)
  assert.deepEqual(methods, ['PUT', 'GET', 'DELETE'])
})
