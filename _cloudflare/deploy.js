import { readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { setGlobalProxyFromEnv } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'

const account = process.env.CLOUDFLARE_ACCOUNT_ID
const token = process.env.CLOUDFLARE_API_TOKEN
if (!token || !/^[a-f0-9]{32}$/i.test(account || '')) {
  console.error('Configura CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN nell’ambiente di distribuzione.')
  process.exit(1)
}
setGlobalProxyFromEnv()
const config = JSON.parse(readFileSync('wrangler.json', 'utf8'))
const binding = config.d1_databases[0]
async function cf(route, payload) {
  const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + route, {
    method: payload ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: payload ? JSON.stringify(payload) : undefined,
    redirect: 'error',
  })
  const data = await res.json()
  if (!res.ok || !data.success) throw Error('Cloudflare ' + route + ' HTTP ' + res.status)
  return data.result
}
const { subdomain } = await cf('/workers/subdomain')
if (!/^[a-z0-9-]+$/.test(subdomain || '')) throw Error('Attiva prima workers.dev per questo account.')
const url = 'https://' + config.name + '.' + subdomain + '.workers.dev'
const matches = await cf('/d1/database?name=' + encodeURIComponent(binding.database_name))
const database =
  matches.find((item) => item.name === binding.database_name) ??
  (await cf('/d1/database', { name: binding.database_name, jurisdiction: 'eu' }))
if (!database.uuid || database.jurisdiction !== 'eu')
  throw Error('Verificare il database iORE e la sua giurisdizione UE.')
binding.database_id = database.uuid
binding.jurisdiction = 'eu'
const filename = 'release.local.json'
writeFileSync(filename, JSON.stringify(config))
function run(...args) {
  execFileSync(process.execPath, ['node_modules/wrangler/bin/wrangler.js', ...args, '--config', filename], {
    stdio: ['ignore', 'inherit', 'inherit'],
    env: { ...process.env, CI: 'true' },
  })
}
run('d1', 'migrations', 'apply', 'DB', '--remote')
run('deploy')
for (let attempt = 0; attempt < 12; attempt++) {
  const status = await fetch(url + '/health', { redirect: 'error', signal: AbortSignal.timeout(6000) })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
  if (status?.ready && status.service === config.name) {
    const html = readFileSync('../index.html', 'utf8')
    const allow = 'https://horizongls-default-rtdb.europe-west1.firebasedatabase.app'
    if (!html.includes(allow)) throw Error('Controlla la direttiva connect-src.')
    writeFileSync(
      '../index.html',
      html
        .replace(/ https:\/\/iore-utilities\.[a-z0-9-]+\.workers\.dev/g, '')
        .replace(allow, allow + ' ' + url),
    )
    writeFileSync('../config.js', 'export const workerOrigin = ' + JSON.stringify(url) + ';\n')
    console.log('Worker disponibile. Pubblica index.html e config.js insieme.')
    process.exit(0)
  }
  await wait(5000)
}
throw Error('Il Worker non ha superato la verifica. Configurazione del frontend invariata.')
