import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library'
import type { Identity } from '@rabbitry/db'

export async function profilePicture(
  user: { sub: string; picture?: string },
  accessToken?: string | null,
): Promise<string | null> {
  if (user.picture?.startsWith('https://')) return user.picture
  if (!accessToken) return null
  // Google can omit the photo from the ID token even with the profile scope.
  try {
    const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: 'Bearer ' + accessToken },
      redirect: 'error',
      signal: AbortSignal.timeout(2000),
    })
    if (!response.ok) return null
    const profile = await response.json()
    if (profile.sub === user.sub && profile.picture?.startsWith('https://')) return profile.picture
  } catch {
    // An unavailable profile must never prevent sign-in.
  }
  return null
}

export function googleLogin(
  origin: string,
  clientId: string,
  secret: string,
  selectAccount = false,
) {
  const client = new OAuth2Client(clientId, secret, origin + '/api/callback')
  return {
    cookieKey: secret,
    async begin(state: string, photoOwner?: string) {
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync()
      const url = client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'],
        ...(selectAccount && { prompt: 'select_account' }),
        ...(photoOwner && { prompt: 'none', login_hint: photoOwner }),
        state,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
      })
      return { url, codeVerifier }
    },
    async finish(code: string, codeVerifier: string): Promise<Identity> {
      const { tokens } = await client.getToken({ code, codeVerifier })
      if (!tokens.id_token) throw new Error('No identity token')
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId })
      const user = ticket.getPayload()
      if (!user?.sub || !user.email || user.email_verified !== true)
        throw new Error('Unverified identity')
      return {
        ownerId: user.sub,
        name: user.name || user.email,
        email: user.email,
        picture: await profilePicture(user, tokens.access_token),
      }
    },
    async photo(picture: string) {
      if (!/^https:\/\/lh\d+\.googleusercontent\.com\//.test(picture)) return null
      return fetch(picture, { redirect: 'error', signal: AbortSignal.timeout(4000) }).catch(
        () => null,
      )
    },
  }
}
