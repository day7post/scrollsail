import { align } from '../src/match.js'
import { layout, pixels } from '../src/layout.js'
import { save } from '../src/export.js'

const get = id => document.getElementById(id)
let frames = [], joins = [], plan
function draw() {
  plan = layout(frames, joins)
  const {width,height,data} = pixels(plan)
  const canvas = get('output')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d').putImageData(new ImageData(data,width,height),0,0)
  get('size').textContent = width+' × '+height
  get('png').disabled = get('pdf').disabled = false
}
function edit() {
  const tools = get('tools')
  tools.replaceChildren()
  joins.forEach((join,i) => {
    const row = document.createElement('p')
    row.textContent = 'Join '+ (i+1) +' · '+join.kind+' '
    for (const key of ['a','b']) {
      const input = document.createElement('input')
      input.type = 'number'
      input.value = join[key]
      input.onchange = () => {
        const prev = join[key]
        join[key] = input.valueAsNumber
        try { draw() } catch { input.value = join[key] = prev }
      }
      row.append(input)
    }
    tools.append(row)
  })
}
get('in').onchange = async e => {
  const files = Array.from(e.target.files)
  if (!files.length) return
  get('size').textContent = 'Comparing…'
  try {
    frames = await Promise.all(files.map(async file => {
      const bmp = await createImageBitmap(file)
      const c = document.createElement('canvas')
      const ctx = c.getContext('2d',{alpha:false})
      c.width = bmp.width
      c.height = bmp.height
      ctx.drawImage(bmp,0,0)
      bmp.close()
      return ctx.getImageData(0,0,c.width,c.height)
    }))
    joins = frames.slice(1).map((b,i) => align(frames[i],b))
    draw()
    edit()
  } catch (e) { get('size').textContent = e.message }
}
for (const format of ['png','pdf']) get(format).onclick = async () => {
  const url = URL.createObjectURL(await save(plan,format))
  const a = document.createElement('a')
  a.href = url
  a.download = 'ScrollSail.'+format
  a.click()
  setTimeout(() => URL.revokeObjectURL(url),30000)
}
