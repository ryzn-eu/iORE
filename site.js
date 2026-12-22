import { services, plans, faq, network, estimate, money, icon } from './catalog.js'
import { $, $$, event, show, modal, button } from './ui.js'
import { startAccount, openRequest, route } from './account.js'
const slides = [
  ['energia', $('.heroText').innerHTML],
  [
    'casa',
    `<div class="kicker">${icon('house', 18)} Casa e impresa</div><h1>La tua spesa,<br>voce per voce<span>.</span></h1><p>Parti dai tuoi consumi mensili e calcola il costo dei servizi che ti interessano.</p><div class="row"><a class="btn bright" href="#simulatore">Calcola la spesa ${icon('calculator')}</a><a class="btn glass" href="#rates">Vedi le tariffe</a></div>`,
  ],
  [
    'bacino',
    `<div class="kicker">${icon('waves', 18)} Energia e territorio</div><h1>La forza<br>dell’acqua<span>.</span></h1><p>Dalle centrali sul Danubio alla distribuzione idrica, scopri come funzionano le reti.</p><div class="row"><a class="btn bright" href="#water-infrastructure">Scopri le reti ${icon('arrow-right')}</a></div>`,
  ],
]
let current = 0
$('.steps').innerHTML = slides
  .map((_, i) => `<button aria-label="Diapositiva ${i + 1}" aria-current="${!i}" data-go="${i}"></button>`)
  .join('')
function slide(i) {
  current = (i + slides.length) % slides.length
  const [file, html] = slides[current]
  const old = $$('.stage.visible').at(-1)
  const img = new Image()
  img.className = 'stage'
  img.alt = ''
  img.onload = () => {
    if (slides[current][0] !== file) return
    $$('.stage').forEach((el) => {
      if (el !== old) el.remove()
    })
    old.after(img)
    requestAnimationFrame(() => requestAnimationFrame(() => img.classList.add('visible')))
    setTimeout(() => {
      if (img.isConnected) old.remove()
    }, 650)
  }
  img.src = 'assets/' + file + '.webp'
  $('.heroText').innerHTML = html
  $$('.steps button').forEach((el, k) => el.setAttribute('aria-current', k === current))
}
event('[data-slide]', (el) => slide(current + Number(el.dataset.slide)))
event('[data-go]', (el) => slide(Number(el.dataset.go)))
let touch
$('.hero').addEventListener('touchstart', (e) => (touch = e.touches[0]), { passive: true })
$('.hero').addEventListener('touchend', (e) => {
  const t = e.changedTouches[0]
  if (touch && Math.abs(t.clientY - touch.clientY) < 60 && Math.abs(t.clientX - touch.clientX) > 65)
    slide(current + Math.sign(touch.clientX - t.clientX))
})
const burger = $('#burger'),
  menu = $('#menu'),
  drop = $('#servizi'),
  toggle = $('[data-menu]')
function closeNav() {
  menu.classList.remove('open')
  burger.setAttribute('aria-expanded', false)
  drop.hidden = true
  toggle.setAttribute('aria-expanded', false)
}
burger.onclick = () => {
  if (menu.classList.contains('open')) closeNav()
  else {
    menu.classList.add('open')
    burger.setAttribute('aria-expanded', true)
  }
}
toggle.onclick = () => {
  if (innerWidth <= 960) {
    closeNav()
    location.hash = 'rates'
    $('#rates').scrollIntoView()
    return
  }
  drop.hidden = !drop.hidden
  toggle.setAttribute('aria-expanded', !drop.hidden)
}
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-menu],#burger')) closeNav()
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeNav()
})
drop.innerHTML =
  services.map((s, i) => `<button data-service="${i}">${icon(s.icon)} ${s.name}</button>`).join('') +
  '<a href="#rates">Tutte le tariffe ' +
  icon('arrow-right', 18) +
  '</a>'
$('.services').innerHTML = services
  .map(
    (s, i) =>
      `<button class="service s${i}" data-service="${i}"><img width="121" height="121" src="assets/service-${i}.webp" alt=""><b>${s.name}</b><span>${i === 2 ? 'Da ' : ''}${s.rate} €/${s.priceUnit}</span><span class="go">${icon('arrow-up-right', 21)}</span></button>`,
  )
  .join('')
