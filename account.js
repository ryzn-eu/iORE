import { icon, services, escape as esc, money, number } from './catalog.js'
import { $, $$, modal, show, button, event, bindForm, notify } from './ui.js'
import { customerCode, makeOrder, submitOrder, readOrder } from './erp.js'
import { workerOrigin } from './config.js'

// Firebase web app identifier, from ryzn-eu/Hrzid. Only Firebase receives the password.
const authURL = 'https://identitytoolkit.googleapis.com/v1/accounts:'
const firebaseApp = 'AIzaSyD8_itwMJwjLSftJaFJ6ztQN-B6WSBORoo'
const horizon = 'https://ryzn-eu.github.io/Hrzid/'
const panels = {
  overview: ['panels-top-left', 'Riepilogo'],
  supply: ['plug', 'Utenze e pratiche'],
  usage: ['chart-no-axes-column', 'Consumi'],
  bills: ['receipt-text', 'Bollette e documenti'],
  keys: ['key-round', 'Chiavi API'],
  support: ['headphones', 'Assistenza'],
  profile: ['circle-user-round', 'Profilo'],
}
const root = $('#portal')
const emptyState = () => ({ tickets: [], keys: [], supplies: [] })
let user = null,
  cloud = emptyState(),
  orders = [],
  cloudReady = false,
  clock,
  active = 'overview',
  loadId = 0
let supplyId = '',
  historyRows = [],
  month = ''
const day = () => new Date().toISOString().slice(0, 10)
const date = (x) => new Date(x).toLocaleDateString('it-IT')
const refKey = () => 'iore:pratiche:' + user.code
const loading = () => '<p role="status">Aggiornamento in corso…</p>'
const submit = (label) =>
  `<button type="submit" class="btn dark">${label} ${icon('arrow-right', 18)}</button>`
const field = (name, label, props = '') =>
  `<label>${label}<input name="${name}" maxlength="120" ${props}></label>`
const contactFields = () =>
  `${field('nome', 'Nome', 'required autocomplete="given-name"')}${field('cognome', 'Cognome', 'required autocomplete="family-name"')}${field('email', 'Email HorizonID', 'readonly value="' + esc(user.email) + '"')}${field('telefono', 'Telefono', 'required type="tel" autocomplete="tel" pattern="[0-9+ \\(\\)\\-]{6,24}"')}`
