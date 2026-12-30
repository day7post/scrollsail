import { PDFDocument } from 'pdf-lib'
import { encode } from 'fast-png'
import { pixels } from './layout.js'

export async function save(plan, type) {
  const {width,height,data} = pixels(plan)
  if (type === 'png') return new Blob([encode({width,height,data,channels:4})], {type:'image/png'})
  const pdf = await PDFDocument.create()
  const scale = 595 / width, chunk = Math.floor(842 / scale)
  for (let y = 0; y < height; y += chunk) {
    const band = Math.min(chunk, height-y)
    const png = encode({ width, height:band, data:data.subarray(4*y*width,4*(y+band)*width), channels:4 })
    const page = pdf.addPage([595,842])
    const image = await pdf.embedPng(png)
    page.drawImage(image, { x:0, y:842-band*scale, width:595, height:band*scale })
  }
  return new Blob([await pdf.save()], {type:'application/pdf'})
}
