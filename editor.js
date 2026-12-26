import { defaultStickers, loadImage, setupStickers } from './stickers.js'
import { setupSharing } from './share.js'

const $ = selector => document.querySelector(selector)
const paper = $('#paper')
const goals = $('#goals')
const add = $('#add')
const options = $('#options')
const storageKey = 'goalboard-2027'
const examples = [
  'Read 24 books',
  'Take a solo trip to Japan',
  'Run my first half marathon',
  'Learn to make fresh pasta',
  'Spend more time outside',
  'Start a little side project',
]
const themes = ['berry', 'ocean', 'sage', 'lilac', 'butter', 'rose']
const fonts = {
  Caveat: { label: 'Caveat', size: 29 },
  Patrick: { label: 'Patrick Hand', size: 25 },
  Kalam: { label: 'Kalam', size: 24 },
}
const initial = {
  goals: examples,
  font: 'Caveat',
  theme: 'berry',
  stickers: defaultStickers(),
  photo: null,
}
function loadDraft() {
  try {
    const draft = JSON.parse(localStorage.getItem(storageKey))
    if (draft?.goals?.length && themes.includes(draft.theme) && fonts[draft.font]) return draft
  } catch {
    // Storage can be unavailable in private browsing.
  }
  return structuredClone(initial)
}
const state = loadDraft()

let noticeTimer
function notify(message) {
  clearTimeout(noticeTimer)
  $('#notice').textContent = message
  noticeTimer = setTimeout(() => { $('#notice').textContent = '' }, 3300)
}

function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
  } catch {
    notify('Unable to save this draft. Download it before leaving.')
  }
}

const showStickers = setupStickers(state, save, notify)
const textures = {}
const [title, grain] = await Promise.all([
  loadImage('assets/title.webp'),
  loadImage('assets/grain.webp'),
  ...Object.keys(fonts).map(name => document.fonts.load('24px ' + name)),
])

function themeUrl(theme) {
  return 'assets/paper-' + theme + '.webp'
}

async function changeTheme(theme) {
  textures[theme] ??= await loadImage(themeUrl(theme))
  state.theme = theme
  drawPaper()
  refreshOptions()
}

let height = 700
function drawPaper() {
  const ctx = paper.getContext('2d')
  // Keep long boards within the canvas size limits on phones.
  const scale = Math.min(2, 8192 / height)
  paper.width = Math.round(560 * scale)
  paper.height = Math.round(height * scale)
  ctx.scale(paper.width / 560, paper.height / height)
  for (let offset = 0; offset < height; offset += 900) {
    ctx.drawImage(textures[state.theme], 0, offset, 560, 900)
  }
  ctx.beginPath()
  ctx.roundRect(47, 52, 466, height - 104, 23)
  ctx.fillStyle = '#fffbec'
  ctx.fill()
  ctx.save()
  ctx.clip()
  ctx.globalAlpha = .07
  ctx.fillStyle = ctx.createPattern(grain, 'repeat')
  ctx.fillRect(0, 0, 560, height)
  ctx.restore()
  ctx.drawImage(title, 143, 85, 274, 132)
}

function units(value) {
  return value / 5.6 + 'cqw'
}

function layout() {
  const scale = paper.getBoundingClientRect().width / 560
  const size = Math.max(fonts[state.font].size, 16 / scale)
  goals.style.font = units(size) + '/' + units(35) + ' ' + state.font
  const fields = [...goals.querySelectorAll('textarea')]
  for (const field of fields) field.style.height = '0'
  const lineCounts = fields.map(field => Math.max(1, Math.round(field.scrollHeight / (35 * scale))))
  let y = 234
  fields.forEach((field, index) => {
    const row = field.parentElement
    const lines = lineCounts[index]
    const rowHeight = 50 + (lines - 1) * 35
    field.style.height = units(lines * 35)
    row.style.top = units(y)
    row.style.height = units(rowHeight)
    y += rowHeight
  })
  add.style.top = units(y + 8)
  add.hidden = state.goals.length >= 27
  const nextHeight = Math.max(700, y + 166)
  if (nextHeight !== height) {
    height = nextHeight
    drawPaper()
  }
}

function focusRow(index) {
  const field = goals.children[index].querySelector('textarea')
  field.focus()
  field.select()
  field.scrollIntoView({ block: 'nearest' })
}

function addGoal(index) {
  if (state.goals.length >= 27) return
  state.goals.splice(index, 0, '')
  renderRows()
  focusRow(index)
  save()
}

