const testSiteKey = '1x00000000000000000000AA'
const testSecretKey = '1x0000000000000000000000000000000AA'

export interface Turnstile {
  siteKey: string
  verify(token: string): Promise<boolean>
}

export function turnstile(origin: string, env: NodeJS.ProcessEnv): Turnstile | null {
  const siteKey = env.TURNSTILE_SITE_KEY?.trim()
  const secret = env.TURNSTILE_SECRET_KEY?.trim()
  if (!siteKey || !secret || !/^[\w-]+$/.test(siteKey)) return null
  const testing =
    env.NODE_ENV === 'development' && siteKey === testSiteKey && secret === testSecretKey
  if (!testing && (/^[123]x0{10}/.test(siteKey) || /^[123]x0{10}/.test(secret))) return null

  const hostname = new URL(origin).hostname
  return {
    siteKey,
    async verify(token) {
      try {
        const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
          method: 'POST',
          body: new URLSearchParams({ secret, response: token }),
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        })
        if (!response.ok) return false
        const result = await response.json()
        if (result?.success !== true) return false
        // Cloudflare's dummy keys return example.com and omit action.
        if (testing) return result.hostname === 'example.com'
        return result.hostname === hostname && result.action === 'login'
      } catch {
        return false
      }
    },
  }
}

// A separate document keeps third-party scripts out of the hydrated register,
// including when a signed-in user switches accounts from a private rabbit link.
export function challenge(siteKey: string, failed: boolean) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Sign in to RabbitTree</title>
  <style>
    body { margin: 0; display: grid; place-items: center; min-height: 100dvh; font: 1rem system-ui; text-align: center; color: #171717 }
    main { width: min(320px, 100% - 20px) }
    h1 { display: flex; align-items: center; justify-content: center; gap: 12px; font-size: 1.875rem; letter-spacing: -.025em; margin: 0 0 2rem }
    a { color: inherit; display: inline-block; padding: 12px }
  </style>
</head>
<body>
  <main>
    <h1><img src="/rabbit.svg" width="40" height="40" alt="">RabbitTree</h1>
    <div role="alert" id="error" ${failed ? '' : 'hidden'}>
      Verification failed. <a href="">Try again</a>
    </div>
    ${
      failed
        ? ''
        : `
    <noscript>Enable JavaScript to verify and sign in with Google.</noscript>
    <form method="post">
      <input type="hidden" name="cf-turnstile-response" id="token">
      <div class="cf-turnstile" data-sitekey="${siteKey}" data-action="login" data-size="flexible"
        data-response-field="false" data-callback="verified" data-error-callback="failed"
        data-timeout-callback="failed" data-expired-callback="failed" data-retry="never"></div>
    </form>
    <script>
      const token = document.getElementById('token')
      function verified(value) {
        if (token.value) return
        token.value = value
        token.form.submit()
      }
      function failed() {
        document.getElementById('error').hidden = false
      }
    </script>
    <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer onerror="failed()"></script>`
    }
  </main>
</body>
</html>`
}
