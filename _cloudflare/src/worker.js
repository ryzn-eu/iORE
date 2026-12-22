import { authenticate } from './auth.js'
import { customerCode, readOrder } from '../../erp.js'
const origin = 'https://ioregreen.it'
const units = ['kWh', 'Smc', 'm³', 'GB']
class Problem extends Error {
  constructor(status, msg) {
    super(msg)
    this.status = status
  }
}
function check(valid, status = 400, message = 'Dati non validi.') {
  if (!valid) throw new Problem(status, message)
}
const denied = () => new Problem(401, 'Credenziali non valide o scadute.')
const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
async function hash(key) {
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))))
}
async function body(request) {
  check(request.headers.get('Content-Type')?.split(';')[0] === 'application/json', 415)
  const reader = request.body?.getReader()
  check(reader)
  const bytes = new Uint8Array(4096)
  let length = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    check(length + value.length <= bytes.length, 413)
    bytes.set(value, length)
    length += value.length
  }
  try {
    const data = JSON.parse(new TextDecoder().decode(bytes.subarray(0, length)))
    if (data && typeof data === 'object' && !Array.isArray(data)) return data
  } catch {}
  throw new Problem(400, 'Corpo JSON non valido.')
}
function validateValue({ value, day }) {
  check(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1e10)
  const date = Date.parse(day)
  check(
    typeof day === 'string' &&
      /^\d{4}-\d\d-\d\d$/.test(day) &&
      Number.isFinite(date) &&
      day === new Date(date).toISOString().slice(0, 10) &&
      date <= Date.now() &&
      date > Date.now() - 2 * 366 * 86400000,
    400,
    'Data non valida. Inserisci un giorno degli ultimi due anni.',
  )
}
function sql(db) {
  return (query, ...args) => db.prepare(query).bind(...args)
}
async function ingest(db, token, data) {
  if (!/^iore_live_[a-f0-9]{64}$/.test(token)) throw denied()
  const q = sql(db),
    digest = await hash(token)
  const key = await q(
    `SELECT k.uid,k.id,k.supply,s.kind,p.code FROM api_keys k JOIN supplies s ON s.id=k.supply JOIN profiles p ON p.uid=k.uid WHERE k.digest=? AND k.revoked IS NULL AND k.expires>unixepoch()`,
    digest,
  ).first()
  if (!key || key.code !== data.code || key.supply !== data.supply) throw denied()
  validateValue(data)
  check(data.unit === units[key.kind], 400, 'Unità di misura non valida.')
  // Recheck the key inside the same transaction as the write, including a concurrent revocation.
  const [used, written] = await db.batch([
    q(
      'UPDATE api_keys SET last_used=unixepoch() WHERE id=? AND revoked IS NULL AND expires>unixepoch()',
      key.id,
    ),
    q(
      `INSERT INTO readings(uid,supply,day,value,source) SELECT uid,supply,?,?,'api' FROM api_keys WHERE id=? AND revoked IS NULL AND expires>unixepoch() ON CONFLICT(supply,day,source) DO NOTHING`,
      data.day,
      data.value,
      key.id,
    ),
  ])
  if (!used.meta.changes) throw denied()
  if (!written.meta.changes) {
    const old = await q(
      "SELECT value FROM readings WHERE supply=? AND day=? AND source='api'",
      key.supply,
      data.day,
    ).first()
    check(old?.value === data.value, 409, 'Consumo già registrato con un valore diverso.')
  }
  return { accepted: true, duplicate: !written.meta.changes }
}
async function portal(db, uid, path, data) {
  const q = sql(db),
    code = await customerCode(uid)
  if (path === 'GET /v1/me') {
    await q('INSERT INTO profiles(uid,code) VALUES(?,?) ON CONFLICT(uid) DO NOTHING', uid, code).run()
    const [requests, supplies, keys] = await db.batch([
      q('SELECT ticket FROM requests WHERE uid=? ORDER BY ticket DESC', uid),
      q('SELECT id,kind,threshold FROM supplies WHERE uid=? ORDER BY ticket DESC, kind ASC', uid),
      q(
        'SELECT id,supply,suffix,issued,expires,last_used FROM api_keys WHERE uid=? AND revoked IS NULL AND expires>unixepoch()',
        uid,
      ),
    ])
    return {
      code,
      tickets: requests.results.map((row) => row.ticket),
      supplies: supplies.results,
      keys: keys.results,
    }
  }
  if (path === 'POST /v1/link') {
    check(typeof data.ticket === 'string' && /^\d{13}$/.test(data.ticket))
    const order = await readOrder(data.ticket, code)
    check(order, 404, 'Pratica non trovata.')
    await db.batch([
      q('INSERT INTO requests(ticket,uid) VALUES(?,?) ON CONFLICT(ticket,uid) DO NOTHING', order.id, uid),
      ...order.items.map((s) =>
        q(
          'INSERT INTO supplies(id,ticket,uid,kind) VALUES(?,?,?,?) ON CONFLICT(id,uid) DO NOTHING',
          s.id,
          order.id,
          uid,
          s.kind,
        ),
      ),
    ])
    return { linked: true }
  }
  if (path === 'POST /v1/revoke') {
    check(typeof data.id === 'string')
    const result = await q(
      'UPDATE api_keys SET revoked=unixepoch() WHERE id=? AND uid=? AND revoked IS NULL',
      data.id,
      uid,
    ).run()
    check(result.meta.changes, 404, 'Chiave non trovata.')
    return { revoked: true }
  }
  check(['POST /v1/keys', 'POST /v1/threshold', 'POST /v1/manual', 'POST /v1/history'].includes(path), 404)
  const id = data.supply
  check(typeof id === 'string')
  const supply = await q('SELECT kind FROM supplies WHERE uid=? AND id=?', uid, id).first()
  check(supply, 404, 'Utenza non trovata.')
  if (path === 'POST /v1/keys') {
    check([30, 90, 365].includes(data.days))
    const key = 'iore_live_' + hex(crypto.getRandomValues(new Uint8Array(32)))
    const keyId = crypto.randomUUID()
    const now = Math.floor(Date.now() / 1000),
      expires = now + data.days * 86400
    // Rotate only the specific key the customer confirmed. Concurrent requests cannot silently replace it.
    const ops = [
      q(
        'UPDATE api_keys SET revoked=unixepoch() WHERE uid=? AND supply=? AND revoked IS NULL AND (expires<=unixepoch() OR id=?)',
        uid,
        id,
        data.replace || '',
      ),
    ]
    ops.push(
      q(
        'INSERT INTO api_keys(id,uid,supply,digest,suffix,issued,expires) VALUES(?,?,?,?,?,?,?)',
        keyId,
        uid,
        id,
        await hash(key),
        key.slice(-6),
        now,
        expires,
      ),
    )
    try {
      await db.batch(ops)
    } catch (err) {
      if (/UNIQUE/i.test(err.message))
        throw new Problem(409, 'Esiste già una chiave. Aggiorna la pagina e conferma la sostituzione.')
      throw err
    }
    return { key, id: keyId, expires }
  }
  if (path === 'POST /v1/threshold') {
    check(data.limit === null || (typeof data.limit === 'number' && data.limit > 0 && data.limit <= 1e10))
    await q('UPDATE supplies SET threshold=? WHERE uid=? AND id=?', data.limit, uid, id).run()
    return { saved: true }
  }
  if (path === 'POST /v1/manual') {
    validateValue(data)
    check(supply.kind !== 3)
    const r = await q(
      "INSERT INTO readings(uid,supply,day,value,source) VALUES(?,?,?,?,'manual') ON CONFLICT(supply,day,source) DO NOTHING",
      uid,
      id,
      data.day,
      data.value,
    ).run()
    check(r.meta.changes, 409, 'Esiste già un’autolettura per questa data.')
    return { saved: true }
  }
  const rows = await q(
    'SELECT day,value,source FROM readings WHERE uid=? AND supply=? ORDER BY day DESC LIMIT 1500',
    uid,
    id,
  ).all()
  return rows.results
}
export function makeHandler(verify) {
  return async function handle(request, env) {
    const site = request.headers.get('origin')
    const headers = {
      'Cache-Control': 'no-store',
      Vary: 'Origin',
      'X-Content-Type-Options': 'nosniff',
      'Strict-Transport-Security': 'max-age=31536000',
      'Referrer-Policy': 'no-referrer',
    }
    const reply = (data, status = 200) => Response.json(data, { headers, status })
    try {
      const url = new URL(request.url)
      check(url.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname), 403, 'Usa HTTPS.')
      check(!site || site === origin, 403)
      if (site) headers['Access-Control-Allow-Origin'] = origin
      if (request.method === 'OPTIONS')
        return new Response(null, {
          status: 204,
          headers: {
            ...headers,
            'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Authorization, Content-Type',
            'Access-Control-Max-Age': '600',
          },
        })
      const path = request.method + ' ' + url.pathname
      if (path === 'GET /health') {
        await env.DB.prepare('SELECT uid FROM profiles LIMIT 1').first()
        return reply({ service: 'iore-utilities', ready: true })
      }
      if (env.LIMIT) {
        const ip = request.headers.get('CF-Connecting-IP') || 'local'
        const { success } = await env.LIMIT.limit({ key: 'iore:' + ip })
        check(success, 429, 'Troppe richieste. Attendi un minuto.')
      }
      const token = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1]
      if (!token) throw denied()
      if (path === 'POST /v1/consumption') return reply(await ingest(env.DB, token, await body(request)))
      if (token.startsWith('iore_')) throw denied()
      let uid
      try {
        uid = await verify(token)
      } catch {
        throw denied()
      }
      return reply(await portal(env.DB, uid, path, request.method === 'POST' ? await body(request) : {}))
    } catch (err) {
      return err instanceof Problem
        ? reply({ error: err.message }, err.status)
        : reply({ error: 'Servizio temporaneamente non disponibile.' }, 503)
    }
  }
}
export default { fetch: makeHandler(authenticate) }
