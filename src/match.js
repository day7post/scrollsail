// A profile keeps 64 samples across each scanline. Only the leading axis
// moves. Switching to horizontal mode changes strides, never image bytes.
const LANES = 64, KEEP = 12, cache = [new WeakMap(), new WeakMap()]
export const lengthOf = (image,axis=0) => axis ? image.width : image.height
export const breadth = (image,axis=0) => axis ? image.height : image.width

export function profile(image, axis=0) {
  const known = cache[axis].get(image)
  if (known) return known
  const h = lengthOf(image,axis), w = breadth(image,axis)
  const data = image.data, stride = axis ? 4 : image.width*4, step = axis ? image.width*4 : 4
  const pixels = new Uint8Array(h*LANES), ink = new Uint16Array(h), marks = []
  const positions = Int32Array.from({length:LANES}, (_,i) => Math.floor((i+.5)*w/LANES)*step)
  for (let y=0, i=0; y<h; y++) {
    let power=0, prev=0, edge=0
    for (let x=0; x<LANES; x++,i++) {
      const p = stride*y + positions[x]
      const c = (data[p]+2*data[p+1]+data[p+2]+2*data[p+x%3])/6 | 0
      pixels[i] = c
      const motion = y ? Math.abs(c-pixels[i-LANES]) : 0
      edge += Math.min(48, Math.max(0,motion-13))
      power += Math.min(40, (x ? Math.abs(c-prev) : 0) + motion)
      prev=c
    }
    ink[y] = power
    if (edge > LANES) marks.push(y)
  }
  const r = { h,w,pixels,ink,marks }
  cache[axis].set(image,r)
  return r
}

// Rows changed by scrolling delimit persistent toolbars. Ignore isolated
// status pixels and minor codec noise. Never strip outer edges from output.
function margin(a,b,tail) {
  const max = Math.floor(Math.min(a.h,b.h)*.29)
  let first = -1, votes = 0, clean = true, floor = 0
  for (let i=0;i<max;i++) {
    const u = (tail ? a.h-i-1 : i)*LANES, v = (tail ? b.h-i-1 : i)*LANES
    let changes = 0, weak = 0, sum = 0
    for (let k=0;k<LANES;k++) {
      const d=Math.abs(a.pixels[u+k]-b.pixels[v+k])
      sum+=Math.min(24,d)
      if (d>23) changes++
      if (d>1) weak++
    }
    // A codec can perturb a few toolbar glyphs without moving the toolbar.
    // Broad low-contrast gradients still qualify as clean motion.
    if(clean && i>=3 && weak>=3 && sum>=LANES) return i
    if(weak>2) clean=false
    if (i<3) floor+=sum/3
    if (changes >= 3 || (i>=3 && floor<LANES*8 && sum>1.45*floor+LANES)) {
      if (first < 0 || i-first > 6) { first=i; votes=0 }
      if (++votes >= 2 || changes > 18) return first
    }
  }
  return first < 0 ? 0 : first
}

function residual(a,b,u,v,from=0,step=1) {
  let e=0
  for(let k=from;k<LANES;k+=step) e+=Math.min(40,Math.max(0,Math.abs(a[u+k]-b[v+k])-6))
  return e
}

// First rank translations with 8 uniform and 8 textured scanlines. Advance
// the end of the textured prefix once as the overlap grows. No per-shift
// objects or sorted candidate lists are needed in this loop.
function rank(a,b,top,tail,start,stop) {
  const sizes = new Int32Array(KEEP), costs = new Float64Array(KEEP).fill(Infinity)
  const marks = b.marks
  let left=0
  while (marks[left] < top) left++
  let right=left
  for(let n=start;n<=stop;n++){
    const end = n-tail, span = end-top
    while (marks[right] < end) right++
    let error=0, weight=0
    for(let j=0;j<16;j++){
      const t=right-left<3 ? (j+.5)/16 : (j%8+.5)/8
      const y = j<8 || right-left<3 ? top+Math.floor(span*t) : marks[left+Math.floor((right-left)*t)]
      const x = a.h-n+y
      error += residual(a.pixels,b.pixels,x*LANES,y*LANES,j%4,4)
      weight += a.ink[x]+b.ink[y]
      if(j>=8 && y>top) {
        error+=residual(a.pixels,b.pixels,(x-1)*LANES,(y-1)*LANES,j%4,4)
        weight+=a.ink[x-1]+b.ink[y-1]
      }
    }
    const score = (error*8+30)/(weight+64) + .012 * start/n
    if(score>=costs[KEEP-1]) continue
    let pos=KEEP-1
    while(pos && costs[pos-1]>score) {
      costs[pos]=costs[pos-1]; sizes[pos]=sizes[pos-1]; pos--
    }
    costs[pos]=score; sizes[pos]=n
  }
  return sizes
}

function verify(a,b,n,top,tail) {
  let diff=0, weight=0, useful=0
  for(let y=top; y<n-tail; y++) {
    const x=a.h-n+y
    const e=residual(a.pixels,b.pixels,x*LANES,y*LANES)
    const w=a.ink[x]+b.ink[y]
    weight+=w
    diff+=e
    if(w>LANES*2 && e*5 < w+20) useful++
  }
  const count = n-top-tail
  const ratio = 2*diff/(weight+16*count)
  const score = ratio+1.2/(useful+3)+1.2/Math.max(1,count)
  return { n, ratio, score, useful, weight }
}

export function cutAt(height,n,top=0,tail=0,kind='manual') {
  const b=Math.max(0,Math.min(n-1,Math.floor((n+top-tail)/2)))
  return {a:height-n+b,b,kind}
}

export function align(first,second,axis=0,hint) {
  const a=profile(first,axis), b=profile(second,axis)
  if(a.w!==b.w) throw Error('width')
  const min=Math.min(a.h,b.h)
  const separate={a:a.h,b:0,kind:'apart'}
  if (min<8) return separate
  let top=margin(a,b,false), tail=margin(a,b,true)
  const need=Math.max(6,Math.min(60, Math.ceil(min*.075)))
  const expected=a.h-hint
  const measured=Number.isInteger(expected) && expected>0 && expected<=min
  if (measured && top+tail+need>expected) top=tail=0
  const candidates=rank(a,b,top,tail,top+tail+need,min)
  const matches=[]
  for (const n of candidates) if (n) matches.push(verify(a,b,n,top,tail))
  matches.sort((x,y)=>x.score-y.score)
  const [best,other]=matches
  if(measured) {
    const m=verify(a,b,expected,top,tail)
    if (!best || m.ratio<.24 || best.ratio>.25 || Math.abs(best.n-expected)>2) {
      return cutAt(a.h,expected,top,tail,m.ratio<.24 ? 'guided' : 'check')
    }
  }
  if(!best || best.ratio>.46 || best.useful<3 || best.weight<640) return separate
  const ambiguous = other && other.ratio<best.ratio+.055 && other.useful>=3
  const certain = !ambiguous && best.n<min && best.ratio<.20 && best.useful>=Math.min(10,need) && best.weight>1800
  const kind=certain ? 'matched':'check'
  return cutAt(a.h,best.n,top,tail,kind)
}
