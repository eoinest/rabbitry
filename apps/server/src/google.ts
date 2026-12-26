import { CodeChallengeMethod, OAuth2Client } from 'google-auth-library'
import type { Identity } from '@rabbitry/db'

export function googleLogin(origin: string, clientId: string, secret: string) {
  const client = new OAuth2Client(clientId, secret, origin + '/api/callback')
  return {
    async begin(state: string) {
      const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync()
      const url = client.generateAuthUrl({
        scope: ['openid', 'email', 'profile'],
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
      if (!user?.sub || !user.email || !user.email_verified) throw new Error('Unverified identity')
      return {
        ownerId: user.sub,
        name: user.name || user.email,
        email: user.email,
        picture: user.picture?.startsWith('https://') ? user.picture : null,
      }
    },
  }
}
