const download = document.querySelector('#download')
const post = document.querySelector('#share')
const story = document.querySelector('#story')
const caption = 'my goals for 2027'
const dialog = document.querySelector('#share-dialog')
const saveShare = document.querySelector('#save-share')
const copyBoard = document.querySelector('#copy-board')
const nativeShare = document.querySelector('#native-share')
const openX = document.querySelector('#open-x')
openX.href = 'https://x.com/intent/tweet?text=' + encodeURIComponent(caption)
const instructions = document.querySelector('#instructions')
const preview = document.querySelector('#preview')

// Use the same line breaks as the textarea, including pasted text and long words.
function linesFor(field) {
  const mirror = document.createElement('div')
  const style = getComputedStyle(field)
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', top: '0', left: '0',
    font: style.font, width: style.width, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
  })
  mirror.textContent = field.value
  document.body.append(mirror)
  const range = document.createRange()
  const lines = []
  let previousY
  let offset = 0
  for (const character of field.value) {
    range.setStart(mirror.firstChild, offset)
    offset += character.length
    range.setEnd(mirror.firstChild, offset)
    const y = range.getBoundingClientRect().top
    if (y !== previousY) lines.push('')
    previousY = y
    if (character !== '\n') lines[lines.length - 1] += character
  }
  mirror.remove()
  return lines
}

function drawGoals(ctx, area, font) {
  let number = 0
  for (const row of document.querySelectorAll('.row')) {
    const field = row.querySelector('textarea')
    if (!field.value.trim()) continue
    const rect = row.getBoundingClientRect()
    const input = field.getBoundingClientRect()
    const style = getComputedStyle(field)
    const lineHeight = parseFloat(style.lineHeight)
    ctx.font = style.fontSize + ' ' + font
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#cb3036'
    ctx.fillText(++number + '.', rect.left - area.left, input.top - area.top + lineHeight / 2)
    ctx.fillStyle = style.color
    const lines = linesFor(field)
    lines.forEach((line, index) => {
      const y = input.top - area.top + (index + .5) * lineHeight
      ctx.fillText(line, input.left - area.left, y, input.width)
    })
    ctx.strokeStyle = '#755c493a'
    ctx.setLineDash([3, 3])
    ctx.beginPath()
    ctx.moveTo(rect.left - area.left, rect.bottom - area.top)
    ctx.lineTo(rect.right - area.left, rect.bottom - area.top)
    ctx.stroke()
  }
}

async function renderBoard(font) {
  const stickers = [...document.querySelectorAll('.sticker')]
  await Promise.all(stickers.map(image => image.decode()))
  const paper = document.querySelector('#paper')
  const area = paper.getBoundingClientRect()
  const canvas = document.createElement('canvas')
  canvas.width = paper.width
  canvas.height = paper.height
  const ctx = canvas.getContext('2d')
  ctx.drawImage(paper, 0, 0)
  ctx.scale(canvas.width / area.width, canvas.height / area.height)
  drawGoals(ctx, area, font)
  for (const image of stickers) {
    const rect = image.getBoundingClientRect()
    const width = parseFloat(getComputedStyle(image).width)
    const height = width * image.naturalHeight / image.naturalWidth
    ctx.save()
    ctx.translate(rect.left - area.left + rect.width / 2, rect.top - area.top + rect.height / 2)
    ctx.rotate(Number(image.dataset.angle) * Math.PI / 180)
    ctx.shadowColor = '#34160621'
    ctx.shadowOffsetX = 2
    ctx.shadowOffsetY = 4
    ctx.shadowBlur = 2
    ctx.drawImage(image, -width / 2, -height / 2, width, height)
    ctx.restore()
  }
  return canvas
}

function socialCanvas(board, texture, isStory) {
  const canvas = document.createElement('canvas')
  canvas.width = isStory ? 1080 : 1440
  canvas.height = isStory ? 1920 : 1440
  const ctx = canvas.getContext('2d')
  // Reserve space for Instagram's profile and reply controls.
  const scale = Math.min(canvas.width / board.width, 1440 / board.height)
  const width = board.width * scale
  const height = board.height * scale
  ctx.translate((canvas.width - width) / 2, (canvas.height - height) / 2)
  ctx.scale(width / texture.width, width / texture.width)
  // Continue the same paper beyond the card, including on long lists.
  ctx.fillStyle = ctx.createPattern(texture, 'repeat')
  const margin = canvas.width / width * texture.width
  ctx.fillRect(-margin, 0, margin * 3, margin * 2)
  ctx.save()
  ctx.scale(1, -1)
  ctx.fillRect(-margin, 0, margin * 3, margin)
  ctx.restore()
  ctx.drawImage(board, 0, 0, texture.width, height / width * texture.width)
  return canvas
}

