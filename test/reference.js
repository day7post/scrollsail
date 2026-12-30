// Reference search over every possible vertical translation, measuring all
// overlapping pixels. The two cut coordinates always describe half-open spans.
export function align(a, b) {
  const { width: w, height: h } = a
  if (w !== b.width || !w) throw Error('width')
  const min = Math.min(h, b.height)
  let low = Infinity, size = 0
  for (let n = Math.max(4, Math.ceil(min / 10)); n < min; n++) {
    const offset = (h - n) * w * 4
    let error = 0
    for (let i = 0; i < w * n * 4; i += 4) {
      error += Math.abs(a.data[i + offset] - b.data[i])
      error += Math.abs(a.data[i + offset + 1] - b.data[i + 1])
      error += Math.abs(a.data[i + offset + 2] - b.data[i + 2])
    }
    error /= 3 * w * n
    if (error < low) { size = n; low = error }
  }
  if (low > 12) return { a: h, b: 0, kind: 'check' }
  const cut = Math.floor(size / 2)
  return { a: h - size + cut, b: cut, kind: 'matched' }
}