const linkEstimate = '<a class="btn outline" href="#simulatore">Calcola la spesa</a>'
event('[data-service]', (el) => {
  const i = +el.dataset.service,
    s = services[i]
  show(
    s.name,
    `<div class="ribbon s${i}"><h3>${s.title}</h3><img width="86" src="assets/service-${i}.webp" alt=""></div><p>${s.intro}</p>${s.lines.map(([a, b]) => `<div class="pair"><span>${a}</span><b>${b}</b></div>`).join('')}<p class="note">${s.tip}</p><div class="row">${button('Richiedi ' + s.name, 'data-single="' + i + '"')}${linkEstimate}</div>`,
  )
})
const tags = (items) =>
  `<div class="tags">${items.map((i) => `<span class="s${i}">${icon(services[i].icon, 16)} ${services[i].name}</span>`).join('')}</div>`
let active = 'Tutte',
  expanded = false
function renderOffers() {
  $('#filters').innerHTML = ['Tutte', 'Casa', 'Impresa', 'Condominio']
    .map((f) => `<button data-filter="${f}" aria-pressed="${f === active}">${f}</button>`)
    .join('')
  const selected = plans.filter((p) => active === 'Tutte' || p.group === active)
  $('#plans').innerHTML = selected
    .slice(0, expanded ? 9 : 3)
    .map(
      (p) =>
        `<article class="card plan"><small>${p.group}</small><h3>${p.name}</h3><p>${p.summary}</p>${tags(p.items)}<button class="link" data-plan="${plans.indexOf(p)}">Dettagli offerta ${icon('arrow-right', 19)}</button></article>`,
    )
    .join('')
  $('#more').hidden = selected.length <= 3
  $('#more').innerHTML =
    (expanded ? 'Mostra meno' : 'Tutte le offerte (' + selected.length + ')') +
    icon(expanded ? 'minus' : 'plus', 18)
}
renderOffers()
event('[data-filter]', (el) => {
  active = el.dataset.filter
  expanded = false
  renderOffers()
})
$('#more').onclick = () => {
  expanded = !expanded
  renderOffers()
  if (!expanded) $('#offers').scrollIntoView()
}
event('[data-plan]', (el) => {
  const p = plans[el.dataset.plan]
  show(
    p.name,
    `${tags(p.items)}<p>${p.detail}</p><h4>Tariffe di riferimento</h4>${p.items.map((i) => `<div class="pair">${services[i].name}<b>${services[i].rate} €/${services[i].priceUnit}</b></div>`).join('')}<p class="note">Prezzi base prima di sconti, quote fisse e imposte. La richiesta avvia la verifica delle condizioni e della copertura.</p><div class="row">${button('Richiedi offerta', 'data-order="' + el.dataset.plan + '"')}${linkEstimate}</div>`,
  )
})
const inputs = $('#inputs')
inputs.innerHTML = services
  .map(
    (s, i) =>
      `<div class="fieldrow"><label><input type="checkbox" checked>${icon(s.icon, 20)}${s.name}</label>${i === 3 ? '<select aria-label="Tecnologia internet"><option value="1">FTTH</option><option value="2">FTTC</option><option value="3">Satellite</option></select>' : `<div class="quantity"><input type="number" aria-label="Consumo ${s.name}" min="0" max="9999999" step="any" value="${[180, 55, 12][i]}"><span>${s.unit}</span></div>`}</div>`,
  )
  .join('')
const selections = () =>
  $$('.fieldrow')
    .map((r, i) => ($('input', r).checked ? i : -1))
    .filter((i) => i >= 0)
