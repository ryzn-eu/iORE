import { createRemoteJWKSet, jwtVerify } from 'jose'
const keys = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
)
const project = 'horizon-id-core'
export async function authenticate(token, jwks = keys) {
  const { payload: p } = await jwtVerify(token, jwks, {
    issuer: 'https://securetoken.google.com/' + project,
    audience: project,
    algorithms: ['RS256'],
    requiredClaims: ['sub', 'iat', 'exp', 'auth_time'],
  })
  const now = Date.now() / 1000
  if (
    typeof p.sub !== 'string' ||
    !p.sub.length ||
    p.sub.length > 128 ||
    !p.email ||
    p.iat > now + 5 ||
    typeof p.auth_time !== 'number' ||
    p.auth_time > now + 5 ||
    p.firebase?.sign_in_provider !== 'password'
  )
    throw Error()
  return p.sub
}
