import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

/**
 * Reads netlify.toml and refuses to build a site that cannot reach its API. Returns a short fingerprint of the file.
 * The fingerprint goes into index.html: the service worker keeps that page together with its security headers, so a
 * change to headers alone must still change the page, or installed apps would keep the old policy.
 */
export function checkDeployConfig(file: string | URL = 'netlify.toml'): string {
  const toml = readFileSync(file, 'utf8')
  const fail = (why: string): never => { throw new Error(`Invalid netlify.toml: ${why}`) }
  const target = /from = "\/api\/\*"\s+to = "([^"]+)"/.exec(toml)?.[1] ?? fail('the /api/* redirect is missing')
  if (!/^https:\/\/[a-z0-9.-]+\/api\/:splat$/.test(target)) fail(`the /api/* redirect must look like https://YOUR-SERVICE.onrender.com/api/:splat, found ${target}`)
  const { hostname, origin } = new URL(target)
  if (hostname === 'localhost' || /^[\d.]+$/.test(hostname) || hostname.includes('your-')) fail(`${hostname} is not a production backend`)
  const csp = /Content-Security-Policy = "([^"]+)"/.exec(toml)?.[1] ?? fail('the Content-Security-Policy is missing')
  const directive = (name: string) => csp.split(';').map((d) => d.trim().split(/\s+/)).find(([n]) => n === name)?.slice(1) ?? []
  if (!directive('connect-src').includes(origin)) fail(`connect-src must contain ${origin}`)
  if (directive('script-src').some((s) => s !== "'self'")) fail("script-src must stay limited to 'self'")
  if (csp.includes('*')) fail('the Content-Security-Policy must not contain wildcards')
  return createHash('sha256').update(toml).digest('hex').slice(0, 12)
}