function calc() {
  const values = $$('.fieldrow').map((r, i) => {
    const field = $('input[type=number],select', r)
    field.disabled = !$('input', r).checked
    return field.disabled ? (i === 3 ? 0 : null) : Number(field.value)
  })
  const amounts = estimate(values),
    active = selections()
  const valid = inputs.checkValidity() && active.length
  $('#breakdown').innerHTML = valid
    ? active.map((i) => `<div class="pair">${services[i].name}<b>${money(amounts[i])}</b></div>`).join('')
    : ''
  $('#total').textContent = valid
    ? money(amounts.reduce((n, x) => n + x, 0))
    : active.length
      ? 'Controlla i valori'
      : 'Seleziona un servizio'
  $('[data-custom]').disabled = !valid
}
inputs.onsubmit = (e) => e.preventDefault()
inputs.oninput = calc
calc()
event('[data-custom]', () =>
  openRequest('Soluzione personalizzata', selections(), $('#inputs select').selectedOptions[0].textContent),
)
event('[data-order]', (el) => {
  const p = plans[el.dataset.order]
  openRequest(p.name, p.items)
})
event('[data-single]', (el) => openRequest(services[el.dataset.single].name, [+el.dataset.single]))
function topics(where, items) {
  $(where).innerHTML = items
    .map(
      ([a, b], i) =>
        `<details name="${where}"><summary>${a}${icon('plus', 20)}</summary><p>${b}</p></details>`,
    )
    .join('')
}
topics('#questions', faq)
topics(
  '#sources',
  network.map(([name, ico, title, body]) => [
    `<span>${icon(ico)}${name}</span>`,
    `<b>${title}</b><br>${body}`,
  ]),
)
function source(i) {
  $$('#sources details')[i].open = true
  $('.picture').innerHTML = `<img loading="lazy" src="assets/${network[i][4]}.webp" alt="${network[i][2]}">`
}
$$('#sources details').forEach(
  (el, i) =>
    (el.ontoggle = () => {
      if (el.open) source(i)
    }),
)
source(location.hash === '#water-infrastructure' ? 2 : 0)
event('[data-faq]', (el) => {
  modal.close()
  location.hash = 'assistenza'
  const d = $$('#questions details')[el.dataset.faq]
  d.open = true
  setTimeout(() => d.scrollIntoView({ block: 'center' }), 80)
})
event('[data-search]', () => {
  show(
    'Cerca nel sito',
    '<input id="query" type="search" aria-label="Cerca" placeholder="Servizi, offerte, domande…" autofocus><div id="results"></div>',
  )
  const list = [
    ...services.map((s, i) => [s.name + ' · Tariffe', 'data-service="' + i + '"', s.title]),
    ['Simulatore di spesa', 'data-find="simulatore"', 'costo calcola'],
    ['Area personale', 'data-account=""', 'horizonid bollette autolettura'],
    ...plans.map((p, i) => [p.name, 'data-plan="' + i + '"', p.summary]),
    ...faq.map(([q, a], i) => [q, 'data-faq="' + i + '"', a]),
    ['Le nostre reti', 'data-find="infrastructure"', 'eolico solare diga gas'],
  ]
  const render = () => {
    const text = $('#query').value.toLowerCase().trim()
    $('#results').innerHTML =
      list
        .filter(([label, , keywords]) => (label + ' ' + keywords).toLowerCase().includes(text))
        .map(([label, attr]) => `<button ${attr}>${label} ${icon('arrow-up-right', 18)}</button>`)
        .join('') || '<p>Nessun risultato. Prova con “luce” o “contatore”.</p>'
  }
  $('#query').oninput = render
  render()
})
event('[data-find]', (el) => {
  modal.close()
  location.hash = el.dataset.find
})
event('[data-privacy]', () =>
  show(
    'Privacy e cookie',
    `<p>Le simulazioni restano sul dispositivo. Il sito usa caratteri e immagini locali, senza cookie pubblicitari o di profilazione.</p><h3>Accesso e pratiche</h3><p>HorizonID verifica le credenziali tramite Firebase Authentication. La sessione resta in memoria fino all’uscita, alla scadenza o alla chiusura della pagina. Su questo browser restano i riferimenti numerici delle pratiche inviati da questo profilo, eliminabili dall’area personale.</p><p>Le richieste e i recapiti necessari alla gestione vengono inviati a Horizon Servizi tramite Firebase Realtime Database. Non inserire password o coordinate bancarie nelle note.</p><h3>Monitoraggio</h3><p>Quando attivo, Cloudflare D1 conserva l’associazione con il codice utente, gli identificativi delle utenze, le letture, le soglie e le impronte delle chiavi. Le chiavi sono revocabili. Puoi inviare una richiesta di accesso, rettifica o cancellazione tramite Assistenza.</p>`,
  ),
)
function navigate() {
  if (modal.open) modal.close()
  route()
  if (location.hash === '#water-infrastructure') source(2)
}
window.addEventListener('hashchange', navigate)
event('a[href^="#"]', (a) => {
  if (modal.open) modal.close()
  if (a.hash === '#water-infrastructure') source(2)
})
startAccount()
navigate()
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const seen = new IntersectionObserver(
    (entries) => {
      for (const item of entries) {
        if (!item.isIntersecting) continue
        item.target.animate(
          [
            { transform: 'translateY(16px)', opacity: 0.45 },
            { transform: 'translateY(0)', opacity: 1 },
          ],
          { duration: 480, easing: 'ease-out' },
        )
        seen.unobserve(item.target)
      }
    },
    { rootMargin: '0px 0px -24px 0px' },
  )
  $$('.sim,.network,.personal,.help').forEach((el) => seen.observe(el))
}
if (location.hash && $('#home').hidden === false)
  document.getElementById(location.hash.slice(1))?.scrollIntoView()
