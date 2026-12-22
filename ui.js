import { icon } from './catalog.js'
export const $ = (selector, root = document) => root.querySelector(selector)
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)]
export const modal = $('#modal')
export function show(title, html, wide = false) {
  $('#content').innerHTML = `<h2 id="modal-title">${title}</h2>${html}<p class="error" role="alert"></p>`
  modal.classList.toggle('wide', wide)
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
  const focus = $('[autofocus]', modal) || $('.close', modal)
  focus.focus({ preventScroll: true })
}
modal.onclick = (e) => {
  if (e.target.closest('.close') || (e.target === modal && e.clientX < modal.getBoundingClientRect().left))
    modal.close()
}
modal.addEventListener('close', () => {
  if (!modal.open) $('#content').replaceChildren()
})
let timer
export function notify(msg) {
  const el = $('#toast')
  el.textContent = msg
  el.hidden = false
  clearTimeout(timer)
  timer = setTimeout(() => (el.hidden = true), 5500)
}
export function event(selector, fn, type = 'click') {
  document.addEventListener(type, (e) => {
    const el = e.target.closest(selector)
    if (el) fn(el, e)
  })
}
export const button = (label, attr, ico = 'arrow-right', classes = 'dark') =>
  `<button class="btn ${classes}" ${attr}>${label} ${icon(ico, 19)}</button>`
export function bindForm(selector, action) {
  const form = $(selector)
  form.onsubmit = async (e) => {
    e.preventDefault()
    const submit = $('[type=submit]', form)
    if (submit.disabled) return
    const alert = $('.error', form) || $('.error', modal)
    alert.textContent = ''
    submit.disabled = true
    submit.setAttribute('aria-busy', 'true')
    try {
      await action(Object.fromEntries(new FormData(form)), form)
    } catch (err) {
      if (alert.isConnected) {
        alert.textContent = err.message
        alert.scrollIntoView({ block: 'nearest' })
      } else notify(err.message)
    } finally {
      submit.disabled = false
      submit.removeAttribute('aria-busy')
    }
  }
}