function png(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Image too large')), 'image/png')
  })
}

function saveImage(file) {
  const link = document.createElement('a')
  link.download = file.name
  link.href = URL.createObjectURL(file)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

function configureFallback(file, isStory, url) {
  nativeShare.hidden = true
  saveShare.textContent = isStory ? 'Save Story' : 'Download'
  saveShare.classList.toggle('pink', isStory)
  if (isStory) {
    saveShare.onclick = () => saveImage(file)
    instructions.textContent = 'Save the image to your phone, then choose it in Instagram Stories.'
    return
  }

  // X's web intent accepts the caption only. Prepare the PNG before offering the link.
  function readyForX(message) {
    instructions.textContent = message
    copyBoard.hidden = true
    openX.hidden = false
    openX.focus()
  }

  saveShare.onclick = () => {
    saveImage(file)
    readyForX('Open X, then use the image button to attach my-2027-goals.png from Downloads.')
  }
  instructions.textContent = 'Download your board first. Then attach the image in X.'
  if (!navigator.clipboard?.write || !window.ClipboardItem) return

  copyBoard.hidden = false
  instructions.textContent = 'Copy your board first. X fills in the caption, then you paste the image.'
  copyBoard.onclick = async () => {
    copyBoard.disabled = true
    saveShare.disabled = true
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': file })])
      if (preview.src !== url || !dialog.open) return
      const paste = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V'
      const action = matchMedia('(pointer: coarse)').matches
        ? 'press and hold after the caption and tap Paste'
        : 'click after the caption and press ' + paste
      readyForX('Image copied. Open X, then ' + action + ' to add your board.')
    } catch {
      if (preview.src !== url || !dialog.open) return
      copyBoard.hidden = true
      instructions.textContent = 'Copy failed. Download your board, then attach the image in X.'
    } finally {
      if (preview.src === url) {
        copyBoard.disabled = false
        saveShare.disabled = false
      }
    }
  }
}

function showShare(file, isStory) {
  const url = URL.createObjectURL(file)
  preview.src = url
  copyBoard.hidden = true
  copyBoard.disabled = false
  saveShare.disabled = false
  openX.hidden = true
  dialog.onclose = () => URL.revokeObjectURL(url)
  document.querySelector('#share-title').textContent = isStory ? 'Instagram Story' : 'Post on X'
  const captionElement = document.querySelector('#caption')
  captionElement.textContent = isStory ? '' : caption
  captionElement.hidden = isStory

  const data = isStory ? { files: [file] } : { files: [file], text: caption }
  const useBrowser = () => configureFallback(file, isStory, url)
  if (navigator.share && navigator.canShare?.(data)) {
    // The user's next tap supplies the activation required by mobile browsers.
    instructions.textContent = isStory
      ? 'Choose Instagram, then Stories in the share menu.'
      : 'Choose X in the share menu to post your board and caption.'
    saveShare.classList.remove('pink')
    saveShare.textContent = isStory ? 'Save image' : 'Use browser'
    saveShare.onclick = isStory ? () => saveImage(file) : useBrowser
    nativeShare.hidden = false
    nativeShare.className = isStory ? 'pink' : 'dark'
    nativeShare.textContent = isStory ? 'Share Story' : 'Share post'
    nativeShare.onclick = async () => {
      try {
        await navigator.share(data)
      } catch (error) {
        if (error.name !== 'AbortError' && preview.src === url) {
          useBrowser()
        }
      }
    }
  } else {
    useBrowser()
  }
  dialog.showModal()
}

export function setupSharing(state, notify, getTexture) {
  dialog.querySelector('.close').onclick = () => dialog.close()
  const buttons = [download, post, story]
  for (const button of buttons) {
    button.disabled = false
    button.onclick = async () => {
      if (!state.goals.some(value => value.trim())) {
        notify('Write a goal first.')
        document.querySelector('textarea').focus()
        return
      }
      buttons.forEach(action => { action.disabled = true })
      try {
        const board = await renderBoard(state.font)
        const isStory = button === story
        const image = button === download ? board : socialCanvas(board, getTexture(), isStory)
        const blob = await png(image)
        const name = isStory ? 'my-2027-story.png' : 'my-2027-goals.png'
        const file = new File([blob], name, { type: 'image/png' })
        if (button === download) saveImage(file)
        else showShare(file, isStory)
      } catch {
        notify('Could not make the image. Try again.')
      } finally {
        buttons.forEach(action => { action.disabled = false })
      }
    }
  }
}
