// Coordinates are in board units. Negative vertical offsets anchor to the bottom.
const designs = {
  sunflowers: { label: 'Sunflowers', x: 69, y: 151, width: 116, angle: -12 },
  clapper:   { label: 'Clapperboard', x: 486, y: 100, width: 108, angle: 4 },
  wave:      { label: 'Wave', x: 86, y: -85, width: 132, angle: -8 },
  tulips:    { label: 'Tulips', x: 480, y: -100, width: 104, angle: 15 },
  eye:       { label: 'Evil eye', x: 59, y: 345, width: 82, angle: -8 },
  water:     { label: 'Water bottle', x: 510, y: 307, width: 57, angle: 8 },
  brain:     { label: 'Weightlifting brain', x: 231, y: -58, width: 108, angle: 5 },
  passport:  { label: 'Passport', x: 55, y: -220, width: 72, angle: -10 },
  coffee:    { label: 'Iced coffee', x: 507, y: -265, width: 68, angle: 9 },
  book:      { label: 'Book and cookies', x: 364, y: -63, width: 118, angle: 5 },
  photo:     { label: 'Your photo', x: 285, y: -62, width: 102, angle: -9 },
}

function startingPosition(name) {
  const { x, y } = designs[name]
  return { x, y }
}

const replacements = { flower: 'sunflowers', cherries: 'clapper', camera: 'wave', butterfly: 'tulips' }

export function defaultStickers() {
  return Object.fromEntries(Object.values(replacements).map(name => [name, startingPosition(name)]))
}

function restoreStickers(state) {
  const restored = {}
  for (const [name, position] of Object.entries(state.stickers ?? {})) {
    if (Object.hasOwn(replacements, name)) {
      const replacement = replacements[name]
      restored[replacement] = startingPosition(replacement)
    } else if (Object.hasOwn(designs, name) && (name !== 'photo' || state.photo)) {
      restored[name] = position
    }
  }
  state.stickers = restored
}

const board = document.querySelector('#board')
const picker = document.querySelector('#cutouts')
const photo = document.querySelector('#photo')
const upload = document.querySelector('#upload')
const remove = document.querySelector('#remove-photo')

export function loadImage(src) {
  const image = new Image()
  image.src = src
  return image.decode().then(() => image)
}

async function scalePhoto(file) {
  const url = URL.createObjectURL(file)
  try {
    const image = await loadImage(url)
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 512
    const ctx = canvas.getContext('2d')
    const size = Math.min(image.width, image.height)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 512, 512)
    ctx.drawImage(image, (image.width - size) / 2, (image.height - size) / 2,
      size, size, 18, 18, 476, 455)
    return canvas.toDataURL('image/jpeg', .9)
  } finally {
    URL.revokeObjectURL(url)
  }
}

function applyPosition(item, position) {
  item.style.left = position.x / 5.6 + '%'
  const offset = position.y / 5.6 + 'cqw'
  const y = position.y < 0 ? 'calc(100% + ' + offset + ')' : offset
  // Keep stickers dropped on a long list in reach when goals are deleted.
  item.style.top = position.y < 0 ? 'max(16cqw, ' + y + ')' : 'min(' + y + ', calc(100% - 16cqw))'
}

