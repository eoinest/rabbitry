import { withMicrofrontends } from '@vercel/microfrontends/next/config'
import { createMDX } from 'fumadocs-mdx/next'

const withMDX = createMDX()
const tailnet = process.env.DEV_TAILNET_ORIGIN
export default withMicrofrontends(
  withMDX({
    devIndicators: false,
    allowedDevOrigins: tailnet ? [new URL(tailnet).hostname] : [],
    // Only direct visits to the standalone docs server reach this route.
    async redirects() {
      return [{ source: '/', destination: 'https://rabbitry-five.vercel.app', permanent: false }]
    },
  }),
)