function remember(id) {
  try {
    localStorage.setItem(refKey(), JSON.stringify([...new Set([String(id), ...references()])].slice(0, 100)))
  } catch {}
}
function references() {
  try {
    return JSON.parse(localStorage.getItem(refKey()) || '[]').filter((x) => /^\d{13}$/.test(x))
  } catch {
    return []
  }
}
async function auth(method, data) {
  if (!isSecureContext || window.top !== window.self)
    throw Error('Apri ioregreen.it in una finestra HTTPS per accedere.')
  const res = await fetch(authURL + method + '?key=' + firebaseApp, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(15000),
  })
  if (!res.ok) {
    if (method === 'sendOobCode' && (await res.json()).error?.message === 'EMAIL_NOT_FOUND') return
    throw Error(
      method === 'sendOobCode'
        ? 'Non è stato possibile richiedere il recupero. Riprova più tardi.'
        : 'Accesso non riuscito. Verifica le credenziali HorizonID o riprova più tardi.',
    )
  }
  return res.json()
}
function reset() {
  show(
    'Recupera la password',
    `<p>Usa l’indirizzo associato al tuo HorizonID.</p><form class="stack" id="reset">${field('email', 'Email', 'type="email" required autocomplete="email" autofocus')}${submit('Invia il link')}</form>`,
  )
  bindForm('#reset', async ({ email }, form) => {
    await auth('sendOobCode', { requestType: 'PASSWORD_RESET', email })
    if (form.isConnected)
      show(
        'Controlla la posta',
        '<p>Se il tuo indirizzo è registrato riceverai le istruzioni da HorizonID.</p><button class="btn dark" data-account="">Torna all’accesso</button>',
      )
  })
}
function login(after) {
  if (user) return after()
  show(
    'Accedi con HorizonID',
    `<p>Usa il tuo account HorizonID per gestire le utenze iORE. Al primo accesso ti viene assegnato un codice utente.</p>
 <form id="login" class="stack">
 ${field('email', 'Email', 'type="email" required autocomplete="username" autofocus')}
 <label>Password<span class="pass"><input required type="password" name="password" autocomplete="current-password"><button aria-label="Mostra password" type="button" class="round" data-pass>${icon('eye')}</button></span></label>
 <button type="button" class="link" data-reset>Hai dimenticato la password?</button>
 ${submit('Accedi')}</form><p class="linkline">Non hai un account? <a href="${horizon}" target="_blank" rel="noopener noreferrer">Crea HorizonID ${icon('external-link', 15)}</a></p>`,
  )
  bindForm('#login', async ({ email, password }, form) => {
    const result = await auth('signInWithPassword', { email, password, returnSecureToken: true })
    const code = await customerCode(result.localId)
    if (!form.isConnected || !modal.open) return
    user = { code, email: result.email, token: result.idToken }
    $('.access span').textContent = 'La mia area'
    clock = setTimeout(
      () => logout('Sessione scaduta. Accedi di nuovo.'),
      Math.min(3540, Number(result.expiresIn) - 20) * 1000,
    )
    modal.close()
    after()
  })
}
async function api(path, data) {
  if (!workerOrigin || !user) throw Error('Monitoraggio non collegato.')
  const session = user
  const res = await fetch(workerOrigin + '/v1/' + path, {
    method: data ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + session.token,
      ...(data && { 'Content-Type': 'application/json' }),
    },
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  })
  if (session !== user) throw Error('Sessione terminata.')
  const body = await res.json()
  if (!res.ok) throw Error(body.error || 'Servizio non disponibile.')
  return body
}
function logout(message) {
  clearTimeout(clock)
  loadId++
  user = null
  cloud = emptyState()
  cloudReady = false
  orders = []
  historyRows = []
  supplyId = ''
  month = ''
  $('.access span').textContent = 'Area personale'
  root.replaceChildren()
  modal.close()
  location.hash = 'inizio'
  notify(message)
}
function account(page = 'overview') {
  login(() => {
    modal.close()
    const hash = '#area/' + (panels[page] ? page : 'overview')
    if (location.hash === hash) route()
    else location.hash = hash
  })
}
export function openRequest(plan, items, line = 'FTTH') {
  login(() => {
    show(
      'Richiedi la fornitura',
      `<h3>${esc(plan)}</h3><p>${items.map((i) => services[i].name).join(' · ')}</p>
   <form class="stack" id="order"><div class="formgrid">${contactFields()}${field('tax', 'Codice fiscale o partita IVA', 'required pattern="[a-zA-Z0-9]{11,16}"')}
   ${field('address', 'Indirizzo completo, CAP e città', 'required autocomplete="street-address"')}
   ${items.includes(0) ? field('pod', 'POD luce (se disponibile)', 'pattern="[a-zA-Z0-9]{10,20}"') : ''}
   ${items.includes(1) ? field('pdr', 'PDR gas (se disponibile)', 'pattern="[0-9]{14}" inputmode="numeric"') : ''}
   ${items.includes(2) ? field('water', 'Matricola acqua (se disponibile)') : ''}
   ${items.includes(3) ? `<label>Connessione<select name="line">${['FTTH', 'FTTC', 'Satellite'].map((type) => `<option ${line === type ? 'selected' : ''}>${type}</option>`).join('')}</select></label>` : ''}</div>
   <div class="note">Codice utente <b>${user.code}</b>. La richiesta viene inviata a Horizon Servizi per la verifica. L’attivazione richiede la conferma delle condizioni contrattuali.</div>
   <label class="tick"><input type="checkbox" required name="network">Autorizzo la verifica tecnica dei punti di fornitura con i distributori.</label>
   <label class="tick"><input type="checkbox" required name="consent">Autorizzo la trasmissione dei dati indicati a Horizon Servizi per la gestione della pratica.</label>
   <label class="tick"><input type="checkbox" required name="terms">Ho letto le tariffe di riferimento e desidero richiedere una proposta.</label>${submit('Invia richiesta')}</form>`,
      true,
    )
    sendTicket('#order', plan, items)
  })
}
function sendTicket(formId, plan, items) {
  let pending
  bindForm(formId, async (data, form) => {
    const session = user
    if (!pending) {
      pending = makeOrder(user, data, plan || data.subject, items, Date.now())
      form.querySelectorAll('input,select,textarea').forEach((el) => (el.disabled = true))
    }
    await submitOrder(pending)
    if (session !== user) return
    remember(pending.id)
    if (!form.isConnected || (formId === '#order' && !modal.open)) {
      notify('Pratica inviata. Riferimento ' + pending.id)
      return
    }
    show(
      'Richiesta inviata',
      `<p>Horizon Servizi ha ricevuto la pratica <b>${pending.id}</b>. Puoi consultarne lo stato nell’area personale.</p><p class="note">Codice utente <b>${session.code}</b></p>${button('Vai alle pratiche', 'data-account="supply"')}`,
    )
    if (formId === '#help') render()
    else if (workerOrigin)
      sync().catch(() => {
        cloudReady = false
      })
  })
}
async function sync() {
  const session = user,
    local = references()
  let state = emptyState(),
    ready = false
  if (workerOrigin) {
    try {
      state = await api('me')
      if (state.code !== session.code) {
        state = emptyState()
        throw Error()
      }
      const missing = local.filter((id) => !state.tickets.includes(id))
      for (const ticket of missing) {
        if (session !== user) return
        try {
          await api('link', { ticket })
        } catch {
          if (session === user) notify('Sincronizzazione pratica ' + ticket + ' da riprovare.')
        }
      }
      if (missing.length) state = await api('me')
      ready = true
    } catch {
      ready = false
    }
  }
  const tickets = [...new Set([...local, ...state.tickets])].sort().reverse()
  const loaded = []
  for (let i = 0; i < tickets.length; i += 6) {
    if (session !== user) return
    loaded.push(
      ...(await Promise.all(
        tickets.slice(i, i + 6).map(async (id) => {
          try {
            return (await readOrder(id, session.code)) || { id, unavailable: true }
          } catch {
            return { id, unavailable: true }
          }
        }),
      )),
    )
  }
  if (session !== user) return
  orders = loaded
  cloud = state
  cloudReady = ready
}
const go = (page, label = panels[page][1]) =>
  `<a href="#area/${page}" class="link">${label} ${icon('arrow-right', 18)}</a>`
