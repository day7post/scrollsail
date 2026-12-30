import { readFile,readdir,stat } from 'node:fs/promises'
const paths = new Set()
const {outputs} = JSON.parse(await readFile('dist/inputs.json','utf8'))
for (const {inputs} of Object.values(outputs)) {
  for(const [path,info] of Object.entries(inputs)) if(info.bytesInOutput) paths.add(path)
}
for(const dir of ['web','extension']){
  for(const name of await readdir(dir).catch(()=>[])) paths.add(dir+'/'+name)
}
const stats={files:0,bytes:0,lines:0,ownBytes:0,ownLines:0,html:(await stat('dist/ScrollSail.html')).size}
for(const file of paths){
  const source = await readFile(file)
  const lines=file.endsWith('.png') ? 0 : source.toString().split('\n').filter(s=>s.trim()).length
  stats.files++
  stats.bytes+=source.length
  stats.lines+=lines
  if(!file.startsWith('node_modules/')){stats.ownBytes+=source.length;stats.ownLines+=lines}
}
console.log(JSON.stringify(stats,null,2))