function enableMovement(item, position, save, onRemove) {
  const image = item.querySelector('img')
  let drag

  function move(x, y, area, bounds) {
    const scale = 560 / area.width
    const centerX = Math.max(bounds.width / 2, Math.min(x, area.width - bounds.width / 2))
    const centerY = Math.max(bounds.height / 2, Math.min(y, area.height - bounds.height / 2))
    position.x = centerX * scale
    position.y = (centerY > area.height / 2 ? centerY - area.height : centerY) * scale
    applyPosition(item, position)
  }

  image.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0 || drag) return
    image.focus({ preventScroll: true })
    const bounds = image.getBoundingClientRect()
    drag = {
      bounds,
      dx: event.clientX - bounds.left - bounds.width / 2,
      dy: event.clientY - bounds.top - bounds.height / 2,
    }
    image.setPointerCapture(event.pointerId)
  }
  image.onpointermove = event => {
    if (!drag || !image.hasPointerCapture(event.pointerId)) return
    const area = board.getBoundingClientRect()
    move(event.clientX - area.left - drag.dx, event.clientY - area.top - drag.dy, area, drag.bounds)
  }
  image.onlostpointercapture = () => {
    drag = null
    save()
  }
  image.onkeydown = event => {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      onRemove()
      return
    }
    const steps = { ArrowLeft: [-5,0], ArrowRight: [5,0], ArrowUp: [0,-5], ArrowDown: [0,5] }
    if (!steps[event.key]) return
    event.preventDefault()
    const [dx, dy] = steps[event.key]
    move(item.offsetLeft + dx, item.offsetTop + dy, board.getBoundingClientRect(), image.getBoundingClientRect())
    save()
  }
}

function createSticker(name, position, source, onRemove) {
  const design = designs[name]
  const item = document.createElement('div')
  item.className = 'decal'
  item.dataset.name = name
  item.style.width = design.width / 5.6 + '%'
  const image = new Image()
  image.className = 'sticker'
  image.src = source
  image.alt = design.label + '. Drag or use arrow keys to move. Press Delete to remove.'
  image.tabIndex = 0
  image.draggable = false
  image.dataset.angle = design.angle
  image.style.transform = 'rotate(' + design.angle + 'deg)'
  const button = document.createElement('button')
  button.className = 'delete-sticker'
  button.setAttribute('aria-label', 'Remove ' + design.label)
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  button.onclick = onRemove
  item.append(image, button)
  applyPosition(item, position)
  return item
}

export function setupStickers(state, save, notify) {
  restoreStickers(state)

  function show() {
    for (const item of board.querySelectorAll('.decal')) {
      if (!(item.dataset.name in state.stickers)) item.remove()
    }
    for (const [name, position] of Object.entries(state.stickers)) {
      const existing = board.querySelector('[data-name="' + name + '"]')
      if (existing) {
        if (name === 'photo') existing.querySelector('img').src = state.photo
        continue
      }
      const source = name === 'photo' ? state.photo : 'assets/stickers/' + name + '.webp'
      const onRemove = () => toggle(name)
      const item = createSticker(name, position, source, onRemove)
      enableMovement(item, position, save, onRemove)
      board.append(item)
    }
    for (const button of picker.children) {
      const selected = button.value in state.stickers
      button.setAttribute('aria-pressed', selected)
      button.title = (selected ? 'Remove ' : 'Add ') + designs[button.value].label
    }
    upload.textContent = state.photo ? 'Replace photo' : 'Add photo'
    remove.hidden = !state.photo
  }

  function toggle(name) {
    if (name in state.stickers) {
      delete state.stickers[name]
      if (name === 'photo') state.photo = null
    } else {
      state.stickers[name] = startingPosition(name)
    }
    show()
    save()
  }

  for (const [name, design] of Object.entries(designs)) {
    if (name === 'photo') continue
    const button = document.createElement('button')
    button.value = name
    button.title = design.label
    const image = new Image()
    image.src = 'assets/stickers/' + name + '.webp'
    image.alt = design.label
    button.append(image)
    button.onclick = () => toggle(name)
    picker.append(button)
  }

  upload.onclick = () => photo.click()
  photo.onchange = async () => {
    if (!photo.files.length) return
    try {
      state.photo = await scalePhoto(photo.files[0])
      state.stickers.photo ??= startingPosition('photo')
      show()
      save()
    } catch {
      notify('Could not read that photo. Try a PNG or JPG.')
    }
    photo.value = ''
  }
  remove.onclick = () => toggle('photo')
  show()
  return show
}