function offline() {
  return !cloudReady
    ? `<p class="note">${workerOrigin ? 'La sincronizzazione con Cloudflare non è riuscita. Riprova con Aggiorna.' : 'Monitoraggio in attesa di collegamento a Cloudflare. Le richieste restano disponibili su questo browser e in HorizonID.'}</p>`
    : ''
}
const noOrders = () =>
  '<div class="card"><h3>Nessuna pratica</h3><p>Quando richiedi una fornitura potrai seguire qui la verifica.</p><a class="btn dark" href="#offers">Esplora le offerte</a></div>'
const supplyName = (s) => services[s.kind].name + ' · ' + s.id
function ticket(o) {
  if (o.unavailable) return `<div class="card">Pratica ${esc(o.id)} · Stato non disponibile</div>`
  return `<article class="card ticket"><div class="split"><h3>${esc(o.plan)}</h3><span class="status">${esc(o.status)}</span></div>
 <p>${o.type === 'support' ? 'Assistenza' : 'Richiesta'} del ${date(+o.id)} · N. ${o.id}</p>
 ${o.items.map((s) => `<div class="pair"><span>${icon(services[s.kind].icon, 19)} ${services[s.kind].name}</span><b>${s.id}</b></div>`).join('')}
 <button class="link" data-receipt="${o.id}">${icon('download', 17)} Scarica riepilogo</button></article>`
}
const allBills = () => orders.flatMap((o) => (o.bills || []).map((b) => ({ ...b, ticket: o.id })))
function bills() {
  const list = allBills()
  return `<div class="card"><h3>Bollette</h3>${list.length ? list.map((b) => `<div class="pair"><span>${esc(b.id)} · ${b.ticket}<br>Scadenza ${esc(b.due)}</span><b>${money(b.amount)}<br>${b.paid ? 'Pagata' : b.due < day() ? 'Scaduta' : 'Da pagare'}</b></div>`).join('') : '<p>Non sono disponibili bollette dal gestionale. Per i pagamenti segui le istruzioni riportate sulla fattura.</p>'}</div>
 <div class="card"><h3>Documenti delle pratiche</h3>${
   orders
     .filter((o) => !o.unavailable)
     .map(
       (o) =>
         `<button class="pair" data-receipt="${o.id}">${esc(o.plan)} · ${date(+o.id)} ${icon('download')}</button>`,
     )
     .join('') || '<p>Nessun documento disponibile.</p>'
 }</div>`
}
function overview() {
  const supplies = orders.reduce((n, o) => n + (o.items?.length || 0), 0),
    unpaid = allBills().filter((b) => !b.paid)
  return `<div class="summary"><a href="#area/supply">${icon('plug', 25)}<strong>${supplies}</strong>Utenze richieste</a><a href="#area/supply">${icon('files', 25)}<strong>${orders.length}</strong>Pratiche</a><a href="#area/bills">${icon('wallet', 25)}<strong>${unpaid.length ? money(unpaid.reduce((n, b) => n + b.amount, 0)) : '—'}</strong>Da pagare</a></div>
 <div class="row"><a class="btn dark" href="#offers">${icon('plus', 18)} Nuova utenza</a>${go('usage', 'Consulta i consumi')}</div>
 <h3>Ultime pratiche</h3>${orders.slice(0, 2).map(ticket).join('') || noOrders()}${orders.length > 2 ? go('supply') : ''}${offline()}`
}
function profile() {
  return `<div class="card"><h3>HorizonID</h3><p>${esc(user.email)}</p><p>Codice utente<br><b>${user.code}</b></p><button class="link" data-copycode>${icon('copy', 18)} Copia codice</button><p>Il codice è uguale su tutti i dispositivi. Per modificare i dati dell’identità usa HorizonID.</p><div class="row"><a class="btn dark" href="${horizon}" rel="noopener noreferrer" target="_blank">Gestisci HorizonID</a><button class="link" data-reset>Reimposta password</button></div></div>
 <div class="card"><h3>Questo dispositivo</h3><p>Puoi rimuovere i riferimenti locali alle pratiche. Prima della sincronizzazione con Cloudflare serviranno i numeri pratica per ritrovarle qui. Le richieste restano nel gestionale.</p><button class="link" data-forget>Rimuovi riferimenti locali</button></div>`
}
function support() {
  return `<div class="card"><h3>Scrivi a Horizon Servizi</h3><p>Per un pericolo immediato in Italia chiama il 112. Per i guasti consulta il numero del distributore sulla bolletta.</p><form class="stack" id="help"><div class="formgrid">${contactFields()}</div><label>Argomento<select name="subject">${['Fornitura', 'Voltura o subentro', 'Cambio recapiti', 'Bolletta e pagamenti', 'Disdetta', 'Consumi e letture', 'Monitoraggio API', 'Privacy e dati personali'].map((x) => `<option>${x}</option>`).join('')}</select></label><label>Messaggio<textarea name="message" rows="4" required maxlength="1100" placeholder="Indica il numero pratica e descrivi il problema. Non inserire password o chiavi API."></textarea></label><label class="tick"><input required type="checkbox" name="consent">Autorizzo l’invio dei dati a Horizon Servizi per l’assistenza.</label>${submit('Invia richiesta')}<p class="error" role="alert"></p></form></div>${orders
    .filter((o) => o.type === 'support')
    .map(ticket)
    .join('')}`
}

