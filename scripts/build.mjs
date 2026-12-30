import { build,transform } from 'esbuild'
import { readFile,writeFile,mkdir,copyFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { sprite,markup } from '../web/icons.js'

const read=path=>readFile(path,'utf8')
const hash=value=>"'sha256-"+createHash('sha256').update(value).digest('base64')+"'"
const metainfo={outputs:{}}
async function bundle(path){
  const result=await build({entryPoints:[path],format:'iife',bundle:true,write:false,
    metafile:true,target:'es2022',minify:true,charset:'utf8',legalComments:'none'})
  metainfo.outputs[path]=Object.values(result.metafile.outputs)[0]
  return result.outputFiles[0].text.trim()
}
const js=await bundle('web/app.js')
const raw=(await Promise.all(['style','dialogs','adapt'].map(k=>read('web/'+k+'.css')))).join('\n')
const css=(await transform(raw,{loader:'css',minify:true,charset:'utf8',target:'chrome110'})).code.trim()
const page=await read('web/page.html')
const mark=(await read('web/mark.svg')).trim()
const common={MARK:mark,ICON:Buffer.from(mark).toString('base64'),SPRITE:sprite}
const restrictions="default-src 'none'; base-uri 'none'; object-src 'none'; connect-src 'none'; frame-src 'none'; form-action 'none'; img-src data: blob:; media-src blob:; "
function format(o){
  const values={...common,...o}
  return page.replace(/<i data-icon="(\w+)"><\/i>/g,(_,name)=>markup(name)).replace(/@@(\w+)/g,(_,key)=>values[key])
}
if(/<\/script/i.test(js)||/<\/style/i.test(css)) throw Error('Unsafe inline terminator')
const html=format({POLICY:restrictions+'script-src '+hash(js)+'; style-src '+hash(css)+';',
  CSS:'<style>'+css+'</style>',JS:'<script>'+js+'</script>'})
await mkdir('dist/extension',{recursive:true})
await writeFile('dist/ScrollSail.html',html)
await writeFile('dist/extension/studio.html',format({POLICY:restrictions+"script-src 'self'; style-src 'self';",
  CSS:'<link rel="stylesheet" href="studio.css">',JS:'<script src="studio.js"></script>'}))
await writeFile('dist/extension/studio.js',js)
await writeFile('dist/extension/studio.css',css)
const manifest=JSON.parse(await read('extension/manifest.json'))
if(manifest.version!==JSON.parse(await read('package.json')).version) throw Error('Version mismatch')
for(const f of ['manifest.json','popup.html','popup.css',...Object.values(manifest.icons)])
  await copyFile('extension/'+f,'dist/extension/'+f)
for(const f of ['worker.js','popup.js'])await writeFile('dist/extension/'+f,await bundle('extension/'+f))
await copyFile('LICENSE','dist/extension/LICENSE')
await writeFile('dist/inputs.json',JSON.stringify(metainfo))
console.log(JSON.stringify({app:Buffer.byteLength(html),script:Buffer.byteLength(js),styles:Buffer.byteLength(css)}))
