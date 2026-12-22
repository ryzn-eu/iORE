// The customer reference is stable across devices. It is never a credential.
export async function customerCode(uid) {
  const data = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode('iore:v1:horizon-id-core:' + uid),
  )
  return (
    'IO-' +
    [...new Uint8Array(data).slice(0, 12)]
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  )
}
const base = 'https://horizongls-default-rtdb.europe-west1.firebasedatabase.app/richieste_servizi/'
const kinds = ['Luce', 'Gas', 'Acqua', 'Internet']
const clean = (s) =>
  String(s ?? '')
    .trim()
    .replace(/[<>\u0000-\u001f]/g, ' ')
    .slice(0, 1200)
export function makeOrder(user, data, plan, items, id) {
  const support = !items.length
  const names = items.map((i) => kinds[i])
  const description = support
    ? 'Assistenza iORE · ' + clean(plan)
    : `Pacchetto: [${plan}] - Utenze: ${names.join(', ')}`
  const details = support
    ? clean(data.message)
    : `Dati di Rete Rilevati:\n- POD Elettrico: ${clean(data.pod) || 'N/D'}\n- PDR Gas: ${clean(data.pdr) || 'N/D'}\n- Contatore Acqua: ${clean(data.water) || 'N/D'}\n- Fibra Scelta: ${clean(data.line) || 'N/D'}`
  return {
    id,
    dataInvio: new Date().toISOString(),
    tipo: support ? 'iORE Assistenza' : 'iORE Organizzazione - Contratto Rete',
    servizioAcquistato: description,
    servizio: description,
    tipoServizio: description,
    nome: clean(data.nome),
    cognome: clean(data.cognome),
    email: clean(user.email),
    telefono: clean(data.telefono),
    via: clean(data.address),
    citta: 'Fornitura Europea iORE',
    cap: 'UE',
    prov: 'UE',
    nazione: 'Unione Europea',
    cfPrivato: clean(data.tax).toUpperCase(),
    dettagli: details,
    stato: 'Nuovo Ordine',
    codiceUtente: user.code,
    iorePiano: clean(plan),
    ioreTipo: support ? 'support' : 'order',
    utenzeIore: names.map((name, i) => ({ servizio: name, codiceUtenza: `${id}-${items[i]}` })),
    ioreConsensi: data.consent === 'on' ? { versione: 1, data: new Date().toISOString() } : null,
    ioreRichiesta: crypto.randomUUID(),
  }
}
export async function submitOrder(order) {
  // Preserve the timestamp key and the ERP's original schema. Never replace an existing request.
  const url = base + order.id + '.json'
  let res
  try {
    res = await fetch(url + '?print=silent', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'If-Match': 'null_etag' },
      body: JSON.stringify(order),
      signal: AbortSignal.timeout(14000),
    })
    if (res.ok) return
    if (res.status !== 412) throw Error()
  } catch {}
  try {
    const check = await fetch(base + order.id + '/ioreRichiesta.json', {
      cache: 'no-store',
      signal: AbortSignal.timeout(6000),
    })
    if (check.ok && (await check.json()) === order.ioreRichiesta) return
  } catch {}
  throw new Error(
    `Invio non confermato. Verifica la pratica ${order.id} prima di inviarne un’altra. Puoi riprovare qui con lo stesso riferimento.`,
  )
}
export async function readOrder(id, code) {
  if (!/^\d{13}$/.test(String(id))) return null
  const owner = await fetch(base + id + '/codiceUtente.json', {
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  })
  if (!owner.ok || (await owner.json()) !== code) return null
  const res = await fetch(base + id + '.json', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
  if (!res.ok) throw Error('Stato pratica non disponibile.')
  const data = await res.json()
  if (
    !data ||
    data.codiceUtente !== code ||
    String(data.id) !== String(id) ||
    !['support', 'order'].includes(data.ioreTipo)
  )
    return null
  const items = kinds
    .map((name, i) => ({ id: id + '-' + i, kind: i }))
    .filter(
      (s) =>
        data.ioreTipo === 'order' &&
        Array.isArray(data.utenzeIore) &&
        data.utenzeIore.some((u) => u?.codiceUtenza === s.id && u.servizio === kinds[s.kind]),
    )
  const bills = Object.values(data.fatture || {})
    .filter((b) => b && typeof b.importo === 'number' && /^\d{4}-\d\d-\d\d$/.test(b.scadenza))
    .map((b) => ({ id: clean(b.numero), amount: b.importo, due: b.scadenza, paid: b.pagata === true }))
  return {
    id: String(id),
    type: data.ioreTipo,
    plan: clean(data.iorePiano),
    status: clean(data.stato),
    items,
    bills,
  }
}
