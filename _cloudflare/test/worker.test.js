import test from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { getPlatformProxy } from 'wrangler'
import { generateKeyPair, SignJWT } from 'jose'
import { authenticate } from '../src/auth.js'
import { makeHandler } from '../src/worker.js'
import { customerCode, makeOrder, submitOrder } from '../../erp.js'
import { estimate } from '../../catalog.js'

test('HorizonID accepts the correct issuer and audience only', async () => {
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const sign = (aud) =>
    new SignJWT({
      email: 'test@example.org',
      auth_time: Math.floor(Date.now() / 1000),
      firebase: { sign_in_provider: 'password' },
    })
      .setProtectedHeader({ alg: 'RS256' })
      .setIssuedAt()
      .setExpirationTime('5m')
      .setSubject('customer')
      .setIssuer('https://securetoken.google.com/horizon-id-core')
      .setAudience(aud)
      .sign(privateKey)
  assert.equal(await authenticate(await sign('horizon-id-core'), publicKey), 'customer')
  await assert.rejects(authenticate(await sign('horizongls'), publicKey))
})
test('Base prices, water brackets and disabled services', () => {
  assert.deepEqual(estimate([null, null, null, 1]), [0, 0, 0, 19.9])
  assert.equal(estimate([0, 0, 31, 0])[2].toFixed(2), '24.63')
})
test('Original Firebase order URL, conditional write and additive fields', async (t) => {
  const user = { code: await customerCode('a'), email: 'customer@example.org' }
  const order = makeOrder(
    user,
    { nome: 'Anna', cognome: 'Test', tax: 'abcd', pod: 'IT001' },
    'Piano',
    [0, 1],
    1700000000000,
  )
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    assert.equal(
      url,
      'https://horizongls-default-rtdb.europe-west1.firebasedatabase.app/richieste_servizi/1700000000000.json?print=silent',
    )
    assert.equal(request.headers['If-Match'], 'null_etag')
    const item = JSON.parse(request.body)
    assert.equal(item.servizioAcquistato, 'Pacchetto: [Piano] - Utenze: Luce, Gas')
    assert.equal(item.stato, 'Nuovo Ordine')
    assert.equal(item.codiceUtente, user.code)
    assert.equal(item.cfPrivato, 'ABCD')
    assert.equal(item.utenzeIore[0].codiceUtenza, '1700000000000-0')
    assert.equal(item.email, user.email)
    return new Response(null, { status: 204 })
  })
  await submitOrder(order)
})
test('D1 ownership, rotation, ingestion idempotency, expiry, manual readings and revocation', async (t) => {
  const mf = await getPlatformProxy({ persist: false })
  t.after(() => mf.dispose())
  const DB = mf.env.DB
  const sql = readFileSync('migrations/0001_portal.sql', 'utf8')
    .replace(/^--.*$/gm, '')
    .split(';')
    .filter((s) => s.trim())
  await DB.batch(sql.map((s) => DB.prepare(s)))
  const handle = makeHandler(async (token) => {
    if (!['alice', 'bob'].includes(token)) throw Error()
    return token
  })
  const call = async (token, path, data, status = 200, origin = 'https://ioregreen.it') => {
    const response = await handle(
      new Request('https://example.test/v1/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { Origin: origin, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      }),
      { DB },
    )
    const body = await response.json()
    assert.equal(response.status, status, path + ' ' + body.error)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    return body
  }
  await call('invalid', 'me', undefined, 401)
  await call('alice', 'me', undefined, 403, 'https://example.org')
  const { code } = await call('alice', 'me')
  assert.notEqual(code, (await call('bob', 'me')).code)
  assert.equal(code, (await call('alice', 'me')).code)
  const ticket = '1700000000000',
    supply = ticket + '-0',
    order = makeOrder({ code, email: 'test@example.org' }, {}, 'Casa', [0, 1], +ticket)
  const backup = globalThis.fetch
  globalThis.fetch = async (url) => {
    if (String(url).includes('firebasedatabase.app'))
      return Response.json(String(url).endsWith('codiceUtente.json') ? order.codiceUtente : order)
    return backup(url)
  }
  t.after(() => (globalThis.fetch = backup))
  await call('bob', 'link', { ticket }, 404)
  await call('alice', 'link', { ticket })
  await call('alice', 'link', { ticket })
  assert.equal((await call('alice', 'me')).supplies.length, 2)
  await call('bob', 'keys', { supply, days: 90 }, 404)
  const first = await call('alice', 'keys', { supply, days: 90 })
  assert.match(first.key, /^iore_live_[a-f0-9]{64}$/)
  assert.ok(!JSON.stringify(await DB.prepare('SELECT * FROM api_keys').all()).includes(first.key))
  await call('alice', 'keys', { supply, days: 30 }, 409)
  await call(first.key, 'me', undefined, 401)
  await call('bob', 'revoke', { id: first.id }, 404)
  const day = new Date().toISOString().slice(0, 10),
    sample = { supply, code, unit: 'kWh', value: 1.75, day }
  for (const delta of [{ supply: ticket + '-1' }, { code: 'wrong' }])
    await call(first.key, 'consumption', { ...sample, ...delta }, 401)
  for (const delta of [{ unit: 'GB' }, { value: -1 }, { day: '2025-02-31' }])
    await call(first.key, 'consumption', { ...sample, ...delta }, 400)
  const push = () => call(first.key, 'consumption', sample)
  assert.equal((await push()).duplicate, false)
  assert.equal((await push()).duplicate, true)
  await call(first.key, 'consumption', { ...sample, value: 9 }, 409)
  await call('alice', 'manual', { supply, day, value: 987 })
  await call('alice', 'threshold', { supply, limit: 10 })
  await call('bob', 'history', { supply }, 404)
  assert.equal((await call('alice', 'history', { supply })).length, 2)
  const next = await call('alice', 'keys', { supply, days: 90, replace: first.id })
  assert.notEqual(first.key, next.key)
  await call(first.key, 'consumption', sample, 401)
  await call('alice', 'revoke', { id: next.id })
  await call(next.key, 'consumption', sample, 401)
  const last = await call('alice', 'keys', { supply, days: 30 })
  await DB.prepare('UPDATE api_keys SET expires=0 WHERE id=?').bind(last.id).run()
  await call(last.key, 'consumption', sample, 401)
})
