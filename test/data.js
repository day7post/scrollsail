export function rng(seed = 3421) {
  let x = seed >>> 0
  return n => { x ^= x<<13; x ^= x>>>17; x ^= x<<5; return (x>>>0) % n }
}

export function picture(width,height,pixel) {
  const data = new Uint8ClampedArray(width*height*4)
  for (let y=0,p=0;y<height;y++) for (let x=0;x<width;x++,p+=4) {
    const c = pixel(x,y)
    data[p]=c>>16&255; data[p+1]=c>>8&255; data[p+2]=c&255; data[p+3]=255
  }
  return {width,height,data}
}

export function windowOf(page,y,height) {
  const {width} = page
  return {width,height,data:page.data.slice(y*4*width,(y+height)*4*width)}
}
