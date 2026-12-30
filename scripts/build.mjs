import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
const result = await build({entryPoints:['web/app.js'],format:'iife',bundle:true,write:false,
  metafile:true,target:'es2022',minify:true,charset:'utf8'})
const html = (await readFile('web/page.html','utf8')).replace('@@JS',()=>result.outputFiles[0].text)
await mkdir('dist',{recursive:true})
await writeFile('dist/ScrollSail.html',html)
await writeFile('dist/inputs.json',JSON.stringify(result.metafile))
console.log(Buffer.byteLength(html),'bytes')