function removeGoal(index) {
  state.goals.splice(index, 1)
  if (!state.goals.length) state.goals.push('')
  renderRows()
  focusRow(Math.min(index, state.goals.length - 1))
  save()
}

function renderRows() {
  goals.replaceChildren()
  state.goals.forEach((value, index) => {
    const row = document.createElement('div')
    row.className = 'row'
    const number = document.createElement('span')
    number.className = 'number'
    number.textContent = (index + 1) + '.'
    const field = document.createElement('textarea')
    field.rows = 1
    field.maxLength = 120
    field.enterKeyHint = 'next'
    field.value = value
    field.placeholder = 'Write a goal...'
    field.setAttribute('aria-label', 'Goal ' + (index + 1))
    // A pointer click can move the caret after focus. Finish selection in that
    // click, before typing starts, so a later frame cannot overwrite new text.
    let selectOnClick = false
    field.onpointerdown = () => {
      selectOnClick = document.activeElement !== field && examples.includes(field.value)
    }
    field.onfocus = () => {
      if (examples.includes(field.value)) field.select()
    }
    field.onclick = () => {
      if (selectOnClick) field.select()
      selectOnClick = false
    }
    field.oninput = () => {
      selectOnClick = false
      if (field.value.includes('\n\n')) field.value = field.value.replace(/\n{2,}/g, '\n')
      state.goals[index] = field.value
      layout()
      save()
    }
    field.onkeydown = event => {
      if (event.isComposing) return
      if (event.key === 'Enter' && !event.shiftKey) {
        event.preventDefault()
        if (index + 1 < state.goals.length) focusRow(index + 1)
        else if (field.value.trim()) addGoal(index + 1)
      }
      if (event.key === 'Backspace' && !field.value && index > 0) {
        event.preventDefault()
        removeGoal(index)
      }
    }
    const remove = document.createElement('button')
    remove.className = 'remove'
    remove.setAttribute('aria-label', 'Remove goal ' + (index + 1))
    remove.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 5 14 14M19 5 5 19"/></svg>'
    remove.onclick = () => removeGoal(index)
    row.append(number, field, remove)
    goals.append(row)
  })
  layout()
}

function refreshOptions() {
  for (const button of options.querySelectorAll('#themes button, #fonts button')) {
    button.setAttribute('aria-pressed', [state.theme, state.font].includes(button.value))
  }
}

function closePanel() {
  options.hidden = true
  for (const button of document.querySelectorAll('[data-panel]')) {
    button.setAttribute('aria-expanded', 'false')
  }
}

for (const button of document.querySelectorAll('[data-panel]')) {
  button.onclick = () => {
    const isOpen = button.getAttribute('aria-expanded') === 'true'
    closePanel()
    if (isOpen) return
    button.setAttribute('aria-expanded', 'true')
    options.hidden = false
    for (const panel of options.children) panel.hidden = panel.id !== button.dataset.panel
  }
}
document.addEventListener('pointerdown', event => {
  if (!event.target.closest('aside')) closePanel()
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !options.hidden) {
    $('[data-panel][aria-expanded="true"]').focus()
    closePanel()
  }
})

for (const theme of themes) {
  const button = document.createElement('button')
  button.value = theme
  button.title = theme
  button.setAttribute('aria-label', theme)
  button.style.backgroundImage = 'url(' + themeUrl(theme) + ')'
  button.onclick = async () => {
    await changeTheme(theme)
    save()
  }
  $('#themes').append(button)
}
for (const [font, {label}] of Object.entries(fonts)) {
  const button = document.createElement('button')
  button.value = font
  button.textContent = label
  button.style.fontFamily = font
  button.onclick = () => {
    state.font = font
    refreshOptions()
    layout()
    save()
  }
  $('#fonts').append(button)
}

$('#reset').onclick = () => {
  closePanel()
  $('#confirm-reset').returnValue = ''
  $('#confirm-reset').showModal()
}
$('#confirm-reset').onclose = async event => {
  if (event.target.returnValue !== 'reset') return
  Object.assign(state, structuredClone(initial), { goals: [''], stickers: {} })
  await changeTheme(state.theme)
  renderRows()
  showStickers()
  save()
  focusRow(0)
}

await changeTheme(state.theme)
renderRows()
new ResizeObserver(layout).observe(paper)
add.onclick = () => addGoal(state.goals.length)
setupSharing(state, notify, () => textures[state.theme])