function keys() {
  const list = cloud.supplies
    .map((s) => {
      const k = cloud.keys.find((k) => k.supply === s.id)
      return `<article class="card"><h3>${esc(supplyName(s))}</h3>
  ${k ? `<p>Chiave attiva ····${esc(k.suffix)}<br>Scadenza ${date(k.expires * 1000)} · Ultimo uso ${k.last_used ? date(k.last_used * 1000) : 'mai'}</p>` : '<p>Nessuna chiave attiva.</p>'}
  <div class="row">${button(k ? 'Sostituisci' : 'Crea chiave', 'data-issue="' + s.id + '"', 'key-round')}${k ? button('Revoca', 'data-revoke="' + k.id + '"', 'trash-2', 'outline') : ''}</div></article>`
    })
    .join('')
  return `<div class="card"><h3>Collega un dispositivo</h3><p>Ogni chiave può inviare consumi giornalieri per una sola utenza. Non permette di leggere il profilo, le bollette o altre forniture. Quando la sostituisci, quella precedente smette di funzionare.</p>${cloudReady ? `<details><summary>Istruzioni per il monitoraggio ${icon('plus')}</summary><p>Invia un POST JSON a <code>${workerOrigin}/v1/consumption</code> con l’intestazione Authorization Bearer. Usa il codice utente, l’identificativo dell’utenza e il consumo del giorno UTC. Il valore deve essere giornaliero e non cumulativo.</p></details>` : ''}</div>${offline()}${cloudReady ? list || noOrders() : ''}`
}
function download(name, text) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(
    new Blob([text], { type: name.endsWith('csv') ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8' }),
  )
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
const selectedSupply = () => cloud.supplies.find((s) => s.id === supplyId)
function usage() {
  if (!cloudReady)
    return (
      '<div class="card"><h3>Consumi e letture</h3>' +
      offline() +
      '<p>Al collegamento potrai scegliere l’utenza, registrare le letture del contatore e impostare una soglia mensile. Nel frattempo puoi stimare la spesa partendo dalla bolletta.</p><a class="btn dark" href="#simulatore">Calcola la spesa</a></div>'
    )
  if (!cloud.supplies.length) return noOrders()
  if (!selectedSupply()) supplyId = cloud.supplies[0].id
  const s = selectedSupply()
  return `<div class="card"><label>Utenza<select id="choose">${cloud.supplies.map((t) => `<option value="${t.id}" ${t.id === supplyId ? 'selected' : ''}>${esc(supplyName(t))}</option>`).join('')}</select></label>
 <div id="chart">${loading()}</div>
 <div class="row">${s.kind === 3 ? '' : button('Autolettura', 'data-manual', 'gauge')}${button('Soglia mensile', 'data-limit', 'settings-2', 'outline')}</div></div><div id="history"></div>`
}
async function loadHistory() {
  const chart = $('#chart'),
    s = selectedSupply()
  if (!chart) return
  try {
    const result = await api('history', { supply: s.id })
    if (!chart.isConnected) return
    historyRows = result
    month = day().slice(0, 7)
    renderChart()
  } catch {
    if (chart.isConnected) chart.textContent = 'Storico non disponibile. Riprova.'
  }
}
function renderChart() {
  const s = selectedSupply(),
    unit = services[s.kind].unit
  const months = [...new Set([day().slice(0, 7), ...historyRows.map((r) => r.day.slice(0, 7))])]
    .sort()
    .reverse()
  const filtered = historyRows.filter((r) => r.day.startsWith(month))
  const usage = filtered.filter((r) => r.source === 'api')
  const sum = usage.reduce((n, r) => n + r.value, 0)
  const max = Math.max(...usage.map((r) => r.value), 1)
  const bars = usage
    .map((r) => {
      const x = (+r.day.slice(-2) - 1) * 10 + 2,
        y = (r.value / max) * 70
      return `<rect x="${x}" y="${75 - y}" width="7" height="${Math.max(y, 1)}" rx="1"><title>${r.day} · ${number(r.value)} ${unit}</title></rect>`
    })
    .join('')
  $('#chart').innerHTML =
    `<div class="split"><h3>${usage.length ? number(sum) + ' ' + unit : 'Consumi mensili'}</h3><select id="month" aria-label="Mese">${months.map((m) => `<option value="${m}" ${m === month ? 'selected' : ''}>${new Date(m + '-01T12:00Z').toLocaleDateString('it-IT', { year: 'numeric', month: 'long' })}</option>`).join('')}</select></div>
 ${usage.length ? `<svg role="img" aria-label="Consumi giornalieri del mese, totale ${number(sum)} ${unit}" viewBox="0 0 310 90" class="bars"><path d="M0 75H310 M0 40H310 M0 5H310" stroke="#dee9e4"/>${bars}${[1, 5, 10, 15, 20, 25, 30].map((d) => `<text y="86" x="${(d - 1) * 10}" font-size="7">${d}</text>`).join('')}</svg>` : '<p>Nessun consumo ricevuto dal monitoraggio per questo mese.</p>'}
 ${s.threshold ? `<p class="${sum >= s.threshold ? 'alert' : 'note'}">Soglia mensile ${number(s.threshold)} ${unit}${sum >= s.threshold ? ' raggiunta' : ''}</p>` : ''}`
  $('#history').innerHTML =
    `<div class="card"><div class="split"><h3>Storico</h3>${filtered.length ? '<button class="link" data-export>Esporta CSV</button>' : ''}</div>
 <p>I consumi indicano il totale del giorno. Le autoletture sono valori progressivi del contatore e non si sommano ai consumi.</p>
 ${filtered.map((r) => `<div class="pair"><span>${date(r.day + 'T12:00Z')} · ${r.source === 'api' ? 'Consumo' : 'Autolettura'}</span><b>${number(r.value)} ${unit}</b></div>`).join('') || '<p>Nessuna lettura registrata.</p>'}</div>`
}
const views = {
  overview,
  supply: () =>
    `<div class="row"><a class="btn dark" href="#offers">Nuova utenza ${icon('plus', 18)}</a><button class="link" data-recover>Recupera pratica</button></div>${orders.map(ticket).join('') || noOrders()}${offline()}`,
  usage,
  bills,
  keys,
  support,
  profile,
}
async function render(refresh = true) {
  if (!user || root.hidden) return
  const id = ++loadId
  root.innerHTML = `<div class="wrap desk"><div class="split"><div><div class="kicker">Area personale</div><h2>${panels[active][1]}</h2></div><div class="row"><button class="link" data-refresh>${icon('refresh-cw', 17)} Aggiorna</button><button class="link" data-exit>${icon('log-out', 17)} Esci</button></div></div>
 <p class="usercode">Codice utente <b>${user.code}</b></p>
 <div class="layout"><aside>${Object.entries(panels)
   .map(
     ([k, [ico, label]]) =>
       `<a href="#area/${k}" ${active === k ? 'aria-current="page"' : ''}>${icon(ico, 19)} ${label}</a>`,
   )
   .join('')}</aside><div id="panel" class="stack">${loading()}</div></div></div>`
  if (refresh) await sync()
  if (id !== loadId || !user || root.hidden) return
  $('#panel').innerHTML = views[active]()
  if (active === 'usage') loadHistory()
  if (active === 'support') sendTicket('#help', null, [])
}
export function route() {
  const page = location.hash.match(/^#area\/([a-z]+)$/)?.[1]
  const wasInside = !root.hidden
  const inside = Object.hasOwn(panels, page) && !!user
  root.hidden = !inside
  $('#home').hidden = inside
  if (!inside) {
    loadId++
    root.replaceChildren()
    if (wasInside) document.getElementById(location.hash.slice(1))?.scrollIntoView()
    if (page && !user) {
      history.replaceState(null, '', '#inizio')
      account(page)
    }
    return
  }
  active = page
  window.scrollTo({ top: 0, behavior: 'instant' })
  render()
}
export function startAccount() {
  event('[data-account]', (el) => account(el.dataset.account || 'overview'))
  event('[data-pass]', (el) => {
    const field = $('#login input[name=password]'),
      secret = field.type === 'password'
    field.type = secret ? 'text' : 'password'
    el.innerHTML = icon(secret ? 'eye-off' : 'eye')
    el.setAttribute('aria-label', secret ? 'Nascondi password' : 'Mostra password')
  })
  event('[data-reset]', reset)
  event('[data-exit]', () => logout('Hai effettuato l’uscita.'))
  event('[data-refresh]', () => render())
  event('[data-copycode]', async () => {
    try {
      await navigator.clipboard.writeText(user.code)
      notify('Codice copiato.')
    } catch {
      notify('Seleziona il codice e copialo manualmente.')
    }
  })
  event('[data-forget]', () => {
    show(
      'Rimuovere i riferimenti?',
      `<p>Le pratiche non sincronizzate con Cloudflare andranno recuperate tramite numero pratica. Le richieste restano nel gestionale.</p>${button('Rimuovi da questo dispositivo', 'data-confirm-forget', 'trash-2')}`,
    )
  })
  event('[data-confirm-forget]', () => {
    localStorage.removeItem(refKey())
    modal.close()
    render()
  })
  event('[data-recover]', () => {
    show(
      'Recupera pratica',
      `<p>Puoi ricollegare una richiesta inviata con il tuo codice iORE.</p><form class="stack" id="recover">${field('ticket', 'Numero pratica', 'pattern="[0-9]{13}" inputmode="numeric" required')}${submit('Aggiungi')}</form>`,
    )
    bindForm('#recover', async ({ ticket }, form) => {
      const data = await readOrder(ticket, user.code)
      if (!data) throw Error('Pratica non trovata per il tuo codice.')
      if (form.isConnected) {
        remember(ticket)
        modal.close()
        render()
      }
    })
  })
  event('[data-receipt]', (el) => {
    const o = orders.find((o) => o.id === el.dataset.receipt)
    download(
      'iORE-' + o.id + '.txt',
      [
        'iORE Green',
        'Riepilogo pratica ' + o.id,
        'Codice utente ' + user.code,
        o.plan,
        date(+o.id),
        o.status,
        ...o.items.map(supplyName),
        'Il riepilogo non costituisce un contratto o una fattura.',
      ].join('\n'),
    )
  })
  event(
    '#choose',
    (el) => {
      supplyId = el.value
      render(false)
    },
    'change',
  )
  event(
    '#month',
    (el) => {
      month = el.value
      renderChart()
    },
    'change',
  )
  event('[data-export]', () => {
    const rows = historyRows.filter((r) => r.day.startsWith(month))
    download(
      'iORE-' + supplyId + '-' + month + '.csv',
      [
        'Data;Origine;Valore;Unita',
        ...rows.map((r) =>
          [
            r.day,
            r.source === 'api' ? 'Consumo' : 'Autolettura',
            String(r.value).replace('.', ','),
            services[selectedSupply().kind].unit,
          ].join(';'),
        ),
      ].join('\n'),
    )
  })
  event('[data-manual]', () => {
    const s = selectedSupply(),
      unit = services[s.kind].unit
    show(
      'Registra autolettura',
      `<p>${supplyName(s)}. Inserisci il valore cumulativo per il tuo storico personale. La lettura non viene usata per la fatturazione.</p><form id="manual" class="stack">${field('day', 'Data UTC', 'type="date" value="' + day() + '" max="' + day() + '" required')}${field('value', 'Valore in ' + unit, 'type="number" step="any" min="0" required')}${submit('Salva lettura')}</form>`,
    )
    bindForm('#manual', async ({ value, day }) => {
      await api('manual', { supply: s.id, value: Number(value), day })
      modal.close()
      render(false)
    })
  })
  event('[data-limit]', () => {
    const s = selectedSupply()
    show(
      'Soglia mensile',
      `<p>Un avviso comparirà nel grafico quando raggiungi la soglia. Lascia il campo vuoto per rimuoverla.</p><form id="limit" class="stack">${field('limit', 'Limite in ' + services[s.kind].unit, 'type="number" step="any" min="0.001" value="' + (s.threshold || '') + '"')}${submit('Salva soglia')}</form>`,
    )
    bindForm('#limit', async ({ limit }) => {
      await api('threshold', { supply: s.id, limit: limit ? Number(limit) : null })
      modal.close()
      render()
    })
  })
  event('[data-issue]', (el) => {
    const s = cloud.supplies.find((s) => s.id === el.dataset.issue),
      key = cloud.keys.find((k) => k.supply === s.id)
    show(
      key ? 'Sostituisci chiave' : 'Crea chiave API',
      `<p>${supplyName(s)}</p><p>La chiave sarà mostrata solo adesso. ${key ? 'La vecchia chiave smetterà subito di funzionare.' : ''}</p><form class="stack" id="issue"><label>Validità<select name="days"><option value="30">30 giorni</option><option value="90">90 giorni</option><option value="365">365 giorni</option></select></label>${submit(key ? 'Conferma sostituzione' : 'Genera chiave')}</form>`,
    )
    bindForm('#issue', async ({ days }, form) => {
      const data = await api('keys', { supply: s.id, days: +days, replace: key?.id })
      if (!form.isConnected || !modal.open) {
        render()
        return
      }
      const sample = { code: user.code, supply: s.id, day: day(), unit: services[s.kind].unit, value: 1.5 }
      show(
        'Salva la chiave ora',
        `<p>Non sarà più visibile dopo la chiusura. Non inviarla via email e non inserirla nel sito.</p><textarea id="secret" rows="3" readonly aria-label="Chiave API">${esc(data.key)}</textarea><button class="btn dark" data-copy>${icon('copy', 18)} Copia chiave</button><p>POST <code>${workerOrigin}/v1/consumption</code><br>Authorization: Bearer &lt;chiave&gt;<br>Content-Type: application/json</p><pre>${esc(JSON.stringify(sample, null, 2))}</pre><button class="link" data-done>Ho salvato la chiave</button>`,
      )
      render()
    })
  })
  event('[data-copy]', async (el) => {
    const input = $('#secret')
    try {
      await navigator.clipboard.writeText(input.value)
      el.textContent = 'Copiata'
    } catch {
      input.select()
      el.textContent = 'Selezionata, usa Copia'
    }
  })
  event('[data-done]', () => modal.close())
  event('[data-revoke]', (el) => {
    const id = el.dataset.revoke
    show(
      'Revoca chiave',
      `<p>Il dispositivo collegato non potrà più inviare consumi con questa chiave. Lo storico resterà disponibile.</p><form id="revoke">${submit('Conferma revoca')}</form>`,
    )
    bindForm('#revoke', async () => {
      await api('revoke', { id })
      modal.close()
      render()
      notify('Chiave revocata.')
    })
  })
}
